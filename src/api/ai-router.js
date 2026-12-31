// === كاشف الموديلات الذكي + استبعاد النماذج القديمة (404) + تدوير المفاتيح (429) + OpenRouter / Groq ===
const MODEL_CACHE_KEY = 'af_gemini_models_cache_v2';
const MODEL_COOLDOWN_KEY = 'af_model_cooldowns_v1';
const MODEL_CACHE_TTL_MS = 30 * 60 * 1000;
const COOLDOWN_429_MS = 10 * 60 * 1000; // 10 دقائق تجميد لكل نموذج عند HTTP 429
const COOLDOWN_KEY_MS = 120 * 1000;
const AI_REQUEST_QUEUE_GAP_MS = 2000; // فاصل زمني 2000ms بين طلبات الوكلاء والذكاء الاصطناعي
const GROQ_FREE_FALLBACK_MODELS = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'];
const OPENROUTER_DEFAULT_MODEL = 'openrouter/free';
const DEFAULT_CLOUD_PROXY_URL = 'https://appforge-ai.zaaz43707.workers.dev';
// يستبعد النماذج المتوقفة/القديمة (مثل gemini-2.5-flash و gemini-2.5-pro و 2.0 و 1.5) والنماذج غير النصية لمنع 404
const DEPRECATED_GEMINI_RE = /gemini-(?:1\.0|1\.5|2\.0)(?:-|$)|gemini-2\.5-(?:flash(?!-lite)|pro)(?:-|$)|tts|audio|image|imagen|veo|embedding|live|robotics|computer-use|nano-banana|lyria|customtools|aqa|bisect|learnlm|-exp(?:-|$)|exp-/i;

let memModelsCacheMap = {};
const deadGeminiModels = new Set();
const cooldownMap = new Map();
let cooldownHydrated = false;
let aiQueueTail = Promise.resolve();
let aiLastRequestCompletedAt = 0;

function normalizeModelCooldownName(modelName) {
  return String(modelName || '').replace(/^models\//, '').trim().toLowerCase();
}

function hydrateCooldowns() {
  if (cooldownHydrated) return;
  cooldownHydrated = true;
  try {
    const raw = localStorage.getItem(MODEL_COOLDOWN_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    const now = Date.now();
    if (obj && typeof obj === 'object') {
      for (const [k, until] of Object.entries(obj)) {
        if (typeof until === 'number' && until > now) cooldownMap.set(k, until);
      }
    }
  } catch (_) {}
}

function persistCooldowns() {
  try {
    const now = Date.now();
    const out = {};
    for (const [k, until] of cooldownMap.entries()) {
      if (until > now) out[k] = until;
      else cooldownMap.delete(k);
    }
    localStorage.setItem(MODEL_COOLDOWN_KEY, JSON.stringify(out));
  } catch (_) {}
}

// === طابور الطلبات التسلسلي (Request Queue) بفاصل 2000ms لمنع أخطاء 429 المتزامنة ===
function enqueueAiRequest(fn, opts = {}) {
  const gapMs = typeof opts.queueGapMs === 'number' ? opts.queueGapMs : AI_REQUEST_QUEUE_GAP_MS;
  const run = async () => {
    if (opts.signal && opts.signal.aborted) {
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const elapsed = aiLastRequestCompletedAt ? (Date.now() - aiLastRequestCompletedAt) : gapMs;
    const waitMs = Math.max(0, gapMs - elapsed);
    if (waitMs > 0) {
      if (typeof opts.onQueueWait === 'function') opts.onQueueWait(waitMs);
      logDiag('AI Queue: انتظار ' + waitMs + 'ms قبل الطلب التالي لمنع HTTP 429...');
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
          resolve();
        }, waitMs);
        const onAbort = () => {
          clearTimeout(timer);
          const abortErr = new Error('تم إيقاف التوليد');
          abortErr.name = 'AbortError';
          reject(abortErr);
        };
        if (opts.signal) opts.signal.addEventListener('abort', onAbort, { once: true });
      });
    }
    try {
      return await fn();
    } finally {
      aiLastRequestCompletedAt = Date.now();
    }
  };
  const task = aiQueueTail.then(run, run);
  aiQueueTail = task.catch(() => {});
  return task;
}

// === قياسات أداء الذكاء الاصطناعي الحية + وضع حظر النماذج الخفيفة (Phase 9) ===
const STRICT_STRONG_BLOCK_MSG = 'تم منع النماذج الخفيفة (الوضع الصارم مفعّل) — أضف مفتاح Gemini ثانٍ أو مفتاح Groq (openai/gpt-oss-120b / llama-3.3-70b-versatile) أو أوقف خيار «منع النماذج الخفيفة» من الإعدادات.';
const afAiMetrics = (typeof window !== 'undefined' && window.__afAiMetrics) ? window.__afAiMetrics : {
  lastProvider: '',
  lastModel: '',
  lastLatencyMs: 0,
  avgLatencyMs: 0,
  totalLatencyMs: 0,
  successCount: 0,
  errorCount: 0,
  rateLimit429Count: 0,
  blockedLiteCount: 0,
  lastStatus: '',
  lastError: '',
  lastAt: 0,
  history: []
};
if (typeof window !== 'undefined') window.__afAiMetrics = afAiMetrics;

function isStrictStrongMode() {
  if (typeof document === 'undefined') return true;
  const el = document.getElementById('aiStrictStrongMode');
  return el ? !!el.checked : true;
}

function recordAiMetric(entry = {}) {
  const latencyMs = Math.max(0, Math.round(Number(entry.latencyMs) || 0));
  const status = entry.status !== undefined ? String(entry.status) : (entry.ok ? '200' : 'ERR');
  afAiMetrics.lastProvider = String(entry.provider || '');
  afAiMetrics.lastModel = String(entry.model || '');
  afAiMetrics.lastLatencyMs = latencyMs;
  afAiMetrics.lastStatus = status;
  afAiMetrics.lastAt = Date.now();
  if (entry.ok) {
    afAiMetrics.successCount += 1;
    afAiMetrics.totalLatencyMs += latencyMs;
    afAiMetrics.avgLatencyMs = Math.round(afAiMetrics.totalLatencyMs / afAiMetrics.successCount);
    afAiMetrics.lastError = '';
  } else {
    afAiMetrics.errorCount += 1;
    if (String(entry.status) === '429') afAiMetrics.rateLimit429Count += 1;
    afAiMetrics.lastError = String(entry.error || '').slice(0, 140);
  }
  afAiMetrics.history.unshift({
    provider: afAiMetrics.lastProvider,
    model: afAiMetrics.lastModel,
    ok: !!entry.ok,
    status,
    latencyMs,
    ts: afAiMetrics.lastAt
  });
  if (afAiMetrics.history.length > 10) afAiMetrics.history.length = 10;
  if (typeof refreshPerfMonitorMetrics === 'function') {
    try { refreshPerfMonitorMetrics(true); } catch (_) {}
  }
}

function getAiMetricsSummary() {
  return Object.assign({}, afAiMetrics, {
    strictMode: isStrictStrongMode(),
    history: afAiMetrics.history.slice(0, 5)
  });
}

function keyFingerprint(key) {
  const k = String(key || '').trim();
  return k.length + ':' + k.slice(-6);
}

function parseKeyList(...sources) {
  const seen = new Set();
  const out = [];
  for (const src of sources) {
    const parts = String(src || '').split(/[\r\n,;]+|\s+/);
    for (const p of parts) {
      const k = p.trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    }
  }
  return out;
}

function getGeminiKeys(explicitKey) {
  const primary = explicitKey !== undefined ? explicitKey : (document.getElementById('geminiKey')?.value || '');
  const extra = document.getElementById('geminiKeysExtra')?.value || '';
  return parseKeyList(primary, extra);
}

function getCustomAiConfig() {
  if (typeof document === 'undefined') return { url: '', key: '', model: '' };
  const url = String(document.getElementById('customAiUrl')?.value || '').trim().replace(/\/+$/, '');
  const key = String(document.getElementById('customAiKey')?.value || '').trim();
  const model = String(document.getElementById('customAiModel')?.value || '').trim();
  return { url, key, model };
}

function hasCustomAiProvider() {
  const c = getCustomAiConfig();
  return /^https?:\/\//i.test(c.url) && !!c.model;
}

function getProviderKeys(provider) {
  if (provider === 'openrouter') return parseKeyList(document.getElementById('openrouterKey')?.value || '');
  if (provider === 'groq') return parseKeyList(document.getElementById('groqKey')?.value || '');
  if (provider === 'custom') return hasCustomAiProvider() ? [getCustomAiConfig().key || 'local'] : [];
  return getGeminiKeys();
}

function getCloudProxyUrl() {
  if (typeof document === 'undefined') return DEFAULT_CLOUD_PROXY_URL;
  const el = document.getElementById('aiProxyUrl');
  const raw = el ? String(el.value || '').trim() : '';
  return (raw || DEFAULT_CLOUD_PROXY_URL).replace(/\/+$/, '');
}

function isCloudProxyEnabled() {
  if (typeof document !== 'undefined') {
    const el = document.getElementById('aiProxyEnabled');
    if (el && !el.checked) return false;
  }
  return /^https?:\/\//i.test(getCloudProxyUrl());
}

function hasHighCapacityProvider() {
  return getGeminiKeys().length > 0 || hasCustomAiProvider() || getProviderKeys('openrouter').length > 0;
}

function isLowCapacityProxyActive() {
  const order = getFallbackProviderOrder();
  const firstActive = order.find(p => {
    if (p === 'proxy') return isCloudProxyEnabled();
    if (p === 'custom') return hasCustomAiProvider();
    return getProviderKeys(p).length > 0;
  });
  return firstActive === 'proxy' || firstActive === 'groq';
}

function hasAnyAiKey() {
  return isCloudProxyEnabled()
    || hasCustomAiProvider()
    || getGeminiKeys().length > 0
    || getProviderKeys('openrouter').length > 0
    || getProviderKeys('groq').length > 0;
}

