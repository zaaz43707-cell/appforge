/**
 * AppForge Smart AI Router — Cloudflare Worker Template (Drop-in Upgrade for appforge-ai.zaaz43707.workers.dev)
 *
 * المزايا:
 * 1) توجيه ذكي حسب حجم الطلب:
 *    - الطلبات الخفيفة (<= 5500 حرف): Groq السريع ← Z.ai ← Gemini ← OpenRouter ← DeepSeek
 *    - الطلبات الثقيلة (> 5500 حرف): Gemini (1M سياق) ← Z.ai (200K سياق مجاني) ← DeepSeek ← OpenRouter ← Groq
 * 2) حماية ضد الإساءة: تحديد حجم الطلب + حد طلبات لكل IP بالدقيقة + قائمة CORS اختيارية.
 * 3) تحويل فوري عند 413 / 429 / 5xx مع إرجاع رسالة عربية نظيفة (بدون تسريب JSON خام).
 * 4) يتجاوز حظر CORS في متصفحات الجوال لخادم api.z.ai عبر الطلب من السيرفر مباشرة.
 *
 * المتغيرات السرية (Cloudflare Dashboard -> Settings -> Variables and Secrets):
 *   ZAI_API_KEY          (مجاني مع glm-4.7-flash — سياق 200K وبدون مشكلة CORS)
 *   ZAI_MODEL            (اختياري — الافتراضي glm-4.7-flash)
 *   GEMINI_API_KEY       (موصى به جداً للطلبات الكبيرة)
 *   GROQ_API_KEY         (سريع جداً للطلبات الخفيفة)
 *   OPENROUTER_API_KEY   (اختياري)
 *   DEEPSEEK_API_KEY     (اختياري)
 *   ALLOWED_ORIGINS      (اختياري — مفصولة بفاصلة مثل: https://zaaz43707-cell.github.io,https://localhost)
 *   RATE_LIMIT_PER_MIN   (اختياري — الافتراضي 30 طلب/دقيقة لكل IP)
 */

const ipBuckets = new Map();
const MAX_BODY_CHARS = 120000;
const HEAVY_CHAR_THRESHOLD = 5500;
const DEPRECATED_GEMINI_RE = /gemini-(?:1\.0|1\.5|2\.0)(?:-|$)|gemini-2\.5-(?:flash(?!-lite)|pro)(?:-|$)|tts|audio|image|imagen|veo|embedding|live/i;

export function buildCorsHeaders(origin, allowedRaw) {
  const allowedList = String(allowedRaw || '').split(',').map(s => s.trim()).filter(Boolean);
  let allowOrigin = '*';
  if (allowedList.length > 0) {
    allowOrigin = allowedList.includes(origin) ? origin : allowedList[0];
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400'
  };
}

export function isRateLimited(ip, limitPerMin = 30, now = Date.now()) {
  const key = String(ip || 'unknown');
  const windowMs = 60 * 1000;
  const arr = (ipBuckets.get(key) || []).filter(ts => now - ts < windowMs);
  if (arr.length >= limitPerMin) {
    ipBuckets.set(key, arr);
    return true;
  }
  arr.push(now);
  ipBuckets.set(key, arr);
  if (ipBuckets.size > 2000) {
    for (const [k, v] of ipBuckets.entries()) {
      if (!v.length || now - v[v.length - 1] > windowMs) ipBuckets.delete(k);
    }
  }
  return false;
}

export function chooseProviderOrder(totalChars, env = {}) {
  const isHeavy = Number(totalChars || 0) > HEAVY_CHAR_THRESHOLD;
  const candidates = isHeavy
    ? ['gemini', 'zai', 'deepseek', 'openrouter', 'groq']
    : ['groq', 'zai', 'gemini', 'openrouter', 'deepseek'];
  return candidates.filter(p => {
    if (p === 'gemini') return !!(env.GEMINI_API_KEY || '').trim();
    if (p === 'zai') return !!(env.ZAI_API_KEY || '').trim();
    if (p === 'groq') return !!(env.GROQ_API_KEY || '').trim();
    if (p === 'openrouter') return !!(env.OPENROUTER_API_KEY || '').trim();
    if (p === 'deepseek') return !!(env.DEEPSEEK_API_KEY || '').trim();
    return false;
  });
}

function jsonReply(obj, status, corsHeaders) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

