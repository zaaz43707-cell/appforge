import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/**
 * Secure Headless Background Builder for AppForge (PR #30 — Component Engine Edition).
 * Channels:
 *   1. Telegram Bot (strict fail-closed TELEGRAM_ALLOWED_CHAT_ID check)
 *   2. Discord Webhook Fallback (DISCORD_WEBHOOK_URL)
 *   3. Direct GitHub repository_dispatch / workflow_dispatch from AppForge UI
 *
 * Security & Reliability guarantees:
 *   - NEVER pushes directly to main/master (isolated agent/* branch + PR only).
 *   - Builds large Arabic apps using the Component-by-Component Engine
 *     (index.html + style.css + deterministic core.js + per-screen screen-*.js + app.js + manifest.json).
 *   - Syntax-validates every JS module and manifest.json before opening the PR.
 *   - Zero external npm dependencies.
 */

const DEFAULT_CLOUD_PROXY_URL = 'https://appforge-ai.zaaz43707.workers.dev';
const COMP_SYS_BLUEPRINT = 'You are an app architect for Arabic RTL mobile-first apps. Return strict valid JSON only with no markdown or commentary.';
const COMP_SYS_SCREEN = 'You are a senior JS UI engineer. Write ONE self-contained screen module defining window.afRender_<id>() that renders rich interactive Arabic RTL UI inside #screen-<id> using the provided helpers (afState, afSave, escapeHtml, afToast, afModal, switchAfScreen). Return ONLY raw JavaScript with zero markdown, zero HTML script tags, no TODOs, no alert/prompt/confirm, and safe ?.classList.';

export function sanitizeSlug(text, fallback = 'app') {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  if (slug) return slug;
  return fallback + '-' + Date.now().toString(36).slice(-5);
}

export function isAuthorizedTelegramChat(incomingChatId, allowedChatId) {
  const inc = String(incomingChatId || '').trim();
  const allow = String(allowedChatId || '').trim();
  if (!inc || !allow) return false;
  return inc === allow;
}

export function extractCommandIdea(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  const m = raw.match(/^\/(?:build|app|create|بناء)(?:@[a-zA-Z0-9_]+)?\s+([\s\S]+)$/i);
  return m ? m[1].trim() : '';
}

export function computePagesUrl(repoFullName, slug) {
  const [owner, repo] = String(repoFullName || '').split('/');
  if (!owner || !repo) return '';
  const base = repo.toLowerCase() === (owner + '.github.io').toLowerCase()
    ? `https://${owner}.github.io`
    : `https://${owner}.github.io/${repo}`;
  return `${base}/apps/${slug}/`;
}

export function buildGoldManifest(name) {
  const nm = String(name || 'AppForge App').trim();
  return JSON.stringify({
    name: nm,
    short_name: nm.slice(0, 20),
    start_url: './index.html',
    display: 'standalone',
    dir: 'rtl',
    lang: 'ar',
    background_color: '#070b14',
    theme_color: '#070b14',
    icons: []
  }, null, 2);
}

export function parseTaggedBlock(text, tag) {
  const re = new RegExp(`<<<${tag}>>>([\\s\\S]*?)<<<END:${tag}>>>`, 'i');
  const m = String(text || '').match(re);
  return m ? m[1].trim() : '';
}

export function parseMultiFileOutput(rawText, idea) {
  const html = parseTaggedBlock(rawText, 'FILE:index.html');
  const css = parseTaggedBlock(rawText, 'FILE:style.css');
  const js = parseTaggedBlock(rawText, 'FILE:app.js');
  const sql = parseTaggedBlock(rawText, 'FILE:schema.sql');
  if (html && /<html/i.test(html)) {
    return {
      'index.html': html,
      'style.css': css || '/* AppForge Gold Standard Styles */\n*{box-sizing:border-box;}body{margin:0;font-family:"Cairo",system-ui,sans-serif;}',
      'app.js': js || 'document.addEventListener("DOMContentLoaded",function(){if(window.lucide)window.lucide.createIcons();});',
      'schema.sql': sql || '-- Local-first schema placeholder\n',
      'manifest.json': buildGoldManifest(idea.slice(0, 40))
    };
  }
  const clean = String(rawText || '').replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!/<html/i.test(clean)) {
    throw new Error('AI output missing valid <html> document.');
  }
  return {
    'index.html': clean,
    'style.css': '/* Extracted or inline styles */\n*{box-sizing:border-box;}body{margin:0;font-family:"Cairo",system-ui,sans-serif;}',
    'app.js': 'document.addEventListener("DOMContentLoaded",function(){if(window.lucide)window.lucide.createIcons();});',
    'schema.sql': '-- Local-first schema placeholder\n',
    'manifest.json': buildGoldManifest(idea.slice(0, 40))
  };
}