function getFallbackProviderOrder(opts = {}) {
  const mode = (typeof document !== 'undefined' ? document.getElementById('aiFallbackOrder')?.value : '') || 'proxy_first';
  const map = {
    proxy_first: ['proxy', 'custom', 'gemini', 'groq', 'openrouter'],
    custom_first: ['custom', 'gemini', 'openrouter', 'groq', 'proxy'],
    gemini_groq_openrouter: ['gemini', 'custom', 'groq', 'openrouter', 'proxy'],
    gemini_openrouter_groq: ['gemini', 'custom', 'openrouter', 'groq', 'proxy'],
    openrouter_first: ['openrouter', 'custom', 'groq', 'gemini', 'proxy'],
    groq_first: ['groq', 'custom', 'openrouter', 'gemini', 'proxy']
  };
  const base = (map[mode] || map.proxy_first).slice();
  // Smart Capacity Routing: عند توليد مشروع ثقيل (heavy) مع توفر مزوّد عالي السعة (Custom/Gemini)، قدّمه تلقائياً لتجنّب 413
  if (opts && opts.heavy && mode === 'proxy_first') {
    const hi = [];
    if (hasCustomAiProvider()) hi.push('custom');
    if (getGeminiKeys().length > 0) hi.push('gemini');
    if (hi.length) {
      return [...hi, ...base.filter(p => !hi.includes(p))];
    }
  }
  return base;
}

function isDeprecatedGeminiModel(modelName) {
  const n = String(modelName || '').replace(/^models\//, '').toLowerCase();
  return !n || DEPRECATED_GEMINI_RE.test(n) || deadGeminiModels.has(n);
}

function scoreGeminiModel(modelName) {
  const s = String(modelName || '').toLowerCase();
  const isModern = /gemini-(?:3|4)/.test(s);
  const lite = isLiteModel(s);
  if (isModern && s.includes('pro') && !lite && !s.includes('preview')) return 1;
  if (isModern && s.includes('pro') && !lite) return 2;
  if (isModern && s.includes('flash') && !lite && !s.includes('preview')) return 3;
  if (isModern && s.includes('flash') && !lite) return 4;
  if (s.includes('pro') && !lite) return 5;
  if (s.includes('flash') && !lite) return 6;
  if (!lite) return 7;
  if (isModern && s.includes('flash-lite')) return 9;
  return 10;
}

function scoreGroqModel(modelId) {
  const s = String(modelId || '').toLowerCase();
  if (s.includes('gpt-oss-120b')) return 1;
  if (s.includes('llama-3.3-70b')) return 2;
  if (/70b|120b|405b/.test(s)) return 3;
  if (/qwen.*(?:32b|27b)/.test(s)) return 4;
  if (s.includes('gpt-oss-20b')) return 5;
  if (!isLiteModel(s)) return 6;
  return 9;
}

function getMaxOutputTokensForModel(provider, model) {
  const m = String(model || '').toLowerCase();
  if (provider === 'gemini') return 65536;
  if (provider === 'openrouter') return 65536;
  if (provider === 'groq') {
    if (/gpt-oss-(?:120b|20b)/.test(m)) return 65536;
    if (/llama-3\.3-70b|qwen/.test(m)) return 32768;
    return 32768;
  }
  return 32768;
}

function isOnCooldown(id) {
  hydrateCooldowns();
  const until = cooldownMap.get(id) || 0;
  if (until && Date.now() < until) return true;
  if (until) {
    cooldownMap.delete(id);
    persistCooldowns();
  }
  return false;
}

function setCooldown(id, ms) {
  hydrateCooldowns();
  cooldownMap.set(id, Date.now() + ms);
  persistCooldowns();
}

function freezeModel429(provider, fp, model) {
  const norm = normalizeModelCooldownName(model);
  if (fp && norm) {
    setCooldown((provider === 'gemini' ? 'gem' : provider) + '::' + fp + '::' + model, COOLDOWN_429_MS);
  }
  if (norm) {
    setCooldown('model429::' + provider + '::' + norm, COOLDOWN_429_MS);
    logDiag('❄️ تم تجميد النموذج ' + model + ' لمدة 10 دقائق بسبب HTTP 429.');
  }
}

function isModel429Frozen(provider, fp, model) {
  const norm = normalizeModelCooldownName(model);
  const keyScope = (provider === 'gemini' ? 'gem' : provider) + '::' + fp + '::' + model;
  return isOnCooldown(keyScope) || (norm ? isOnCooldown('model429::' + provider + '::' + norm) : false);
}

function getActiveCooldownsSummary() {
  hydrateCooldowns();
  const now = Date.now();
  const out = [];
  for (const [k, until] of cooldownMap.entries()) {
    if (until > now && k.startsWith('model429::')) {
      out.push({ key: k, model: k.split('::').slice(2).join('::'), remainingSec: Math.ceil((until - now) / 1000) });
    }
  }
  return out;
}

function loadCacheMap() {
  try {
    const raw = localStorage.getItem(MODEL_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') memModelsCacheMap = Object.assign({}, parsed, memModelsCacheMap);
    }
  } catch (_) {}
  return memModelsCacheMap;
}

function loadModelsCache(apiKey) {
  const fp = keyFingerprint(apiKey);
  const now = Date.now();
  const map = loadCacheMap();
  const c = map[fp];
  if (!c || !Array.isArray(c.models) || !c.models.length || (now - (c.ts || 0)) >= MODEL_CACHE_TTL_MS) return null;
  const filtered = c.models.filter(m => !isDeprecatedGeminiModel(m));
  if (!filtered.length) return null;
  const pref = filtered.includes(c.preferred) ? c.preferred : filtered[0];
  return { fp, models: filtered, preferred: pref, ts: c.ts };
}

function saveModelsCache(apiKey, models, preferred) {
  const fp = keyFingerprint(apiKey);
  const clean = (models || []).filter(m => !isDeprecatedGeminiModel(m));
  if (!clean.length) return;
  const pref = (preferred && clean.includes(preferred)) ? preferred : clean[0];
  const map = loadCacheMap();
  map[fp] = { fp, models: clean, preferred: pref, ts: Date.now() };
  memModelsCacheMap = map;
  try { localStorage.setItem(MODEL_CACHE_KEY, JSON.stringify(map)); } catch (_) {}
}

function markGeminiModelDead(apiKey, model) {
  const cleanName = String(model || '').replace(/^models\//, '').toLowerCase();
  if (!cleanName) return;
  deadGeminiModels.add(cleanName);
  const fp = keyFingerprint(apiKey);
  const map = loadCacheMap();
  if (map[fp] && Array.isArray(map[fp].models)) {
    map[fp].models = map[fp].models.filter(m => m.toLowerCase() !== cleanName);
    if ((map[fp].preferred || '').toLowerCase() === cleanName) map[fp].preferred = map[fp].models[0] || '';
    memModelsCacheMap = map;
    try { localStorage.setItem(MODEL_CACHE_KEY, JSON.stringify(map)); } catch (_) {}
  }
}

function prioritizeModel(models, preferred) {
  const arr = (models || []).slice().sort((a, b) => scoreGeminiModel(a) - scoreGeminiModel(b));
  if (preferred && arr.includes(preferred) && !isLiteModel(preferred)) {
    return [preferred].concat(arr.filter(m => m !== preferred));
  }
  return arr;
}

async function getCandidateModels(apiKey, forceRefresh = false) {
  if (!forceRefresh) {
    const cached = loadModelsCache(apiKey);
    if (cached && cached.models.length) {
      return prioritizeModel(cached.models, cached.preferred);
    }
  }
  const res = await fetchWithTimeout('https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(apiKey), {}, 10000);
  if (!res.ok) {
    const err = new Error('HTTP ' + res.status + ' (تعذّر جلب الموديلات)');
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const list = (data.models || []).filter(m => {
    const name = String(m.name || '').replace(/^models\//, '');
    const okMethod = (m.supportedGenerationMethods || []).includes('generateContent');
    return okMethod && !isDeprecatedGeminiModel(name);
  }).map(m => m.name.replace(/^models\//, ''));
  if (!list.length) throw new Error('لا توجد موديلات نصوص حديثة متاحة لهذا المفتاح');
  list.sort((a, b) => scoreGeminiModel(a) - scoreGeminiModel(b));
  saveModelsCache(apiKey, list, list[0]);
  return list;
}

const AI_FIRST_RESPONSE_TIMEOUT_MS = 35000;
const AI_STREAM_IDLE_TIMEOUT_MS = 35000;

function combineSignals(userSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  let timer = null;
  const startTimer = (ms) => {
    if (timer) clearTimeout(timer);
    if (ms > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        try { controller.abort('timeout'); } catch (_) { controller.abort(); }
      }, ms);
    }
  };
  startTimer(timeoutMs);
  const onUserAbort = () => {
    timedOut = false;
    try { controller.abort('cancelled'); } catch (_) { controller.abort(); }
  };
  if (userSignal) {
    if (userSignal.aborted) onUserAbort();
    else userSignal.addEventListener('abort', onUserAbort, { once: true });
  }
  return {
    signal: controller.signal,
    controller,
    didTimeout: () => timedOut,
    resetTimeout: (ms = AI_STREAM_IDLE_TIMEOUT_MS) => { timedOut = false; startTimer(ms); },
    clearTimeoutOnly: () => { if (timer) { clearTimeout(timer); timer = null; } },
    cleanup: () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (userSignal) userSignal.removeEventListener('abort', onUserAbort);
    }
  };
}

function makeFastFailoverError(msg, code, status) {
  const err = new Error(msg);
  err.code = code || 'FAILOVER';
  if (status !== undefined) err.status = status;
  err.fastFailover = true;
  return err;
}

function extractPromptTextFromBody(bodyObj) {
  const parts = bodyObj?.contents?.[0]?.parts || [];
  return parts.map(p => (p && typeof p.text === 'string' ? p.text : '')).join('\n').trim();
}

// === تقسيم الحمولة الكبيرة وتلخيص السياق المنظم لمنع 413 / 429 ===
const AI_SAFE_PROMPT_MAX_CHARS = 12000;
const AI_PROXY_SAFE_PROMPT_MAX_CHARS = 9000;
const AI_413_RETRY_CAPS = [6500, 4500, 3000];
const AI_429_RETRY_DELAY_MS = 2500;

function isPayloadTooLargeError(status, message) {
  if (Number(status) === 413) return true;
  const s = String(message || '').toLowerCase();
  return /413|payload too large|request entity too large|context[_ ]length[_ ]exceeded|maximum context length|too many tokens|tokens per minute|request too large|prompt is too long|exceeds.*token/.test(s);
}

function isRateLimitErrorText(status, message) {
  if (Number(status) === 429) return true;
  const s = String(message || '').toLowerCase();
  return /(?:^|[\s:"'\[,])429(?:[\s:"'\],]|$)|rate[_ ]?limit|quota exceeded|resource[_ ]exhausted|too many requests/.test(s);
}

function formatFriendlyAiError(status, rawDetail, label = 'الذكاء الاصطناعي') {
  const detail = String(rawDetail || '').trim();
  let summary = '';
  try {
    const parsed = JSON.parse(detail);
    if (parsed && typeof parsed === 'object') {
      const parts = [];
      if (parsed.error) parts.push(typeof parsed.error === 'string' ? parsed.error : (parsed.error.message || ''));
      if (Array.isArray(parsed.details)) parts.push(parsed.details.join(' '));
      summary = parts.filter(Boolean).join(' ');
    }
  } catch (_) {}
  const checkText = summary || detail;
  if (isPayloadTooLargeError(status, checkText)) {
    return 'الطلب أكبر من الحد المسموح للنموذج الحالي (413). قلّل النص أو عدّل ملفاً واحداً في كل مرة.';
  }
  if (isRateLimitErrorText(status, checkText)) {
    return 'وصل النموذج إلى حد الطلبات المؤقت (429). انتظر ثواني قليلة أو أضف مفتاحاً احتياطياً في الإعدادات.';
  }
  if (Number(status) === 503 || /all providers busy/i.test(checkText)) {
    return 'جميع مزوّدات الذكاء الاصطناعي مشغولة الآن (503). أعد المحاولة بعد لحظات أو أضف مفتاح Gemini/Groq احتياطي.';
  }
  if (Number(status) === 401 || Number(status) === 403) {
    return 'تعذّر التحقق من صلاحية الاتصال (' + status + '). راجع الإعدادات أو رابط البروكسي.';
  }
  if (Number(status) >= 500) {
    return 'عطل مؤقت في خدمة ' + label + ' (' + status + '). أعد المحاولة بعد قليل.';
  }
  return 'تعذّر الاتصال بـ ' + label + (status ? (' (' + status + ')') : '') + (checkText ? (': ' + checkText.slice(0, 120)) : '');
}

function summarizeLargeContextText(rawText, maxChars = 4000) {
  const text = String(rawText || '');
  if (text.length <= maxChars) return text;
  const lines = text.split(/\r?\n/);
  const keyLines = [];
  for (const ln of lines) {
    const t = ln.trim();
    if (!t) continue;
    if (/^(?:===|---|\/\/\s*===|\/\*\s*===|function\s+|async\s+function\s+|const\s+[A-Za-z0-9_]+\s*=|class\s+|CREATE\s+TABLE|ALTER\s+TABLE|@media|#[\w-]+\{|\.[\w-]+\{|<<<|id=")/.test(t) || /data-view=|data-sub=/.test(t)) {
      keyLines.push(t.slice(0, 140));
    }
    if (keyLines.length >= 90) break;
  }
  const summary = keyLines.length
    ? ('[ملخص منظم للأجزاء الكبيرة — ' + text.length + ' حرفاً / ' + lines.length + ' سطراً]\n' + keyLines.join('\n'))
    : ('[محتوى طويل تم تلخيصه تلقائياً — ' + text.length + ' حرفاً]');
  return summary.length > maxChars ? summary.slice(0, maxChars) : summary;
}

function compactLargePrompt(promptText, maxChars = AI_SAFE_PROMPT_MAX_CHARS) {
  const text = String(promptText || '').trim();
  const limit = Math.max(2000, Number(maxChars) || AI_SAFE_PROMPT_MAX_CHARS);
  if (text.length <= limit) return text;
  const headLen = Math.floor(limit * 0.42);
  const tailLen = Math.floor(limit * 0.30);
  const midBudget = Math.max(400, limit - headLen - tailLen - 120);
  const head = text.slice(0, headLen);
  const middle = text.slice(headLen, text.length - tailLen);
  const tail = text.slice(text.length - tailLen);
  const midSummary = summarizeLargeContextText(middle, midBudget);
  return head + '\n\n' + midSummary + '\n\n...[نهاية التعليمات والعقد الكامل]...\n' + tail;
}

function chunkPromptText(promptText, chunkMaxChars = 12000) {
  const text = String(promptText || '');
  const cap = Math.max(2000, Number(chunkMaxChars) || 12000);
  if (text.length <= cap) return [text];
  const chunks = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + cap);
    if (end < text.length) {
      const nl = text.lastIndexOf('\n', end);
      if (nl > cursor + Math.floor(cap * 0.5)) end = nl + 1;
    }
    chunks.push(text.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

function cloneBodyWithPrompt(bodyObj, newPromptText) {
  const cloned = Object.assign({}, bodyObj || {});
  cloned.contents = [{ parts: [{ text: String(newPromptText || '') }] }];
  return cloned;
}

async function waitWithAbort(ms, signal) {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };
    if (signal) {
      if (signal.aborted) return onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

// === قراءة البث التدريجي (SSE Streaming) من Gemini مع مهلة أول استجابة صارمة (35 ثانية) ===
async function streamGeminiRequest(apiKey, model, bodyObj, opts = {}) {
  const firstTimeoutMs = opts.firstResponseTimeoutMs || AI_FIRST_RESPONSE_TIMEOUT_MS;
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':streamGenerateContent?alt=sse&key=' + encodeURIComponent(apiKey);
  const sig = combineSignals(opts.signal, firstTimeoutMs);
  let gotFirstChunk = false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
      signal: sig.signal
    });
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status + ' (' + model + ')');
      err.status = res.status;
      if (res.status === 429) { err.code = 'RATE_LIMIT_429'; err.fastFailover = true; }
      throw err;
    }
    if (!res.body || typeof res.body.getReader !== 'function') {
      throw new Error('NO_STREAM_BODY');
    }
    if (opts.onModel) opts.onModel(opts.displayLabel || model, true);
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';
    let finishReason = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const cand = j?.candidates?.[0];
          const parts = cand?.content?.parts || [];
          let added = '';
          for (const p of parts) if (p && typeof p.text === 'string') added += p.text;
          if (added) {
            if (!gotFirstChunk) {
              gotFirstChunk = true;
              sig.resetTimeout(AI_STREAM_IDLE_TIMEOUT_MS);
            } else {
              sig.resetTimeout(AI_STREAM_IDLE_TIMEOUT_MS);
            }
            fullText += added;
            if (opts.onChunk) opts.onChunk(fullText, added, opts.displayLabel || model);
          }
          if (cand?.finishReason) finishReason = cand.finishReason;
        } catch (_) {}
      }
    }
    if (buffer.startsWith('data:')) {
      const payload = buffer.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        try {
          const j = JSON.parse(payload);
          const cand = j?.candidates?.[0];
          const parts = cand?.content?.parts || [];
          for (const p of parts) if (p && typeof p.text === 'string') fullText += p.text;
          if (cand?.finishReason) finishReason = cand.finishReason;
        } catch (_) {}
      }
    }
    if (!fullText) throw makeFastFailoverError('EMPTY_STREAM', 'EMPTY_STREAM', '0CHARS');
    return { model, text: fullText, finishReason, streamed: true };
  } catch (e) {
    if (sig.didTimeout() && !(opts.signal && opts.signal.aborted)) {
      throw makeFastFailoverError('انتهت مهلة الاستجابة (' + Math.round(firstTimeoutMs / 1000) + 's) على ' + (opts.displayLabel || model), 'FIRST_RESPONSE_TIMEOUT', 'TIMEOUT');
    }
    throw e;
  } finally {
    sig.cleanup();
  }
}

