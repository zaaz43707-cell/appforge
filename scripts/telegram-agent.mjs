import fs from 'node:fs';
import path from 'node:path';

/**
 * Headless Telegram Bot Agent for AppForge (Phase 8B).
 * Zero external dependencies — runs inside GitHub Actions using Node 22.
 *
 * Modes:
 *   --mode=dispatch  Handle GitHub repository_dispatch payload (TELEGRAM_IDEA / TELEGRAM_CHAT_ID)
 *   --mode=poll      Poll Telegram getUpdates for new "/build <idea>" commands (scheduled cron)
 *   --mode=manual    Handle workflow_dispatch manual test input
 *   --self-test      Run offline unit checks without network calls
 */

export function sanitizeSlug(text, fallback = 'tg-app') {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  if (slug) return slug;
  return fallback + '-' + Date.now().toString(36).slice(-5);
}

export function extractBuildIdea(messageText) {
  const raw = String(messageText || '').trim();
  if (!raw) return '';
  const m = raw.match(/^\/(?:build|app|create|بناء)(?:@[a-zA-Z0-9_]+)?\s+([\s\S]+)$/i);
  if (m) return m[1].trim();
  if (raw.startsWith('/start') || raw.startsWith('/help')) return '';
  return '';
}

export function extractHtmlDocument(rawOutput) {
  let txt = String(rawOutput || '').trim();
  txt = txt.replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!/<html/i.test(txt)) {
    throw new Error('Generated output does not contain a valid <html> document.');
  }
  return txt;
}

export function computePagesUrl(repoFullName, slug) {
  const [owner, repo] = String(repoFullName || '').split('/');
  if (!owner || !repo) return '';
  const base = repo.toLowerCase() === (owner + '.github.io').toLowerCase()
    ? `https://${owner}.github.io`
    : `https://${owner}.github.io/${repo}`;
  return `${base}/apps/${slug}/`;
}

async function sendTelegramMessage(token, chatId, text) {
  if (!token || !chatId) return;
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: String(text || '').slice(0, 3900),
      disable_web_page_preview: false
    })
  });
  if (!res.ok) {
    console.warn(`Telegram sendMessage returned HTTP ${res.status}`);
  }
}

async function generateWithGemini(apiKey, prompt) {
  const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!listRes.ok) throw new Error(`Gemini model discovery HTTP ${listRes.status}`);
  const listData = await listRes.json();
  const deprecatedRe = /gemini-(?:1\.0|1\.5|2\.0)(?:-|$)|gemini-2\.5-(?:flash(?!-lite)|pro)(?:-|$)|tts|audio|image|imagen|veo|embedding|live/i;
  const models = (listData.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => String(m.name || '').replace(/^models\//, ''))
    .filter(n => n && !deprecatedRe.test(n));
  if (!models.length) throw new Error('No active Gemini text models available.');

  let lastErr = '';
  for (const model of models.slice(0, 4)) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 32768 }
      })
    });
    if (!res.ok) {
      lastErr = `${model} HTTP ${res.status}`;
      continue;
    }
    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (txt.trim()) return { text: txt, model };
  }
  throw new Error(`Gemini failed: ${lastErr}`);
}

async function generateWithOpenAiCompat(endpoint, apiKey, model, prompt) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'Build complete, responsive Arabic RTL single-file HTML apps using Tailwind CSS & Lucide Icons. Zero TODOs, zero alert/prompt/confirm. Output HTML only.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.25
    })
  });
  if (!res.ok) throw new Error(`${model} HTTP ${res.status}`);
  const data = await res.json();
  const txt = data?.choices?.[0]?.message?.content || '';
  if (!txt.trim()) throw new Error(`${model} returned empty output`);
  return { text: txt, model };
}

async function generateAppHtml(idea) {
  const prompt = [
    'أنت مهندس ويب محترف. ابنِ تطبيق ويب عربي متكامل وكامل الميزات في ملف HTML واحد جاهز للنشر على GitHub Pages.',
    `فكرة التطبيق: ${idea}`,
    'قواعد إلزامية:',
    '- lang="ar" dir="rtl"، متجاوب تماماً مع الهاتف والكمبيوتر (viewport-fit=cover، safe-area-inset-*).',
    '- استخدم Tailwind CSS (https://cdn.tailwindcss.com) و Lucide Icons (https://unpkg.com/lucide@latest).',
    '- احفظ البيانات محلياً في localStorage مع try/catch وأضف بيانات تجريبية أولية.',
    '- ممنوع تماماً alert/prompt/confirm أو // TODO أو أي اختصار.',
    '- أعد كود HTML الكامل فقط (من <!DOCTYPE html> إلى </html>) بدون أي شرح.'
  ].join('\n');

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openrouterKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const errors = [];

  if (geminiKey) {
    try { return await generateWithGemini(geminiKey, prompt); } catch (e) { errors.push(e.message); }
  }
  if (openrouterKey) {
    try { return await generateWithOpenAiCompat('https://openrouter.ai/api/v1/chat/completions', openrouterKey, 'openrouter/free', prompt); } catch (e) { errors.push(e.message); }
  }
  if (groqKey) {
    try { return await generateWithOpenAiCompat('https://api.groq.com/openai/v1/chat/completions', groqKey, 'openai/gpt-oss-120b', prompt); } catch (e) { errors.push(e.message); }
  }
  throw new Error(errors.length ? errors.join(' | ') : 'Missing AI API key (set GEMINI_API_KEY, OPENROUTER_API_KEY, or GROQ_API_KEY secret).');
}