async function callOpenAiCompat(url, key, model, messages, temperature, extra = {}) {
  const payload = { model, messages, temperature, ...extra };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const err = new Error(`${model} HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  if (!String(content).trim()) {
    const err = new Error(`${model} empty`);
    err.status = 502;
    throw err;
  }
  return {
    id: data.id || `af-${Date.now()}`,
    object: 'chat.completion',
    model: data.model || model,
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: data?.choices?.[0]?.finish_reason || 'stop' }]
  };
}

async function callGemini(apiKey, messages, temperature) {
  const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!listRes.ok) {
    const err = new Error(`gemini-list HTTP ${listRes.status}`);
    err.status = listRes.status;
    throw err;
  }
  const listData = await listRes.json();
  const models = (listData.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => String(m.name || '').replace(/^models\//, ''))
    .filter(n => n && !DEPRECATED_GEMINI_RE.test(n));
  if (!models.length) {
    const err = new Error('No active Gemini models');
    err.status = 503;
    throw err;
  }
  const sysParts = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
  const userText = messages.filter(m => m.role !== 'system').map(m => m.content).join('\n\n');
  let lastStatus = 503;
  for (const model of models.slice(0, 4)) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: sysParts ? { parts: [{ text: sysParts }] } : undefined,
        contents: [{ parts: [{ text: userText }] }],
        generationConfig: { temperature, maxOutputTokens: 32768 }
      })
    });
    if (!res.ok) { lastStatus = res.status; continue; }
    const data = await res.json();
    const content = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (content.trim()) {
      return {
        id: `af-gem-${Date.now()}`,
        object: 'chat.completion',
        model,
        choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: data?.candidates?.[0]?.finishReason === 'MAX_TOKENS' ? 'length' : 'stop' }]
      };
    }
  }
  const err = new Error(`gemini HTTP ${lastStatus}`);
  err.status = lastStatus;
  throw err;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = buildCorsHeaders(origin, env.ALLOWED_ORIGINS);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'POST') {
      return jsonReply({ error: 'استخدم طلب POST بصيغة OpenAI Chat Completions.' }, 405, cors);
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limit = Math.max(5, parseInt(env.RATE_LIMIT_PER_MIN || '30', 10) || 30);
    if (isRateLimited(ip, limit)) {
      return jsonReply({ error: 'تم تجاوز حد الطلبات المؤقت (429). انتظر دقيقة وحاول مجدداً.' }, 429, cors);
    }

    const rawBody = await request.text();
    if (rawBody.length > MAX_BODY_CHARS) {
      return jsonReply({ error: 'حجم الطلب أكبر من الحد الأقصى المسموح (413). قسّم المحتوى لدفعات أصغر.' }, 413, cors);
    }

    let parsed;
    try {
      parsed = JSON.parse(rawBody || '{}');
    } catch {
      return jsonReply({ error: 'صيغة JSON غير صالحة.' }, 400, cors);
    }

    const messages = Array.isArray(parsed.messages) ? parsed.messages.filter(m => m && typeof m.content === 'string') : [];
    if (!messages.length) {
      return jsonReply({ error: 'حقل messages مطلوب.' }, 400, cors);
    }
    const temperature = typeof parsed.temperature === 'number' ? parsed.temperature : 0.25;
    const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
    const order = chooseProviderOrder(totalChars, env);
    if (!order.length) {
      return jsonReply({ error: 'لم يتم إعداد أي مفتاح API داخل Cloudflare Worker Secrets.' }, 503, cors);
    }

    let saw413 = false;
    let saw429 = false;
    const codes = [];

    for (const provider of order) {
      try {
        let result;
        if (provider === 'gemini') {
          result = await callGemini(env.GEMINI_API_KEY.trim(), messages, temperature);
        } else if (provider === 'zai') {
          const zaiModel = String(env.ZAI_MODEL || 'glm-4.7-flash').trim() || 'glm-4.7-flash';
          const zaiExtra = {};
          if (/glm-4/i.test(zaiModel)) zaiExtra.thinking = { type: 'disabled' };
          if (Number.isFinite(Number(parsed.max_tokens)) && Number(parsed.max_tokens) > 0) {
            zaiExtra.max_tokens = Math.min(32768, Math.max(64, Math.floor(Number(parsed.max_tokens))));
          }
          result = await callOpenAiCompat('https://api.z.ai/api/paas/v4/chat/completions', env.ZAI_API_KEY.trim(), zaiModel, messages, temperature, zaiExtra);
        } else if (provider === 'groq') {
          result = await callOpenAiCompat('https://api.groq.com/openai/v1/chat/completions', env.GROQ_API_KEY.trim(), 'openai/gpt-oss-120b', messages, temperature);
        } else if (provider === 'openrouter') {
          result = await callOpenAiCompat('https://openrouter.ai/api/v1/chat/completions', env.OPENROUTER_API_KEY.trim(), 'openrouter/free', messages, temperature);
        } else if (provider === 'deepseek') {
          result = await callOpenAiCompat('https://api.deepseek.com/v1/chat/completions', env.DEEPSEEK_API_KEY.trim(), 'deepseek-chat', messages, temperature);
        }
        if (result) return jsonReply(result, 200, cors);
      } catch (e) {
        const st = Number(e?.status || 503);
        codes.push(`${provider}:${st}`);
        if (st === 413) saw413 = true;
        if (st === 429) saw429 = true;
      }
    }

    if (saw413 && !saw429) {
      return jsonReply({ error: 'الطلب أكبر من سعة المزوّدات النشطة حالياً (413). قسّم المهمة أو فعّل مفتاح Gemini بالـ Worker.', tried: codes }, 413, cors);
    }
    if (saw429) {
      return jsonReply({ error: 'وصلت المزوّدات إلى حد الطلبات المؤقت (429). حاول بعد ثوانٍ.', tried: codes }, 429, cors);
    }
    return jsonReply({ error: 'جميع مزوّدات الذكاء الاصطناعي مشغولة الآن (503). أعد المحاولة بعد لحظات.', tried: codes }, 503, cors);
  }
};