function buildGeminiRequestBody(bodyObj, opts, tokenCap) {
  const cloned = Object.assign({}, bodyObj || {});
  if (opts.useSystemPrompt !== false && !cloned.systemInstruction) {
    cloned.systemInstruction = { parts: [{ text: STRICT_SYSTEM_PROMPT }] };
  }
  const gc = Object.assign({}, cloned.generationConfig || {});
  const desired = gc.maxOutputTokens || 65536;
  gc.maxOutputTokens = tokenCap ? Math.min(desired, tokenCap) : desired;
  cloned.generationConfig = gc;
  return cloned;
}

async function generateWithSingleGeminiKey(apiKey, keyLabel, bodyObj, opts = {}) {
  const fp = keyFingerprint(apiKey);
  const models = await getCandidateModels(apiKey, !!opts.forceRefreshModels);
  const useStream = opts.stream !== false && typeof ReadableStream !== 'undefined';
  const strictMode = isStrictStrongMode() && !opts.allowLiteFallback;
  // Always prefer strong (non-lite) models first; block lite models completely when strict mode is active
  const strongModels = models.filter(m => !isLiteModel(m));
  const liteModels = models.filter(m => isLiteModel(m));
  if (strictMode && !strongModels.length) {
    afAiMetrics.blockedLiteCount += liteModels.length || 1;
    recordAiMetric({ provider: 'gemini', model: liteModels[0] || 'lite-only', ok: false, status: 'BLOCKED_LITE', latencyMs: 0, error: 'strict_strong_mode' });
    throw new Error(STRICT_STRONG_BLOCK_MSG);
  }
  const strongReady = strongModels.filter(m => !isModel429Frozen('gemini', fp, m));
  const liteReady = strictMode ? [] : liteModels.filter(m => !isModel429Frozen('gemini', fp, m));
  // إذا كانت كل النماذج القوية مجمّدة مؤقتاً (10 دقائق بسبب 429)، لا تعاود ضربها — حوّل مباشرةً لـ Groq أو OpenRouter
  const activeStrong = strongReady.length ? strongReady : (opts.forceTryFrozen ? strongModels : []);
  if (strictMode && !activeStrong.length && strongModels.length) {
    throw makeFastFailoverError('جميع نماذج Gemini القوية مجمّدة مؤقتاً (10 دقائق بسبب 429)', 'RATE_LIMIT_429', 429);
  }
  const ordered = (strictMode
    ? activeStrong
    : [
        ...activeStrong,
        ...(liteReady.length ? liteReady : (opts.forceTryFrozen ? liteModels : []))
      ]
  ).slice(0, 8);
  let lastErr = '';
  let saw429Count = 0;

  for (const model of ordered) {
    if (opts.signal && opts.signal.aborted) {
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const label = keyLabel ? (model + ' (' + keyLabel + ')') : model;
    const callOpts = Object.assign({}, opts, { displayLabel: label });
    let reqBody = buildGeminiRequestBody(bodyObj, opts, null);

    if (useStream) {
      const t0 = Date.now();
      try {
        const sRes = await streamGeminiRequest(apiKey, model, reqBody, callOpts);
        saveModelsCache(apiKey, models, model);
        const isLite = isLiteModel(sRes.model);
        recordAiMetric({ provider: 'gemini', model: label, ok: true, status: '200', latencyMs: Date.now() - t0 });
        if (opts.onUsedModel) opts.onUsedModel(label, isLite);
        return {
          provider: 'gemini',
          model: label,
          rawModel: sRes.model,
          isLite,
          text: sRes.text,
          finishReason: sRes.finishReason,
          streamed: true,
          data: { candidates: [{ finishReason: sRes.finishReason, content: { parts: [{ text: sRes.text }] } }] }
        };
      } catch (se) {
        if (opts.signal && opts.signal.aborted) {
          const abortErr = new Error('تم إيقاف التوليد');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        if (se.message === 'NO_STREAM_BODY') {
          logDiag('Stream fallback on ' + label + ': ' + se.message);
        } else {
          lastErr = se.message;
          const isTimeout = se.code === 'FIRST_RESPONSE_TIMEOUT';
          const isEmpty = se.code === 'EMPTY_STREAM' || se.message === 'EMPTY_STREAM';
          const is429 = se.status === 429;
          recordAiMetric({
            provider: 'gemini',
            model: label,
            ok: false,
            status: isTimeout ? 'TIMEOUT' : (isEmpty ? '0CHARS' : (se.status || 'ERR')),
            latencyMs: Date.now() - t0,
            error: se.message
          });
          logDiag('Stream skipped ' + label + ': ' + se.message);
          if (se.status === 404) { markGeminiModelDead(apiKey, model); continue; }
          if (is429) {
            saw429Count++;
            freezeModel429('gemini', fp, model);
            const hasGroqOrOr = !opts.providerOnly && (getProviderKeys('groq').length > 0 || getProviderKeys('openrouter').length > 0);
            if (!opts.providerOnly && hasGroqOrOr) {
              throw makeFastFailoverError('HTTP 429 (' + label + ' — تجميد 10 دقائق)', 'RATE_LIMIT_429', 429);
            }
            continue;
          }
          if (isTimeout || isEmpty) {
            freezeModel429('gemini', fp, model);
            throw makeFastFailoverError(
              isEmpty ? ('أعاد النموذج 0 chars (' + label + ')') : se.message,
              isEmpty ? 'EMPTY_STREAM' : 'FIRST_RESPONSE_TIMEOUT',
              isEmpty ? '0CHARS' : 'TIMEOUT'
            );
          }
          if (se.status === 401 || se.status === 403) {
            setCooldown('gemkey::' + fp, COOLDOWN_KEY_MS);
            const authErr = new Error('HTTP ' + se.status + ' (' + label + ')');
            authErr.status = se.status;
            throw authErr;
          }
          if (se.status === 400) {
            // Retry safely with stepped-down token cap if rejected
            reqBody = buildGeminiRequestBody(bodyObj, opts, 32768);
          } else if (se.status === 503) {
            continue;
          }
        }
      }
    }

    const firstTimeoutMs = opts.firstResponseTimeoutMs || AI_FIRST_RESPONSE_TIMEOUT_MS;
    const sig = combineSignals(opts.signal, firstTimeoutMs);
    const t1 = Date.now();
    try {
      if (opts.onModel) opts.onModel(label, false);
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey),
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(reqBody), signal: sig.signal }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const finishReason = data?.candidates?.[0]?.finishReason || '';
        if (!text || !text.trim()) {
          recordAiMetric({ provider: 'gemini', model: label, ok: false, status: '0CHARS', latencyMs: Date.now() - t1, error: 'empty_response_0chars' });
          freezeModel429('gemini', fp, model);
          throw makeFastFailoverError('أعاد النموذج 0 chars (' + label + ')', 'EMPTY_STREAM', '0CHARS');
        }
        saveModelsCache(apiKey, models, model);
        const isLite = isLiteModel(model);
        recordAiMetric({ provider: 'gemini', model: label, ok: true, status: '200', latencyMs: Date.now() - t1 });
        if (opts.onUsedModel) opts.onUsedModel(label, isLite);
        return { provider: 'gemini', model: label, rawModel: model, isLite, text, finishReason, streamed: false, data };
      }
      lastErr = 'HTTP ' + res.status + ' (' + label + ')';
      recordAiMetric({ provider: 'gemini', model: label, ok: false, status: res.status, latencyMs: Date.now() - t1, error: lastErr });
      logDiag('Skipped ' + lastErr);
      if (res.status === 404) markGeminiModelDead(apiKey, model);
      else if (res.status === 429) {
        saw429Count++;
        freezeModel429('gemini', fp, model);
        const hasGroqOrOr = !opts.providerOnly && (getProviderKeys('groq').length > 0 || getProviderKeys('openrouter').length > 0);
        if (!opts.providerOnly && hasGroqOrOr) {
          throw makeFastFailoverError(lastErr + ' — تجميد 10 دقائق', 'RATE_LIMIT_429', 429);
        }
      } else if (res.status === 401 || res.status === 403) {
        setCooldown('gemkey::' + fp, COOLDOWN_KEY_MS);
        const authErr = new Error(lastErr);
        authErr.status = res.status;
        throw authErr;
      }
    } catch (e) {
      if (opts.signal && opts.signal.aborted) {
        const abortErr = new Error('تم إيقاف التوليد');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      if (e.status === 401 || e.status === 403 || e.fastFailover) throw e;
      if (sig.didTimeout()) {
        const toErr = makeFastFailoverError('انتهت مهلة الاستجابة (' + Math.round(firstTimeoutMs / 1000) + 's) على ' + label, 'FIRST_RESPONSE_TIMEOUT', 'TIMEOUT');
        recordAiMetric({ provider: 'gemini', model: label, ok: false, status: 'TIMEOUT', latencyMs: Date.now() - t1, error: toErr.message });
        freezeModel429('gemini', fp, model);
        throw toErr;
      }
      lastErr = e.message;
      recordAiMetric({ provider: 'gemini', model: label, ok: false, status: e.status || 'NET', latencyMs: Date.now() - t1, error: e.message });
      logDiag('Model ' + label + ' error: ' + e.message);
    } finally {
      sig.cleanup();
    }
  }
  if (saw429Count > 0 && saw429Count >= ordered.length) {
    setCooldown('gemkey::' + fp, COOLDOWN_KEY_MS);
  }
  throw new Error(lastErr || (strictMode ? STRICT_STRONG_BLOCK_MSG : ('لم يستجب أي موديل للمفتاح ' + keyLabel)));
}