// === تحميل دوال Component Engine من src/engine/component-engine.js كمصدر واحد للحقيقة ===
export function loadComponentEngineHelpers() {
  const enginePath = path.resolve('src/engine/component-engine.js');
  const code = fs.readFileSync(enginePath, 'utf8');
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sandbox = {
    console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Promise, Error,
    escapeHtml,
    isLowCapacityProxyActive: () => true,
    compactLargePrompt: (t, n) => String(t || '').slice(0, n),
    ensureEcosystemPrefixInSql: (sql) => sql,
    extractPrimaryTableName: () => 'items',
    logDiag: (msg) => console.log(msg),
    callAiWithAutoContinue: null
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox;
}

export function verifyGeneratedAppFiles(files) {
  const errors = [];
  if (!files || typeof files !== 'object') {
    return ['Files map is missing'];
  }
  if (!files['index.html'] || !/<html/i.test(files['index.html'])) {
    errors.push('Missing valid index.html');
  }
  if (files['manifest.json']) {
    try { JSON.parse(files['manifest.json']); } catch (e) { errors.push('Invalid manifest.json: ' + e.message); }
  }
  for (const [fname, content] of Object.entries(files)) {
    if (fname.endsWith('.js')) {
      try {
        new Function(String(content || ''));
      } catch (e) {
        errors.push(`Syntax error in ${fname}: ${e.message}`);
      }
      if (/<\/script\s*>/i.test(String(content || ''))) {
        errors.push(`Unescaped closing script tag in ${fname}`);
      }
    }
  }
  return errors;
}

async function sendTelegram(token, chatId, text) {
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: String(text || '').slice(0, 3900) })
    });
    return res.ok;
  } catch (e) {
    console.warn('Telegram send failed:', e.message);
    return false;
  }
}

async function sendDiscord(webhookUrl, content) {
  const url = String(webhookUrl || '').trim();
  if (!url || !/^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\//i.test(url)) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: String(content || '').slice(0, 1950) })
    });
    return res.ok;
  } catch (e) {
    console.warn('Discord webhook failed:', e.message);
    return false;
  }
}

async function notifyAllChannels({ botToken, chatId, discordWebhook }, msg) {
  const results = { telegram: false, discord: false };
  if (botToken && chatId) results.telegram = await sendTelegram(botToken, chatId, msg);
  if (discordWebhook) results.discord = await sendDiscord(discordWebhook, msg);
  return results;
}

async function callGeminiText(apiKey, systemPrompt, prompt, maxOutputTokens = 8192) {
  const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!listRes.ok) throw new Error(`Gemini discovery HTTP ${listRes.status}`);
  const data = await listRes.json();
  const deprecatedRe = /gemini-(?:1\.0|1\.5|2\.0)(?:-|$)|gemini-2\.5-(?:flash(?!-lite)|pro)(?:-|$)|tts|audio|image|imagen|veo|embedding|live/i;
  const models = (data.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => String(m.name || '').replace(/^models\//, ''))
    .filter(n => n && !deprecatedRe.test(n));
  if (!models.length) throw new Error('No active Gemini text models.');
  let lastErr = '';
  for (const model of models.slice(0, 4)) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens }
      })
    });
    if (!res.ok) { lastErr = `${model} HTTP ${res.status}`; continue; }
    const j = await res.json();
    const txt = j?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (txt.trim()) return { text: txt, model };
  }
  throw new Error(`Gemini failed: ${lastErr}`);
}

async function callOpenAiCompat(endpoint, apiKey, model, systemPrompt, prompt, temperature = 0.25) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const messages = systemPrompt
    ? [{ role: 'system', content: systemPrompt }, { role: 'user', content: prompt }]
    : [{ role: 'user', content: prompt }];
  const bodyObj = { messages, temperature };
  if (model) bodyObj.model = model;
  const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(bodyObj) });
  if (!res.ok) throw new Error(`${model || 'proxy'} HTTP ${res.status}`);
  const j = await res.json();
  const txt = j?.choices?.[0]?.message?.content || j?.text || j?.response || '';
  if (!String(txt).trim()) throw new Error(`${model || 'proxy'} empty output`);
  return { text: String(txt), model: j?.model || model || 'CloudProxy' };
}

