import fs from 'node:fs';
import path from 'node:path';

/**
 * Secure Headless Agent for AppForge (Phase 8B).
 * Channels:
 *   1. Telegram Bot (strict fail-closed TELEGRAM_ALLOWED_CHAT_ID check)
 *   2. Discord Webhook Fallback (DISCORD_WEBHOOK_URL)
 *   3. Direct GitHub repository_dispatch from AppForge UI
 *
 * Security guarantee:
 *   - NEVER pushes directly to main/master.
 *   - Always writes multi-file Gold Standard app under apps/<slug>/ on an isolated branch (agent/*)
 *     so the workflow opens a Pull Request for human review.
 *   - Zero external npm dependencies.
 */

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
  // Strict fail-closed: both MUST be non-empty and match exactly!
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

async function generateWithGemini(apiKey, prompt) {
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
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 32768 }
      })
    });
    if (!res.ok) { lastErr = `${model} HTTP ${res.status}`; continue; }
    const j = await res.json();
    const txt = j?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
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
        { role: 'system', content: 'Build Gold Standard Arabic RTL multi-file web apps (index.html, style.css, app.js, schema.sql) with Tailwind CSS, Lucide Icons, Cairo font, dark/light toggle, bottom mobile nav, input validation, error banner, and localStorage persistence. Zero TODOs, zero alert/prompt/confirm.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.25
    })
  });
  if (!res.ok) throw new Error(`${model} HTTP ${res.status}`);
  const j = await res.json();
  const txt = j?.choices?.[0]?.message?.content || '';
  if (!txt.trim()) throw new Error(`${model} empty output`);
  return { text: txt, model };
}

async function generateGoldApp(idea) {
  const prompt = [
    'ابنِ تطبيق ويب عربي بمستوى إنتاجي (Gold Standard 90%+ AppForge-Grade) متعدد الملفات:',
    `الفكرة: ${idea}`,
    'المتطلبات الإلزامية:',
    '- واجهة عصرية RTL (lang="ar" dir="rtl") بـ Tailwind CSS و Lucide Icons وخط Cairo.',
    '- تصميم Mobile-First مع شريط تنقل سفلي للهاتف أو جانبي للحاسوب + زر تبديل الوضع الليلي/النهاري محفوظ في localStorage.',
    '- معالجة أخطاء نظيفة (شريط تنبيه أخطاء) + التحقق من المدخلات + escapeHtml + حفظ محلي فوري مع جاهزية Supabase.',
    '- تضمين <link rel="manifest" href="manifest.json"> و <link rel="stylesheet" href="style.css"> و <script src="app.js" defer></script>.',
    '- ممنوع تماماً alert/prompt/confirm أو // TODO أو أي اختصار.',
    'أعد الملفات بهذه الصيغة الحرفية فقط:',
    '<<<FILE:index.html>>>\n<!DOCTYPE html>...\n<<<END:FILE:index.html>>>',
    '<<<FILE:style.css>>>\n/* تنسيقات */\n<<<END:FILE:style.css>>>',
    '<<<FILE:app.js>>>\n/* كود JS */\n<<<END:FILE:app.js>>>',
    '<<<FILE:schema.sql>>>\n-- مخطط SQL\n<<<END:FILE:schema.sql>>>'
  ].join('\n');

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const orKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const errs = [];
  if (geminiKey) { try { return await generateWithGemini(geminiKey, prompt); } catch (e) { errs.push(e.message); } }
  if (orKey) { try { return await generateWithOpenAiCompat('https://openrouter.ai/api/v1/chat/completions', orKey, 'openrouter/free', prompt); } catch (e) { errs.push(e.message); } }
  if (groqKey) { try { return await generateWithOpenAiCompat('https://api.groq.com/openai/v1/chat/completions', groqKey, 'openai/gpt-oss-120b', prompt); } catch (e) { errs.push(e.message); } }
  throw new Error(errs.length ? errs.join(' | ') : 'Missing AI API key secret.');
}

async function runSelfTest() {
  const assert = await import('node:assert/strict');
  // Strict Telegram whitelist tests
  assert.equal(isAuthorizedTelegramChat('12345', '12345'), true);
  assert.equal(isAuthorizedTelegramChat('99999', '12345'), false);
  assert.equal(isAuthorizedTelegramChat('', '12345'), false);
  assert.equal(isAuthorizedTelegramChat('12345', ''), false);
  assert.equal(isAuthorizedTelegramChat('', ''), false);
  // Slug & command parser
  assert.equal(sanitizeSlug('Smart Store!'), 'smart-store');
  assert.equal(extractCommandIdea('/build تطبيق متجر'), 'تطبيق متجر');
  assert.equal(extractCommandIdea('/start'), '');
  assert.equal(computePagesUrl('zaaz43707-cell/appforge', 'smart-store'), 'https://zaaz43707-cell.github.io/appforge/apps/smart-store/');
  // Multi-file parser
  const parsed = parseMultiFileOutput(
    '<<<FILE:index.html>>>\n<!DOCTYPE html><html><body>Hi</body></html>\n<<<END:FILE:index.html>>>\n'
    + '<<<FILE:style.css>>>\nbody{margin:0}\n<<<END:FILE:style.css>>>\n'
    + '<<<FILE:app.js>>>\nconsole.log(1)\n<<<END:FILE:app.js>>>\n'
    + '<<<FILE:schema.sql>>>\nCREATE TABLE t(id INT);\n<<<END:FILE:schema.sql>>>',
    'Smart Store'
  );
  assert.ok(parsed['index.html'] && parsed['style.css'] && parsed['app.js'] && parsed['schema.sql'] && parsed['manifest.json']);
  console.log('headless-agent self-test: PASS');
}

async function main() {
  if (process.argv.includes('--self-test')) {
    await runSelfTest();
    return;
  }

  const mode = (process.argv.find(a => a.startsWith('--mode=')) || '--mode=manual').split('=')[1];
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
      // STRICT SECURITY GUARD: ignore any unauthorized CHAT_ID immediately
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

  await notifyAllChannels(channels, `⚡ [AppForge Headless Agent]\nاستلمت طلب بناء جديد (${sourceChannel}):\n"${idea.slice(0, 140)}"\nجارٍ توليد المشروع (Gold Standard) داخل فرع معزول ${branch}...`);

  try {
    const gen = await generateGoldApp(idea);
    const files = parseMultiFileOutput(gen.text, idea);
    const targetDir = path.resolve('apps', slug);
    fs.mkdirSync(targetDir, { recursive: true });
    for (const [fname, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(targetDir, fname), content, 'utf8');
    }
    const pagesUrl = computePagesUrl(repo, slug);
    if (ghOut) {
      fs.appendFileSync(ghOut, `has_output=true\nslug=${slug}\nbranch=${branch}\nmodel=${gen.model}\npages_url=${pagesUrl}\n`);
    }
    console.log(`Generated ${Object.keys(files).length} files under apps/${slug}/ on branch target ${branch}`);
    await notifyAllChannels(channels, `✅ تم توليد ملفات التطبيق بنجاح (${Object.keys(files).length} ملفات)!\n📦 المسار: apps/${slug}/\n🌿 الفرع: ${branch} (سيُفتح Pull Request للمراجعة — لن يُمس main مباشرةً)\n🌐 رابط GitHub Pages بعد الدمج:\n${pagesUrl}`);
  } catch (err) {
    await notifyAllChannels(channels, `❌ تعذّر توليد التطبيق: ${err.message}`);
    throw err;
  }
}

main().catch(err => {
  console.error('Headless agent error:', err.message);
  process.exit(1);
});