// === محرك المزوّدات المجانية المتوافقة مع OpenAI (OpenRouter & Groq) ===
async function discoverGroqModels(apiKey) {
  try {
    const res = await fetchWithTimeout('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: 'Bearer ' + apiKey }
    }, 8000);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data || [])
      .map(m => String(m.id || ''))
      .filter(id => id && !/whisper|tts|audio|guard|embed|vision|orpheus|playai/i.test(id))
      .sort((a, b) => scoreGroqModel(a) - scoreGroqModel(b));
  } catch (_) {
    return [];
  }
}

async function callOpenAICompatProvider(provider, bodyObj, opts = {}) {
  const keys = getProviderKeys(provider);
  if (!keys.length) throw new Error(provider + ': لا يوجد مفتاح مضاف');
  const isOR = provider === 'openrouter';
  const strictMode = isStrictStrongMode() && !opts.allowLiteFallback;
  const endpoint = isOR
    ? 'https://openrouter.ai/api/v1/chat/completions'
    : 'https://api.groq.com/openai/v1/chat/completions';
  const configuredModel = String(document.getElementById(isOR ? 'openrouterModel' : 'groqModel')?.value || '').trim();
  let candidateModels = isOR
    ? Array.from(new Set([configuredModel || OPENROUTER_DEFAULT_MODEL, OPENROUTER_DEFAULT_MODEL]))
    : Array.from(new Set([configuredModel, ...GROQ_FREE_FALLBACK_MODELS].filter(Boolean)));
  if (strictMode) {
    const strongOnly = candidateModels.filter(m => !isLiteModel(m));
    if (strongOnly.length < candidateModels.length) {
      afAiMetrics.blockedLiteCount += (candidateModels.length - strongOnly.length);
    }
    candidateModels = strongOnly;
    if (!candidateModels.length) {
      recordAiMetric({ provider, model: configuredModel || 'lite-only', ok: false, status: 'BLOCKED_LITE', latencyMs: 0, error: 'strict_strong_mode' });
      throw new Error(STRICT_STRONG_BLOCK_MSG);
    }
  }
  if (!isOR) {
    // Keep non-lite strongest models ahead unless explicitly overridden by opts.preferModel or user
    const pref = opts.preferModel && !isLiteModel(opts.preferModel) ? opts.preferModel : '';
    candidateModels.sort((a, b) => {
      if (pref && a === pref) return -1;
      if (pref && b === pref) return 1;
      if (configuredModel && a === configuredModel && !isLiteModel(a)) return -1;
      if (configuredModel && b === configuredModel && !isLiteModel(b)) return 1;
      return scoreGroqModel(a) - scoreGroqModel(b);
    });
    if (pref && !candidateModels.includes(pref)) candidateModels.unshift(pref);
  }
  const firstTimeoutMs = opts.firstResponseTimeoutMs || AI_FIRST_RESPONSE_TIMEOUT_MS;
  const promptText = extractPromptTextFromBody(bodyObj);
  const temp = bodyObj?.generationConfig?.temperature ?? 0.3;
  const requestedMax = bodyObj?.generationConfig?.maxOutputTokens || 65536;
  const useStream = opts.stream !== false && typeof ReadableStream !== 'undefined';

  let lastErr = '';
  let fetchedGroqList = false;

  for (let ki = 0; ki < keys.length; ki++) {
    const apiKey = keys[ki];
    const fp = keyFingerprint(apiKey);
    const keyTag = keys.length > 1 ? ('K' + (ki + 1)) : '';
    const headers = {
      'Authorization': 'Bearer ' + apiKey,
      'Content-Type': 'application/json'
    };
    if (isOR) {
      headers['HTTP-Referer'] = (typeof location !== 'undefined' && /^https?:/.test(location.origin)) ? location.origin : 'https://appforge.local';
      headers['X-Title'] = 'AppForge';
    }

    for (let mi = 0; mi < candidateModels.length; mi++) {
      const model = candidateModels[mi];
      if (strictMode && isLiteModel(model)) continue;
      if (isOnCooldown(provider + '::' + fp + '::' + model) && mi < candidateModels.length - 1) continue;
      if (opts.signal && opts.signal.aborted) {
        const abortErr = new Error('تم إيقاف التوليد');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      const label = (isOR ? 'OR/' : 'Groq/') + model + (keyTag ? ' (' + keyTag + ')' : '');
      const modelMaxCap = getMaxOutputTokensForModel(provider, model);
      const maxTokens = Math.min(modelMaxCap, requestedMax);
      const sysText = typeof opts.systemPrompt === 'string' ? opts.systemPrompt : STRICT_SYSTEM_PROMPT;
      const messages = (opts.useSystemPrompt !== false && sysText)
        ? [{ role: 'system', content: sysText }, { role: 'user', content: promptText }]
        : [{ role: 'user', content: promptText }];
      let reqBody = {
        model,
        messages,
        temperature: temp,
        max_tokens: maxTokens,
        stream: useStream
      };

      if (useStream) {
        const sig = combineSignals(opts.signal, firstTimeoutMs);
        const t0 = Date.now();
        let gotFirstChunk = false;
        try {
          const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(reqBody), signal: sig.signal });
          if (!res.ok) {
            const err = new Error('HTTP ' + res.status + ' (' + label + ')');
            err.status = res.status;
            if (res.status === 429) { err.code = 'RATE_LIMIT_429'; err.fastFailover = true; }
            throw err;
          }
          if (!res.body || typeof res.body.getReader !== 'function') throw new Error('NO_STREAM_BODY');
          if (opts.onModel) opts.onModel(label, true);
          const reader = res.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let buffer = '';
          let fullText = '';
          let finishReason = 'STOP';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';
            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              const payload = line.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const j = JSON.parse(payload);
                const delta = j?.choices?.[0]?.delta?.content || '';
                if (delta) {
                  if (!gotFirstChunk) gotFirstChunk = true;
                  sig.resetTimeout(AI_STREAM_IDLE_TIMEOUT_MS);
                  fullText += delta;
                  if (opts.onChunk) opts.onChunk(fullText, delta, label);
                }
                const fr = j?.choices?.[0]?.finish_reason;
                if (fr) finishReason = fr === 'length' ? 'MAX_TOKENS' : 'STOP';
              } catch (_) {}
            }
          }
          if (!fullText) throw makeFastFailoverError('EMPTY_STREAM', 'EMPTY_STREAM', '0CHARS');
          const isLite = isLiteModel(model);
          recordAiMetric({ provider, model: label, ok: true, status: '200', latencyMs: Date.now() - t0 });
          if (opts.onUsedModel) opts.onUsedModel(label, isLite);
          return {
            provider,
            model: label,
            rawModel: model,
            isLite,
            text: fullText,
            finishReason,
            streamed: true,
            data: { candidates: [{ finishReason, content: { parts: [{ text: fullText }] } }] }
          };
        } catch (se) {
          if (opts.signal && opts.signal.aborted) {
            const abortErr = new Error('تم إيقاف التوليد');
            abortErr.name = 'AbortError';
            throw abortErr;
          }
          if (se.message !== 'NO_STREAM_BODY') {
            const isTimeout = sig.didTimeout() || se.code === 'FIRST_RESPONSE_TIMEOUT';
            const isEmpty = se.code === 'EMPTY_STREAM' || se.message === 'EMPTY_STREAM';
            lastErr = isTimeout ? ('انتهت مهلة الاستجابة (' + Math.round(firstTimeoutMs / 1000) + 's) على ' + label) : (isEmpty ? ('أعاد النموذج 0 chars (' + label + ')') : se.message);
            recordAiMetric({ provider, model: label, ok: false, status: isTimeout ? 'TIMEOUT' : (isEmpty ? '0CHARS' : (se.status || 'ERR')), latencyMs: Date.now() - t0, error: lastErr });
            logDiag(provider + ' stream skipped ' + label + ': ' + lastErr);
            if (se.status === 429 || isTimeout || isEmpty) {
              freezeModel429(provider, fp, model);
              continue;
            }
            if (se.status === 401 || se.status === 403) break;
            if (se.status === 404) {
              if (!isOR && !fetchedGroqList) {
                fetchedGroqList = true;
                const live = await discoverGroqModels(apiKey);
                live.forEach(lm => { if ((!strictMode || !isLiteModel(lm)) && !candidateModels.includes(lm)) candidateModels.push(lm); });
              }
              continue;
            }
            if (se.status === 400) {
              const stepped = reqBody.max_tokens > 32768 ? 32768 : (reqBody.max_tokens > 16384 ? 16384 : 8192);
              reqBody = Object.assign({}, reqBody, { max_tokens: stepped });
            } else if (se.status === 503) {
              continue;
            }
          }
        } finally {
          sig.cleanup();
        }
      }

      // Non-streaming fallback (strict 35s timeout)
      const sig = combineSignals(opts.signal, firstTimeoutMs);
      const t1 = Date.now();
      try {
        if (opts.onModel) opts.onModel(label, false);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(Object.assign({}, reqBody, { stream: false })),
          signal: sig.signal
        });
        if (res.ok) {
          const data = await res.json();
          const text = data?.choices?.[0]?.message?.content || '';
          const fr = data?.choices?.[0]?.finish_reason === 'length' ? 'MAX_TOKENS' : 'STOP';
          if (!text || !text.trim()) {
            recordAiMetric({ provider, model: label, ok: false, status: '0CHARS', latencyMs: Date.now() - t1, error: 'empty_response_0chars' });
            freezeModel429(provider, fp, model);
            lastErr = 'أعاد النموذج 0 chars (' + label + ')';
            continue;
          }
          const isLite = isLiteModel(model);
          recordAiMetric({ provider, model: label, ok: true, status: '200', latencyMs: Date.now() - t1 });
          if (opts.onUsedModel) opts.onUsedModel(label, isLite);
          return {
            provider,
            model: label,
            rawModel: model,
            isLite,
            text,
            finishReason: fr,
            streamed: false,
            data: { candidates: [{ finishReason: fr, content: { parts: [{ text }] } }] }
          };
        }
        lastErr = 'HTTP ' + res.status + ' (' + label + ')';
        recordAiMetric({ provider, model: label, ok: false, status: res.status, latencyMs: Date.now() - t1, error: lastErr });
        logDiag(provider + ' skipped ' + lastErr);
        if (res.status === 429) freezeModel429(provider, fp, model);
        else if (res.status === 401 || res.status === 403) break;
        else if (res.status === 404 && !isOR && !fetchedGroqList) {
          fetchedGroqList = true;
          const live = await discoverGroqModels(apiKey);
          live.forEach(lm => { if ((!strictMode || !isLiteModel(lm)) && !candidateModels.includes(lm)) candidateModels.push(lm); });
        }
      } catch (e) {
        if (opts.signal && opts.signal.aborted) {
          const abortErr = new Error('تم إيقاف التوليد');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        const isTimeout = sig.didTimeout();
        lastErr = isTimeout ? ('انتهت مهلة الاستجابة (' + Math.round(firstTimeoutMs / 1000) + 's) على ' + label) : e.message;
        recordAiMetric({ provider, model: label, ok: false, status: isTimeout ? 'TIMEOUT' : (e.status || 'NET'), latencyMs: Date.now() - t1, error: lastErr });
        if (isTimeout) freezeModel429(provider, fp, model);
        logDiag(provider + ' error ' + label + ': ' + lastErr);
      } finally {
        sig.cleanup();
      }
    }
  }
  throw new Error(lastErr || (strictMode ? STRICT_STRONG_BLOCK_MSG : ('فشل الاتصال بـ ' + provider)));
}