async function callSmartBackendAi(prompt, opts = {}) {
  const sys = opts.systemPrompt || '';
  const maxOut = opts.maxOutputTokens || 8192;
  const temp = typeof opts.temperature === 'number' ? opts.temperature : 0.25;
  const customUrl = (process.env.CUSTOM_AI_URL || '').trim().replace(/\/+$/, '');
  const customModel = (process.env.CUSTOM_AI_MODEL || '').trim();
  const customKey = (process.env.CUSTOM_AI_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const orKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const proxyUrl = (process.env.CLOUD_PROXY_URL || DEFAULT_CLOUD_PROXY_URL).trim().replace(/\/+$/, '');

  const errs = [];
  if (customUrl && customModel) {
    const ep = /\/chat\/completions$/i.test(customUrl) ? customUrl : `${customUrl}/chat/completions`;
    try { return await callOpenAiCompat(ep, customKey, customModel, sys, prompt, temp); } catch (e) { errs.push(e.message); }
  }
  if (geminiKey) {
    try { return await callGeminiText(geminiKey, sys, prompt, maxOut); } catch (e) { errs.push(e.message); }
  }
  if (orKey) {
    try { return await callOpenAiCompat('https://openrouter.ai/api/v1/chat/completions', orKey, 'openrouter/free', sys, prompt, temp); } catch (e) { errs.push(e.message); }
  }
  if (groqKey) {
    try { return await callOpenAiCompat('https://api.groq.com/openai/v1/chat/completions', groqKey, 'openai/gpt-oss-120b', sys, prompt, temp); } catch (e) { errs.push(e.message); }
  }
  if (/^https?:\/\//i.test(proxyUrl)) {
    try { return await callOpenAiCompat(proxyUrl, '', '', sys, prompt, temp); } catch (e) { errs.push(e.message); }
  }
  throw new Error(errs.length ? errs.join(' | ') : 'No AI provider configured.');
}

async function generateComponentAppOnServer(idea, slug, customAiCaller = null) {
  const eng = loadComponentEngineHelpers();
  let lastModel = 'ComponentEngine';
  const caller = customAiCaller || (async (_key, prompt, opts = {}) => {
    const res = await callSmartBackendAi(prompt, opts);
    if (res.model) lastModel = res.model;
    if (typeof opts.onUsedModel === 'function') opts.onUsedModel(res.model, false);
    // Small pacing delay to prevent concurrent 429 on free providers
    await new Promise(r => setTimeout(r, 1200));
    return res;
  });
  eng.callAiWithAutoContinue = caller;
  const out = await eng.runComponentByComponentBuild('', {
    pid: slug.replace(/[^a-z0-9]/gi, '').slice(0, 12) || 'bg',
    name: idea.slice(0, 48),
    desc: idea,
    domain: 'عام',
    style: '',
    useSupabase: false,
    useAuth: false,
    useModernUi: true,
    useEcosystem: false,
    ecoPrefix: 'eco_'
  }, {
    onProgress: (pct, msg) => console.log(`[${pct}%] ${msg}`),
    onModelUsed: (m) => { if (m) lastModel = m; }
  });
  const files = Object.assign({}, out.files, {
    'manifest.json': buildGoldManifest(out.blueprint?.title || idea.slice(0, 40)),
    'README.md': `# ${out.blueprint?.title || idea.slice(0, 40)}\n\nتم توليد هذا التطبيق بالخلفية عبر **AppForge Headless Component Engine** (\`${lastModel}\`).\n\n## الملفات\n${Object.keys(out.files).map(f => `- \`${f}\``).join('\n')}\n`
  });
  return { files, model: lastModel };
}

async function generateClassicGoldApp(idea) {
  const prompt = [
    'ابنِ تطبيق ويب عربي بمستوى إنتاجي (Gold Standard) متعدد الملفات:',
    `الفكرة: ${idea}`,
    'أعد الملفات بهذه الصيغة الحرفية فقط:',
    '<<<FILE:index.html>>>\n<!DOCTYPE html>...\n<<<END:FILE:index.html>>>',
    '<<<FILE:style.css>>>\n/* تنسيقات */\n<<<END:FILE:style.css>>>',
    '<<<FILE:app.js>>>\n/* كود JS */\n<<<END:FILE:app.js>>>',
    '<<<FILE:schema.sql>>>\n-- مخطط SQL\n<<<END:FILE:schema.sql>>>'
  ].join('\n');
  const res = await callSmartBackendAi(prompt, {
    systemPrompt: COMP_SYS_SCREEN.replace('ONE self-contained screen module', 'multi-file Arabic RTL web apps'),
    maxOutputTokens: 32768
  });
  return { files: parseMultiFileOutput(res.text, idea), model: res.model };
}

async function runSelfTest() {
  const assert = await import('node:assert/strict');
  // 1) Strict Telegram whitelist tests
  assert.equal(isAuthorizedTelegramChat('12345', '12345'), true);
  assert.equal(isAuthorizedTelegramChat('99999', '12345'), false);
  assert.equal(isAuthorizedTelegramChat('', '12345'), false);
  assert.equal(isAuthorizedTelegramChat('12345', ''), false);
  assert.equal(isAuthorizedTelegramChat('', ''), false);
  // 2) Slug & command parser
  assert.equal(sanitizeSlug('Smart Store!'), 'smart-store');
  assert.equal(extractCommandIdea('/build تطبيق متجر'), 'تطبيق متجر');
  assert.equal(extractCommandIdea('/start'), '');
  assert.equal(computePagesUrl('zaaz43707-cell/appforge', 'smart-store'), 'https://zaaz43707-cell.github.io/appforge/apps/smart-store/');
  // 3) Component Engine on server (reusing src/engine/component-engine.js) with broken-screen recovery & real verification!
  const mockAi = async (_key, prompt) => {
    if (prompt.includes('"screens"')) {
      return {
        model: 'mock-server-ai',
        text: JSON.stringify({
          title: 'مهام السحابة',
          accent: '#06b6d4',
          sql: '-- local',
          screens: [
            { id: 'home', label: 'الرئيسية', icon: 'home', desc: 'ملخص المهام' },
            { id: 'tasks', label: 'المهام', icon: 'check-square', desc: 'إدارة المهام' }
          ]
        })
      };
    }
    if (prompt.includes('screen-tasks.js')) {
      return { model: 'mock-server-ai', text: 'window.afRender_tasks = function( { INVALID' };
    }
    return { model: 'mock-server-ai', text: 'window.afRender_home = function(){ var el=document.getElementById("screen-home"); if(el) el.innerHTML="<div class=\\"af-card\\"><h2>OK</h2></div>"; };' };
  };
  const built = await generateComponentAppOnServer('تطبيق إدارة مهام عربي', 'cloud-tasks', mockAi);
  const errs = verifyGeneratedAppFiles(built.files);
  assert.deepEqual(errs, [], 'Expected zero verification errors: ' + errs.join('; '));
  assert.ok(built.files['core.js'] && built.files['screen-home.js'] && built.files['screen-tasks.js'] && built.files['manifest.json'] && built.files['README.md']);
  // 4) Classic parser compatibility
  const parsed = parseMultiFileOutput(
    '<<<FILE:index.html>>>\n<!DOCTYPE html><html><body>Hi</body></html>\n<<<END:FILE:index.html>>>\n'
    + '<<<FILE:style.css>>>\nbody{margin:0}\n<<<END:FILE:style.css>>>\n'
    + '<<<FILE:app.js>>>\nconsole.log(1)\n<<<END:FILE:app.js>>>\n'
    + '<<<FILE:schema.sql>>>\nCREATE TABLE t(id INT);\n<<<END:FILE:schema.sql>>>',
    'Smart Store'
  );
  assert.deepEqual(verifyGeneratedAppFiles(parsed), []);
  console.log('headless-agent self-test: PASS (' + Object.keys(built.files).length + ' component files verified)');
}

async function main() {
  if (process.argv.includes('--self-test')) {
    await runSelfTest();
    return;
  }

  const mode = (process.argv.find(a => a.startsWith('--mode=')) || '--mode=manual').split('=')[1];
  const engineMode = (process.argv.find(a => a.startsWith('--engine=')) || `--engine=${process.env.AGENT_ENGINE || 'component'}`).split('=')[1];
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const allowedChatId = (process.env.TELEGRAM_ALLOWED_CHAT_ID || process.env.TELEGRAM_CHAT_ID || '').trim();
  const discordWebhook = (process.env.DISCORD_WEBHOOK_URL || '').trim();
  const repo = (process.env.GITHUB_REPOSITORY || '').trim();
  const ghOut = process.env.GITHUB_OUTPUT || '';

  let idea = '';
  let replyChatId = '';
  let sourceChannel = mode;

  if (mode === 'telegram-poll') {
    if (!botToken || !allowedChatId) {
      console.log('Telegram token or TELEGRAM_ALLOWED_CHAT_ID missing — strict fail-closed skip.');
      return;
    }
    const res = await fetch(`https://api.telegram.org/bot${botToken}/getUpdates?limit=20&timeout=5`);
    if (!res.ok) throw new Error(`Telegram getUpdates HTTP ${res.status}`);
    const data = await res.json();
    for (const upd of (data.result || []).reverse()) {
      const msg = upd.message || upd.edited_message;
      const incomingId = msg?.chat?.id ? String(msg.chat.id) : '';
      if (!isAuthorizedTelegramChat(incomingId, allowedChatId)) {
        if (incomingId) console.warn('Ignored unauthorized Telegram chat_id (no action taken).');
        continue;
      }
      const cmdIdea = extractCommandIdea(msg?.text || '');
      if (cmdIdea) {
        idea = cmdIdea;
        replyChatId = incomingId;
        break;
      }
    }
    if (!idea) {
      console.log('No authorized /build command found.');
      return;
    }
  } else {
    const incomingChat = (process.env.INCOMING_CHAT_ID || '').trim();
    if (incomingChat && !isAuthorizedTelegramChat(incomingChat, allowedChatId)) {
      console.warn('SECURITY: Incoming chat_id does not match TELEGRAM_ALLOWED_CHAT_ID — ignoring request.');
      return;
    }
    idea = (process.env.AGENT_IDEA || '').trim();
    replyChatId = allowedChatId || '';
    if (!idea) {
      console.log('No idea supplied — exiting cleanly.');
      return;
    }
  }

  const slug = sanitizeSlug(idea, 'gold-app');
  const branch = `agent/${slug}-${Date.now().toString(36).slice(-5)}`;
  const channels = { botToken, chatId: replyChatId, discordWebhook };

  await notifyAllChannels(channels, `⚡ [AppForge Background Studio]\nاستلمت طلب بناء جديد (${sourceChannel} / ${engineMode}):\n"${idea.slice(0, 140)}"\nجارٍ البناء والفحص الآلي داخل فرع معزول ${branch}...`);

  try {
    const gen = engineMode === 'classic'
      ? await generateClassicGoldApp(idea)
      : await generateComponentAppOnServer(idea, slug);
    const verifyErrors = verifyGeneratedAppFiles(gen.files);
    if (verifyErrors.length) {
      throw new Error('Verification failed: ' + verifyErrors.join(' | '));
    }

    const targetDir = path.resolve('apps', slug);
    fs.mkdirSync(targetDir, { recursive: true });
    for (const [fname, content] of Object.entries(gen.files)) {
      fs.writeFileSync(path.join(targetDir, fname), content, 'utf8');
    }
    const pagesUrl = computePagesUrl(repo, slug);
    if (ghOut) {
      fs.appendFileSync(ghOut, `has_output=true\nslug=${slug}\nbranch=${branch}\nmodel=${gen.model}\npages_url=${pagesUrl}\nengine=${engineMode}\nfile_count=${Object.keys(gen.files).length}\n`);
    }
    console.log(`Generated & VERIFIED ${Object.keys(gen.files).length} files under apps/${slug}/ (${engineMode}, ${gen.model})`);
    await notifyAllChannels(channels, `✅ تم بناء وفحص التطبيق بنجاح (${Object.keys(gen.files).length} ملفات عبر ${engineMode})!\n📦 المسار: apps/${slug}/\n🌿 الفرع: ${branch} (Pull Request للمراجعة)\n🌐 رابط GitHub Pages بعد الدمج:\n${pagesUrl}`);
  } catch (err) {
    await notifyAllChannels(channels, `❌ تعذّر بناء التطبيق بالخلفية: ${err.message}`);
    throw err;
  }
}

main().catch(err => {
  console.error('Headless agent error:', err.message);
  process.exit(1);
});