function readStateFile(statePath) {
  try {
    return JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch (_) {
    return { lastUpdateId: 0 };
  }
}

function writeStateFile(statePath, data) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function runSelfTest() {
  const assert = await import('node:assert/strict');
  assert.equal(sanitizeSlug('My Cool App!'), 'my-cool-app');
  assert.equal(extractBuildIdea('/build تطبيق مهام'), 'تطبيق مهام');
  assert.equal(extractBuildIdea('/app@MyBot store'), 'store');
  assert.equal(extractBuildIdea('/start'), '');
  assert.equal(extractHtmlDocument('```html\n<!DOCTYPE html><html><body>OK</body></html>\n```'), '<!DOCTYPE html><html><body>OK</body></html>');
  assert.equal(computePagesUrl('zaaz43707-cell/appforge', 'todo-app'), 'https://zaaz43707-cell.github.io/appforge/apps/todo-app/');
  console.log('telegram-agent self-test: PASS');
}

async function main() {
  if (process.argv.includes('--self-test')) {
    await runSelfTest();
    return;
  }

  const modeArg = process.argv.find(a => a.startsWith('--mode='));
  const mode = modeArg ? modeArg.split('=')[1] : 'manual';
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const allowedChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();
  const repo = (process.env.GITHUB_REPOSITORY || '').trim();
  const statePath = path.resolve('.telegram-agent/state.json');

  const jobs = [];

  if (mode === 'poll') {
    if (!botToken) {
      console.log('TELEGRAM_BOT_TOKEN not configured — skipping scheduled poll cleanly.');
      return;
    }
    const state = readStateFile(statePath);
    const offset = state.lastUpdateId ? state.lastUpdateId + 1 : 0;
    const res = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates?offset=${offset}&timeout=5`);
    if (!res.ok) throw new Error(`Telegram getUpdates HTTP ${res.status}`);
    const data = await res.json();
    let maxId = state.lastUpdateId || 0;
    for (const upd of (data.result || [])) {
      if (upd.update_id > maxId) maxId = upd.update_id;
      const msg = upd.message || upd.edited_message;
      const chatId = msg?.chat?.id ? String(msg.chat.id) : '';
      const text = msg?.text || '';
      if (!chatId || !text) continue;
      if (allowedChatId && chatId !== allowedChatId) {
        console.warn(`Ignored unauthorized chat_id: ${chatId}`);
        continue;
      }
      if (/^\/(start|help)\b/i.test(text.trim())) {
        await sendTelegramMessage(botToken, chatId, '👋 أهلاً بك في وكيل AppForge!\nأرسل:\n/build <فكرة التطبيق>\nوسأبنيه وأنشره على GitHub Pages ثم أرسل لك الرابط.');
        continue;
      }
      const idea = extractBuildIdea(text);
      if (idea) jobs.push({ idea, chatId });
    }
    writeStateFile(statePath, { lastUpdateId: maxId, updatedAt: new Date().toISOString() });
  } else {
    const idea = (process.env.TELEGRAM_IDEA || '').trim();
    const chatId = (process.env.TELEGRAM_CHAT_ID_OVERRIDE || allowedChatId).trim();
    if (allowedChatId && chatId && chatId !== allowedChatId) {
      throw new Error('Unauthorized chat_id rejected.');
    }
    if (!idea) {
      console.log('No build idea provided — exiting cleanly.');
      return;
    }
    jobs.push({ idea, chatId });
  }

  let builtCount = 0;
  for (const job of jobs.slice(0, 2)) {
    const slug = sanitizeSlug(job.idea, 'tg-app');
    const outFile = path.resolve('apps', slug, 'index.html');
    await sendTelegramMessage(botToken, job.chatId, `⚡ استلمت فكرتك: "${job.idea.slice(0, 120)}"\nجارٍ بناء التطبيق الآن...`);
    try {
      const gen = await generateAppHtml(job.idea);
      const html = extractHtmlDocument(gen.text);
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, html, 'utf8');
      builtCount++;
      const liveUrl = computePagesUrl(repo, slug);
      const reply = [
        '✅ تم بناء التطبيق ونشره على GitHub Pages!',
        `📦 المسار: apps/${slug}/index.html`,
        `🤖 النموذج: ${gen.model}`,
        liveUrl ? `🌐 الرابط المباشر (قد يستغرق ~30 ثانية للنشر):\n${liveUrl}` : ''
      ].filter(Boolean).join('\n');
      await sendTelegramMessage(botToken, job.chatId, reply);
      console.log(`Built apps/${slug}/index.html using ${gen.model}`);
    } catch (err) {
      await sendTelegramMessage(botToken, job.chatId, `❌ تعذّر بناء التطبيق: ${err.message}`);
      console.error(`Failed building "${job.idea}": ${err.message}`);
    }
  }

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `built_count=${builtCount}\n`);
  }
}

main().catch(err => {
  console.error('Telegram agent error:', err.message);
  process.exit(1);
});