// === البروكسي السحابي الافتراضي (OpenAI Chat Completions POST بدون الحاجة لمفتاح API) ===
function extractProxyText(data) {
  if (!data) return { text: '', finishReason: 'STOP', model: '' };
  if (typeof data === 'string') return { text: data, finishReason: 'STOP', model: '' };
  const choice = data?.choices?.[0];
  if (choice) {
    const t = choice?.message?.content ?? choice?.text ?? choice?.delta?.content ?? '';
    const fr = choice?.finish_reason === 'length' ? 'MAX_TOKENS' : 'STOP';
    return { text: String(t || ''), finishReason: fr, model: String(data?.model || '') };
  }
  const gemText = data?.candidates?.[0]?.content?.parts?.map(p => (p && typeof p.text === 'string' ? p.text : '')).join('') || '';
  if (gemText) {
    return {
      text: gemText,
      finishReason: data?.candidates?.[0]?.finishReason || 'STOP',
      model: String(data?.modelVersion || data?.model || '')
    };
  }
  const fallbackTxt = data?.text ?? data?.response ?? data?.output ?? data?.content ?? '';
  return { text: String(fallbackTxt || ''), finishReason: 'STOP', model: String(data?.model || '') };
}

async function callCloudProxyProvider(bodyObj, opts = {}) {
  const endpoint = getCloudProxyUrl();
  if (!/^https?:\/\//i.test(endpoint)) {
    throw new Error('رابط البروكسي السحابي غير صالح');
  }
  const rawPromptText = extractPromptTextFromBody(bodyObj);
  const maxPromptCap = opts.maxPromptChars || AI_PROXY_SAFE_PROMPT_MAX_CHARS;
  const promptText = rawPromptText.length > maxPromptCap
    ? compactLargePrompt(rawPromptText, maxPromptCap)
    : rawPromptText;
  if (rawPromptText.length > maxPromptCap) {
    logDiag('CloudProxy compacted prompt: ' + rawPromptText.length + ' -> ' + promptText.length + ' chars');
    if (opts.onStatus) opts.onStatus('📦 تم تلخيص الحمولة الكبيرة (' + rawPromptText.length + ' ← ' + promptText.length + ' حرف) لمنع خطأ 413...');
  }
  const temp = bodyObj?.generationConfig?.temperature ?? 0.3;
  const sysText = typeof opts.systemPrompt === 'string' ? opts.systemPrompt : STRICT_SYSTEM_PROMPT;
  const messages = (opts.useSystemPrompt !== false && sysText)
    ? [{ role: 'system', content: sysText }, { role: 'user', content: promptText }]
    : [{ role: 'user', content: promptText }];
  const reqBody = {
    messages,
    temperature: temp
  };
  const firstTimeoutMs = opts.firstResponseTimeoutMs || AI_FIRST_RESPONSE_TIMEOUT_MS;
  const sig = combineSignals(opts.signal, firstTimeoutMs);
  const t0 = Date.now();
  const baseLabel = 'CloudProxy';

  try {
    if (opts.onModel) opts.onModel(baseLabel, false);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
      signal: sig.signal
    });
    if (!res.ok) {
      let errDetail = '';
      try { errDetail = (await res.text()).slice(0, 1200); } catch (_) {}
      const rawLogMsg = 'HTTP ' + res.status + ' (' + baseLabel + ')' + (errDetail ? (': ' + errDetail.slice(0, 320)) : '');
      const friendlyMsg = formatFriendlyAiError(res.status, errDetail, baseLabel);
      recordAiMetric({ provider: 'proxy', model: baseLabel, ok: false, status: res.status, latencyMs: Date.now() - t0, error: rawLogMsg });
      logDiag('CloudProxy error: ' + rawLogMsg);
      if (isPayloadTooLargeError(res.status, errDetail)) {
        const pErr = new Error('حجم الطلب أكبر من الحد المسموح (413) — جارٍ تقليص السياق وإعادة المحاولة تلقائياً...');
        pErr.status = 413;
        pErr.code = 'PAYLOAD_TOO_LARGE';
        pErr.isPayloadTooLarge = true;
        throw pErr;
      }
      if (isRateLimitErrorText(res.status, errDetail)) {
        const hasBackupKeys = getGeminiKeys().length > 0 || getProviderKeys('groq').length > 0 || getProviderKeys('openrouter').length > 0;
        if (hasBackupKeys) setCooldown('model429::proxy::default', COOLDOWN_429_MS);
        throw makeFastFailoverError(friendlyMsg, 'RATE_LIMIT_429', 429);
      }
      const err = new Error(friendlyMsg);
      err.status = res.status;
      throw err;
    }

    const cType = String(res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '').toLowerCase();
    let fullText = '';
    let finishReason = 'STOP';
    let reportedModel = '';
    let streamed = false;

    if (cType.includes('text/event-stream') && res.body && typeof res.body.getReader === 'function') {
      streamed = true;
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const j = JSON.parse(payload);
            const parsedChunk = extractProxyText(j);
            if (parsedChunk.model) reportedModel = parsedChunk.model;
            if (parsedChunk.text) {
              sig.resetTimeout(AI_STREAM_IDLE_TIMEOUT_MS);
              fullText += parsedChunk.text;
              if (opts.onChunk) opts.onChunk(fullText, parsedChunk.text, reportedModel ? ('CloudProxy/' + reportedModel) : baseLabel);
            }
            if (parsedChunk.finishReason && parsedChunk.finishReason !== 'STOP') finishReason = parsedChunk.finishReason;
          } catch (_) {}
        }
      }
    } else {
      const rawText = await res.text();
      if (!rawText || !rawText.trim()) {
        recordAiMetric({ provider: 'proxy', model: baseLabel, ok: false, status: '0CHARS', latencyMs: Date.now() - t0, error: 'empty_response_0chars' });
        throw makeFastFailoverError('أعاد البروكسي السحابي 0 chars', 'EMPTY_STREAM', '0CHARS');
      }
      let parsedJson = null;
      try { parsedJson = JSON.parse(rawText); } catch (_) {}
      if (parsedJson && typeof parsedJson === 'object') {
        if (parsedJson.error) {
          const eMsg = typeof parsedJson.error === 'string' ? parsedJson.error : (parsedJson.error.message || JSON.stringify(parsedJson.error));
          const wrappedDetail = rawText.slice(0, 1200);
          if (isPayloadTooLargeError(parsedJson.error.status || parsedJson.error.code, wrappedDetail)) {
            const pErr = new Error('حجم الطلب أكبر من الحد المسموح (413) — جارٍ تقليص السياق وإعادة المحاولة تلقائياً...');
            pErr.status = 413;
            pErr.code = 'PAYLOAD_TOO_LARGE';
            pErr.isPayloadTooLarge = true;
            throw pErr;
          }
          const eCode = isRateLimitErrorText(parsedJson.error.status || parsedJson.error.code, wrappedDetail) ? 429 : (parsedJson.error.status || 0);
          const fErr = new Error(formatFriendlyAiError(eCode, wrappedDetail, baseLabel));
          if (eCode) fErr.status = eCode;
          throw fErr;
        }
        const ext = extractProxyText(parsedJson);
        fullText = ext.text;
        finishReason = ext.finishReason;
        reportedModel = ext.model;
      } else {
        fullText = rawText;
      }
    }

    if (!fullText || !fullText.trim()) {
      recordAiMetric({ provider: 'proxy', model: baseLabel, ok: false, status: '0CHARS', latencyMs: Date.now() - t0, error: 'empty_response_0chars' });
      throw makeFastFailoverError('أعاد البروكسي السحابي 0 chars', 'EMPTY_STREAM', '0CHARS');
    }

    const label = reportedModel ? ('CloudProxy/' + reportedModel) : baseLabel;
    const isLite = reportedModel ? isLiteModel(reportedModel) : false;
    if (!streamed && opts.onChunk) opts.onChunk(fullText, fullText, label);
    recordAiMetric({ provider: 'proxy', model: label, ok: true, status: '200', latencyMs: Date.now() - t0 });
    if (opts.onUsedModel) opts.onUsedModel(label, isLite);
    return {
      provider: 'proxy',
      model: label,
      rawModel: reportedModel || 'proxy-default',
      isLite,
      text: fullText,
      finishReason,
      streamed,
      data: { candidates: [{ finishReason, content: { parts: [{ text: fullText }] } }] }
    };
  } catch (e) {
    if (opts.signal && opts.signal.aborted) {
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (sig.didTimeout()) {
      const toErr = makeFastFailoverError('انتهت مهلة البروكسي السحابي (' + Math.round(firstTimeoutMs / 1000) + 's)', 'FIRST_RESPONSE_TIMEOUT', 'TIMEOUT');
      recordAiMetric({ provider: 'proxy', model: baseLabel, ok: false, status: 'TIMEOUT', latencyMs: Date.now() - t0, error: toErr.message });
      throw toErr;
    }
    if (!e.fastFailover && e.status === undefined) {
      recordAiMetric({ provider: 'proxy', model: baseLabel, ok: false, status: 'NET', latencyMs: Date.now() - t0, error: e.message });
    }
    throw e;
  } finally {
    sig.cleanup();
  }
}

async function callCustomOpenAiProvider(bodyObj, opts = {}) {
  const cfg = getCustomAiConfig();
  if (!/^https?:\/\//i.test(cfg.url) || !cfg.model) {
    throw new Error('أدخل رابط API ونموذج المزوّد المخصّص في الإعدادات');
  }
  const endpoint = /\/chat\/completions$/i.test(cfg.url) ? cfg.url : (cfg.url + '/chat/completions');
  const promptText = extractPromptTextFromBody(bodyObj);
  const temp = bodyObj?.generationConfig?.temperature ?? 0.25;
  const maxTokens = bodyObj?.generationConfig?.maxOutputTokens || 16384;
  const sysText = typeof opts.systemPrompt === 'string' ? opts.systemPrompt : STRICT_SYSTEM_PROMPT;
  const messages = (opts.useSystemPrompt !== false && sysText)
    ? [{ role: 'system', content: sysText }, { role: 'user', content: promptText }]
    : [{ role: 'user', content: promptText }];
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.key) headers['Authorization'] = 'Bearer ' + cfg.key;
  const label = 'Custom/' + cfg.model;
  const firstTimeoutMs = opts.firstResponseTimeoutMs || AI_FIRST_RESPONSE_TIMEOUT_MS;
  const sig = combineSignals(opts.signal, firstTimeoutMs);
  const t0 = Date.now();
  try {
    if (opts.onModel) opts.onModel(label, false);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: cfg.model, messages, temperature: temp, max_tokens: maxTokens, stream: false }),
      signal: sig.signal
    });
    if (!res.ok) {
      let errDetail = '';
      try { errDetail = (await res.text()).slice(0, 600); } catch (_) {}
      const friendly = formatFriendlyAiError(res.status, errDetail, label);
      recordAiMetric({ provider: 'custom', model: label, ok: false, status: res.status, latencyMs: Date.now() - t0, error: friendly });
      if (isPayloadTooLargeError(res.status, errDetail)) {
        const pErr = new Error(friendly);
        pErr.status = 413;
        pErr.isPayloadTooLarge = true;
        throw pErr;
      }
      const err = new Error(friendly);
      err.status = res.status;
      throw err;
    }
    const data = await res.json();
    const ext = extractProxyText(data);
    if (!ext.text || !ext.text.trim()) {
      recordAiMetric({ provider: 'custom', model: label, ok: false, status: '0CHARS', latencyMs: Date.now() - t0, error: 'empty_response_0chars' });
      throw makeFastFailoverError('أعاد المزوّد المخصّص استجابة فارغة (0 chars)', 'EMPTY_STREAM', '0CHARS');
    }
    const isLite = isLiteModel(cfg.model);
    if (opts.onChunk) opts.onChunk(ext.text, ext.text, label);
    recordAiMetric({ provider: 'custom', model: label, ok: true, status: '200', latencyMs: Date.now() - t0 });
    if (opts.onUsedModel) opts.onUsedModel(label, isLite);
    return {
      provider: 'custom',
      model: label,
      rawModel: cfg.model,
      isLite,
      text: ext.text,
      finishReason: ext.finishReason,
      streamed: false,
      data: { candidates: [{ finishReason: ext.finishReason, content: { parts: [{ text: ext.text }] } }] }
    };
  } catch (e) {
    if (opts.signal && opts.signal.aborted) {
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (sig.didTimeout()) {
      const toErr = makeFastFailoverError('انتهت مهلة المزوّد المخصّص (' + Math.round(firstTimeoutMs / 1000) + 's)', 'FIRST_RESPONSE_TIMEOUT', 'TIMEOUT');
      recordAiMetric({ provider: 'custom', model: label, ok: false, status: 'TIMEOUT', latencyMs: Date.now() - t0, error: toErr.message });
      throw toErr;
    }
    if (/failed to fetch|networkerror|load failed/i.test(String(e?.message || '')) && /^https?:\/\/api\.z\.ai\b/i.test(cfg.url)) {
      const corsErr = new Error('خادم api.z.ai يحجب اتصال المتصفح المباشر (CORS Preflight). أضف مفتاح ZAI_API_KEY داخل Cloudflare Worker (worker/index.js) واستخدم البروكسي السحابي بدل الاتصال المباشر.');
      recordAiMetric({ provider: 'custom', model: label, ok: false, status: 'CORS', latencyMs: Date.now() - t0, error: corsErr.message });
      throw corsErr;
    }
    throw e;
  } finally {
    sig.cleanup();
  }
}

async function generateWithFallbackCore(apiKey, bodyObj, opts = {}) {
  const queue = opts.providerOnly ? [opts.providerOnly] : getFallbackProviderOrder(opts).slice();
  const attempted = new Set();
  const errors = [];
  let geminiRetryFlashUsed = false;
  let geminiHitModel429 = false;
  let compactLevel = 0;
  let activeBody = bodyObj;
  let proxy429Retried = false;

  const tryCompactBodyFor413 = (err) => {
    const isTooLarge = err && (err.isPayloadTooLarge || isPayloadTooLargeError(err.status, err.message));
    if (!isTooLarge) return false;
    const origTxt = extractPromptTextFromBody(activeBody);
    while (compactLevel < AI_413_RETRY_CAPS.length) {
      const cap = AI_413_RETRY_CAPS[compactLevel++];
      if (origTxt.length <= cap) continue;
      const nextTxt = compactLargePrompt(origTxt, cap);
      if (nextTxt.length >= origTxt.length) continue;
      activeBody = cloneBodyWithPrompt(activeBody, nextTxt);
      const note = '📦 حجم الطلب تجاوز الحد (413) — إعادة المحاولة بسياق مختصر (' + nextTxt.length + ' حرف)...';
      logDiag('Auto-compact 413 retry level ' + compactLevel + ': ' + origTxt.length + ' -> ' + nextTxt.length + ' chars');
      if (opts.onStatus) opts.onStatus(note);
      toast(note);
      return true;
    }
    return false;
  };

  const promoteFastFailover = (reasonLabel) => {
    if (opts.providerOnly) return;
    // Immediately prioritize Groq (openai/gpt-oss-120b) then OpenRouter on timeout / 0 chars / 429
    const priority = [];
    if (!attempted.has('groq') && getProviderKeys('groq').length > 0) priority.push('groq');
    if (!attempted.has('openrouter') && getProviderKeys('openrouter').length > 0) priority.push('openrouter');
    if (priority.length) {
      const rest = queue.filter(p => !priority.includes(p) && !attempted.has(p));
      queue.length = 0;
      queue.push(...priority, ...rest);
      const nextName = priority[0] === 'groq' ? 'Groq (openai/gpt-oss-120b)' : 'OpenRouter';
      toast('⚡ ' + reasonLabel + ' — تحويل فوري إلى ' + nextName + '...');
      logDiag('FAST FAILOVER (' + reasonLabel + ') -> ' + queue.join(' -> '));
    }
  };

  while (queue.length > 0) {
    const provider = queue.shift();
    if (attempted.has(provider)) continue;
    attempted.add(provider);

    if (opts.signal && opts.signal.aborted) {
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (provider === 'custom') {
      if (!hasCustomAiProvider()) continue;
      try {
        return await callCustomOpenAiProvider(activeBody, opts);
      } catch (ce) {
        if (ce && ce.name === 'AbortError') throw ce;
        if (tryCompactBodyFor413(ce)) {
          attempted.delete('custom');
          queue.unshift('custom');
          continue;
        }
        errors.push('Custom: ' + ce.message);
        logDiag('Custom AI fallback -> next (' + ce.message + ')');
      }
    } else if (provider === 'proxy') {
      if (!isCloudProxyEnabled() && opts.providerOnly !== 'proxy') continue;
      if (opts.providerOnly !== 'proxy' && isOnCooldown('model429::proxy::default')) {
        const hasOther = getGeminiKeys(apiKey).length > 0 || getProviderKeys('groq').length > 0 || getProviderKeys('openrouter').length > 0;
        if (hasOther) continue;
      }
      try {
        return await callCloudProxyProvider(activeBody, opts);
      } catch (pxErr) {
        if (pxErr && pxErr.name === 'AbortError') throw pxErr;
        if (tryCompactBodyFor413(pxErr)) {
          attempted.delete('proxy');
          queue.unshift('proxy');
          continue;
        }
        const hasBackup = !opts.providerOnly && (getGeminiKeys(apiKey).length > 0 || getProviderKeys('groq').length > 0 || getProviderKeys('openrouter').length > 0);
        if (pxErr && pxErr.status === 429 && !hasBackup && !proxy429Retried) {
          proxy429Retried = true;
          const retryDelay = opts.retry429DelayMs !== undefined ? opts.retry429DelayMs : AI_429_RETRY_DELAY_MS;
          const msg429 = '⏳ ضغط حصص (HTTP 429) — إعادة محاولة مضبوطة خلال ' + (retryDelay / 1000).toFixed(1) + 's...';
          if (opts.onStatus) opts.onStatus(msg429);
          toast(msg429);
          await waitWithAbort(retryDelay, opts.signal);
          attempted.delete('proxy');
          queue.unshift('proxy');
          continue;
        }
        errors.push('CloudProxy: ' + pxErr.message);
        logDiag('CloudProxy fallback -> next (' + pxErr.message + ')');
        if (hasBackup) {
          toast('⚠️ تعذّر البروكسي السحابي — جارٍ التحويل للمزوّد البديل...');
        }
      }
    } else if (provider === 'gemini') {
      const keys = getGeminiKeys(apiKey);
      if (!keys.length) continue;
      const hasExternalFallback = !opts.providerOnly && (getProviderKeys('groq').length > 0 || getProviderKeys('openrouter').length > 0);
      // Rotate healthy keys first, cooled-down keys last
      const indexed = keys.map((k, idx) => ({ k, idx, cooling: isOnCooldown('gemkey::' + keyFingerprint(k)) }));
      indexed.sort((a, b) => Number(a.cooling) - Number(b.cooling));
      let fastReason = '';
      let compacted = false;
      for (const item of indexed) {
        const keyLabel = keys.length > 1 ? ('K' + (item.idx + 1)) : '';
        try {
          return await generateWithSingleGeminiKey(item.k, keyLabel, activeBody, opts);
        } catch (ge) {
          if (ge && ge.name === 'AbortError') throw ge;
          if (tryCompactBodyFor413(ge)) {
            attempted.delete('gemini');
            queue.unshift('gemini');
            compacted = true;
            break;
          }
          errors.push('Gemini' + (keyLabel ? '[' + keyLabel + ']' : '') + ': ' + ge.message);
          logDiag('Key rotation -> next (failed ' + (keyLabel || 'K1') + ': ' + ge.message + ')');
          if (ge && (ge.fastFailover || ge.status === 429 || ge.code === 'FIRST_RESPONSE_TIMEOUT' || ge.code === 'EMPTY_STREAM')) {
            geminiHitModel429 = true;
            fastReason = ge.code === 'FIRST_RESPONSE_TIMEOUT'
              ? 'انتهت مهلة Gemini (35s)'
              : (ge.code === 'EMPTY_STREAM' ? 'أعاد Gemini استجابة فارغة (0 chars)' : 'تجميد نموذج Gemini لمدة 10 دقائق (429)');
            if (hasExternalFallback) break;
          }
        }
      }
      if (compacted) continue;
      if (!opts.providerOnly) {
        if (fastReason) {
          promoteFastFailover(fastReason);
        } else {
          const nextProv = queue.find(p => !attempted.has(p) && (p === 'proxy' ? isCloudProxyEnabled() : getProviderKeys(p).length > 0));
          if (nextProv) toast('⚠️ استُنفدت مفاتيح Gemini — جارٍ التحويل التلقائي إلى ' + (nextProv === 'groq' ? 'Groq (openai/gpt-oss-120b)' : (nextProv === 'proxy' ? 'البروكسي السحابي' : 'OpenRouter')) + '...');
        }
      }
    } else if (provider === 'openrouter' || provider === 'groq') {
      if (!getProviderKeys(provider).length) continue;
      const callOpts = provider === 'groq'
        ? Object.assign({}, opts, { preferModel: opts.preferModel || 'openai/gpt-oss-120b' })
        : opts;
      try {
        return await callOpenAICompatProvider(provider, activeBody, callOpts);
      } catch (pe) {
        if (pe && pe.name === 'AbortError') throw pe;
        if (tryCompactBodyFor413(pe)) {
          attempted.delete(provider);
          queue.unshift(provider);
          continue;
        }
        errors.push(provider + ': ' + pe.message);
        logDiag('Provider fallback -> next (' + provider + ': ' + pe.message + ')');
        if (!opts.providerOnly && provider === 'openrouter' && !attempted.has('groq') && getProviderKeys('groq').length > 0) {
          promoteFastFailover('تعذّر OpenRouter');
        }
      }
    }

    // إذا تعذّر Groq/OpenRouter بعد تجميد نموذج Pro على Gemini، أعد محاولة Gemini مرة واحدة لتجربة نموذج Flash نشط غير مجمّد
    if (!queue.length && !opts.providerOnly && geminiHitModel429 && !geminiRetryFlashUsed && attempted.has('gemini') && getGeminiKeys(apiKey).length > 0) {
      geminiRetryFlashUsed = true;
      attempted.delete('gemini');
      queue.push('gemini');
      logDiag('Retry Gemini with active unfrozen Flash model after external fallback failure.');
    }
  }
  let finalErrMsg = errors.length === 1
    ? String(errors[0]).replace(/^(?:CloudProxy|Gemini(?:\[K\d+\])?|groq|openrouter):\s*/i, '')
    : (errors.length ? errors.join(' | ') : 'فعّل البروكسي السحابي أو أضف مفتاح Gemini أو OpenRouter أو Groq في الإعدادات أولاً');
  if (/جارٍ تقليص السياق وإعادة المحاولة/.test(finalErrMsg)) {
    finalErrMsg = 'الطلب أكبر من الحد المسموح للنموذج الحالي (413). قلّل الوصف أو عدّل ملفاً واحداً في كل مرة.';
  }
  throw new Error(finalErrMsg);
}

async function generateWithFallback(apiKey, bodyObj, opts = {}) {
  if (opts._inAiQueue) {
    return await generateWithFallbackCore(apiKey, bodyObj, opts);
  }
  return await enqueueAiRequest(
    () => generateWithFallbackCore(apiKey, bodyObj, Object.assign({}, opts, { _inAiQueue: true })),
    opts
  );
}

// === دمج الإكمال التلقائي بدون تكرار الأجزاء ===
function stitchContinuation(baseText, additionText) {
  const base = String(baseText || '');
  let add = String(additionText || '')
    .replace(/^```(?:html|css|js|javascript|sql|markdown|md)?\s*/i, '')
    .replace(/\s*```$/i, '');
  if (!add) return base;
  const maxOverlap = Math.min(400, base.length, add.length);
  for (let len = maxOverlap; len >= 18; len--) {
    if (base.endsWith(add.slice(0, len))) {
      return base + add.slice(len);
    }
  }
  return base + add;
}

// === استدعاء AI بسقف أقصى للمخرجات (65536) وإكمال تلقائي (Auto-Continue) عند الانقطاع ===
async function callAiWithAutoContinue(apiKey, prompt, opts = {}) {
  const maxContinuations = typeof opts.maxContinuations === 'number' ? opts.maxContinuations : 2;
  const maxOut = opts.maxOutputTokens || 65536;
  const temp = typeof opts.temperature === 'number' ? opts.temperature : 0.25;
  let lastModel = '';
  let usedLite = false;
  let lastFinish = '';
  let anyStreamed = false;

  const firstRes = await generateWithFallback(apiKey, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: temp, maxOutputTokens: maxOut }
  }, opts);

  let accumulated = String(firstRes.text || '');
  lastModel = firstRes.model || '';
  usedLite = !!firstRes.isLite || isLiteModel(firstRes.rawModel || firstRes.model);
  lastFinish = firstRes.finishReason || '';
  anyStreamed = !!firstRes.streamed;

  let continuations = 0;
  while (continuations < maxContinuations) {
    if (opts.signal && opts.signal.aborted) {
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const truncatedByLimit = lastFinish === 'MAX_TOKENS' || lastFinish === 'length';
    const incompleteByCheck = typeof opts.isComplete === 'function' ? !opts.isComplete(accumulated, lastFinish) : false;
    if (!truncatedByLimit && !incompleteByCheck) break;

    continuations++;
    logDiag('Auto-Continue (' + continuations + '/' + maxContinuations + ') triggered (finish=' + (lastFinish || 'incomplete') + ', len=' + accumulated.length + ')');
    if (opts.onContinue) opts.onContinue(continuations, maxContinuations, accumulated.length);
    const tail = accumulated.slice(-900);
    const contPrompt = 'توقف المخرج قبل نهايته. أكمل الكود مباشرةً من بعد آخر سطر بالضبط بدون إعادة ما سبق، وبدون أي شرح أو مقدمات أو ```:\n\nآخر جزء من المخرج:\n' + tail;
    const baseSnapshot = accumulated;
    const contOpts = Object.assign({}, opts, {
      onChunk: opts.onChunk ? (chunkTxt, added, m) => opts.onChunk(stitchContinuation(baseSnapshot, chunkTxt), added, m) : undefined
    });
    const contRes = await generateWithFallback(apiKey, {
      contents: [{ parts: [{ text: contPrompt }] }],
      generationConfig: { temperature: 0.15, maxOutputTokens: maxOut }
    }, contOpts);
    accumulated = stitchContinuation(accumulated, contRes.text || '');
    lastModel = contRes.model || lastModel;
    if (contRes.isLite || isLiteModel(contRes.rawModel || contRes.model)) usedLite = true;
    lastFinish = contRes.finishReason || '';
    if (contRes.streamed) anyStreamed = true;
  }

  return {
    text: accumulated,
    model: lastModel,
    isLite: usedLite,
    finishReason: lastFinish,
    streamed: anyStreamed,
    continuations
  };
}

// === توليد الكود مع إعادة المحاولة والتصحيح التلقائي والبث الحي + الإكمال التلقائي ===
async function callGemini(apiKey, prompt, opts = {}) {
  let currentPrompt = prompt;
  let lastErr = '';
  let usedModel = '';
  let usedLite = false;
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (opts.signal && opts.signal.aborted) {
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (opts.onAttempt) opts.onAttempt(attempt);
    const res = await callAiWithAutoContinue(apiKey, currentPrompt, Object.assign({}, opts, {
      temperature: attempt === 1 ? 0.25 : 0.15,
      maxOutputTokens: 65536,
      isComplete: (t) => /<\/html>/i.test(t)
    }));
    usedModel = res.model;
    usedLite = !!res.isLite;
    logDiag('Attempt ' + attempt + ' generated with ' + res.model + (res.streamed ? ' (SSE stream)' : '') + (res.continuations ? ' (continued x' + res.continuations + ')' : ''));
    let txt = String(res.text || '');
    txt = txt.replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
    if (typeof sanitizeHtmlOutput === 'function' && /<html/i.test(txt)) {
      const cleanedHtml = sanitizeHtmlOutput(txt);
      if (cleanedHtml) txt = cleanedHtml;
    }
    const issues = validateGeneratedCode(txt, res.finishReason || '');
    if (issues.length === 0) {
      setLiteModelWarning(usedLite, usedModel);
      if (usedLite) toast('⚠️ ' + LITE_MODEL_WARN_MSG);
      logDiag('Auto-Validator & Syntax PASSED (attempt ' + attempt + ')');
      return txt;
    }
    lastErr = issues.join(' | ');
    logDiag('Validator FAILED (attempt ' + attempt + '): ' + lastErr);
    if (attempt < 2) {
      toast('🔄 جارٍ التصحيح التلقائي لضمان عمل كل الأزرار...');
      currentPrompt = 'الكود السابق فشل في فحص الجودة للأسباب التالية:\n- ' + issues.join('\n- ') + '\n\nأعد كتابة ملف HTML الكامل (من <!DOCTYPE html> إلى </html>) بعد إصلاح كل الأخطاء تماماً وبدون أي تعليقات اختصار أو alert/prompt/confirm أو أزرار شكلية:\n\nالطلب الأصلي:\n' + prompt;
    }
  }
  throw new Error('فشل فحص الجودة بعد محاولتين: ' + lastErr);
}

async function testGeminiKey() {
  const keys = getGeminiKeys();
  if (!keys.length) return toast('أضف مفتاح Gemini API واحد على الأقل أولاً ثم اضغط فحص');
  toast('جارٍ فحص ' + keys.length + ' مفتاح Gemini واستبعاد النماذج القديمة...');
  logDiag('Testing ' + keys.length + ' Gemini key(s) with deprecated-model filter...');
  const okList = [];
  const liteOnlyList = [];
  const failList = [];
  for (let i = 0; i < keys.length; i++) {
    const label = keys.length > 1 ? ('K' + (i + 1)) : 'K1';
    try {
      const { model, isLite } = await generateWithSingleGeminiKey(keys[i], label, { contents: [{ parts: [{ text: 'قل: OK' }] }] }, { stream: false, forceRefreshModels: true, allowLiteFallback: true });
      okList.push(model);
      if (isLite) liteOnlyList.push(label);
      logDiag('Gemini ' + label + (isLite ? ' LITE-ONLY -> ' : ' OK -> ') + model);
    } catch (e) {
      failList.push(label + ': ' + e.message);
      logDiag('Gemini ' + label + ' ERROR -> ' + e.message);
    }
  }
  if (okList.length) {
    const liteNote = liteOnlyList.length ? ' · ⚠️ خفيف فقط: ' + liteOnlyList.join(',') : '';
    toast('✓ يعمل (' + okList.length + '/' + keys.length + '): ' + okList[0] + liteNote + (failList.length ? ' · تعثّر: ' + failList.length : ''));
  } else {
    toast('فشل كل مفاتيح Gemini: ' + failList.join(' | '));
  }
}

async function testFallbackProvider(provider) {
  const keys = getProviderKeys(provider);
  const title = provider === 'openrouter' ? 'OpenRouter' : 'Groq';
  if (!keys.length) return toast('أضف مفتاح ' + title + ' API أولاً');
  toast('جارٍ فحص ' + title + '...');
  logDiag('Testing fallback provider: ' + title);
  try {
    const { model, isLite } = await callOpenAICompatProvider(provider, {
      contents: [{ parts: [{ text: 'قل: OK' }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 64 }
    }, { stream: false, allowLiteFallback: true });
    logDiag(title + (isLite ? ' LITE-ONLY -> ' : ' OK -> ') + model);
    toast((isLite ? '⚠️ ' : '✓ ') + title + (isLite ? ' نموذج خفيف: ' : ' يعمل بنجاح: ') + model);
  } catch (e) {
    logDiag(title + ' ERROR -> ' + e.message);
    toast('فشل فحص ' + title + ': ' + e.message);
  }
}

async function testCloudProxy() {
  const url = getCloudProxyUrl();
  if (!/^https?:\/\//i.test(url)) return toast('أدخل رابط بروكسي صحيح يبدأ بـ https://');
  toast('جارٍ فحص البروكسي السحابي...');
  logDiag('Testing Cloud AI Proxy: ' + url);
  try {
    const res = await callCloudProxyProvider({
      contents: [{ parts: [{ text: 'قل: OK' }] }],
      generationConfig: { temperature: 0 }
    }, { useSystemPrompt: false });
    logDiag('CloudProxy OK -> ' + res.model + ' (' + res.text.slice(0, 40) + ')');
    toast('✓ البروكسي السحابي يعمل بنجاح (' + res.model + ')');
  } catch (e) {
    logDiag('CloudProxy ERROR -> ' + e.message);
    toast('فشل فحص البروكسي السحابي: ' + e.message);
  }
}

async function testCustomAiProvider() {
  if (!hasCustomAiProvider()) return toast('أدخل رابط API (https://...) واسم النموذج للمزوّد المخصّص أولاً');
  const cfg = getCustomAiConfig();
  toast('جارٍ فحص المزوّد المخصّص...');
  logDiag('Testing Custom AI provider: ' + cfg.url + ' (' + cfg.model + ')');
  try {
    const res = await callCustomOpenAiProvider({
      contents: [{ parts: [{ text: 'قل: OK' }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 64 }
    }, { useSystemPrompt: false });
    logDiag('Custom AI OK -> ' + res.model);
    toast('✓ المزوّد المخصّص يعمل بنجاح (' + res.model + ')');
  } catch (e) {
    logDiag('Custom AI ERROR -> ' + e.message);
    toast('فشل فحص المزوّد المخصّص: ' + e.message);
  }
}
