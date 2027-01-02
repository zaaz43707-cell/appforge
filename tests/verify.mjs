import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
const mainScriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(mainScriptMatch, 'Main <script> block missing in index.html');
const mainJs = mainScriptMatch[1];

// 1) Syntax & structural invariants
new Function(mainJs);
const closeTags = (html.match(/<\/script>/gi) || []).length;
assert.equal(closeTags, 2, `Expected exactly 2 real </script> tags, got ${closeTags}`);
const lfOnly = (html.match(/(?<!\r)\n/g) || []).length;
assert.equal(lfOnly, 0, `Expected CRLF line endings only in index.html, found ${lfOnly} LF-only`);

// 2) DOM IDs & inline handler integrity
const domIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
const idRefs = [...new Set([...mainJs.matchAll(/getElementById\(["']([A-Za-z0-9_-]+)["']\)/g)].map(m => m[1]))];
const missingIds = idRefs.filter(id => !domIds.has(id));
assert.deepEqual(missingIds, [], `Missing DOM IDs: ${missingIds.join(', ')}`);

const layout = fs.readFileSync('src/ui/layout.html', 'utf8');
const handlers = [...new Set([...layout.matchAll(/\bon(?:click|change|input|keyup|keydown)="([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g)].map(m => m[1]))]
  .filter(fn => fn !== 'if');
const missingHandlers = handlers.filter(fn =>
  !(new RegExp(`(?:function\\s+${fn}\\b|const\\s+${fn}\\s*=|let\\s+${fn}\\s*=|window\\.${fn}\\s*=)`)).test(mainJs)
);
assert.deepEqual(missingHandlers, [], `Missing inline handlers: ${missingHandlers.join(', ')}`);

// 3) Check that core engine modules no longer dump STRICT_SYSTEM_PROMPT blindly
const multiAgentSrc = fs.readFileSync('src/engine/multi-agent.js', 'utf8');
assert.ok(multiAgentSrc.includes('AGENT_UI_SYS') && multiAgentSrc.includes('AGENT_JS_SYS') && multiAgentSrc.includes('AGENT_QA_SYS'),
  'multi-agent.js must define compact per-agent system prompts');
assert.ok(!/callGemini\(gemKey,\s*designPrompt/.test(multiAgentSrc),
  'multi-agent.js must not use single-shot full HTML designPrompt');

const pipelineSrc = fs.readFileSync('src/engine/pipeline.js', 'utf8');
assert.ok(pipelineSrc.includes('PIPE_SYS_PLAN') && pipelineSrc.includes('PIPE_SYS_UI') && pipelineSrc.includes('PIPE_SYS_JS'),
  'pipeline.js must define compact per-stage system prompts');

const debugHealSrc = fs.readFileSync('src/engine/debug-heal.js', 'utf8');
assert.ok(debugHealSrc.includes('HEAL_JS_SYS') && debugHealSrc.includes('jsOnlyErrors'),
  'debug-heal.js must use surgical app.js-first repair');

// 4) Runtime VM tests for ai-router + self-edit + smart capacity routing
const aiRouterSrc = fs.readFileSync('src/api/ai-router.js', 'utf8');
const selfEditSrc = fs.readFileSync('src/engine/self-edit.js', 'utf8');

let fetchCalls = [];
let mockFetch = null;
const domState = {
  aiProxyEnabled: { checked: true },
  aiProxyUrl: { value: 'https://appforge-ai.zaaz43707.workers.dev' },
  aiFallbackOrder: { value: 'proxy_first' },
  aiStrictStrongMode: { checked: true },
  customAiUrl: { value: '' },
  customAiKey: { value: '' },
  customAiModel: { value: '' },
  geminiKey: { value: '' }
};

const sandbox = {
  console, setTimeout, clearTimeout, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Promise, Error, TextDecoder, AbortController,
  localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
  window: {},
  document: { getElementById: (id) => domState[id] || null },
  STRICT_SYSTEM_PROMPT: 'S'.repeat(2918),
  logDiag() {},
  toast() {},
  isLiteModel: (m) => /lite|nano|mini|8b/i.test(String(m || '')),
  fetch: async (url, opts) => {
    const body = opts && opts.body ? JSON.parse(opts.body) : null;
    fetchCalls.push({ url, body, headers: opts?.headers || {} });
    return await mockFetch(url, body, fetchCalls.length);
  }
};
vm.createContext(sandbox);
vm.runInContext(aiRouterSrc, sandbox);
vm.runInContext(selfEditSrc, sandbox);

// Test 4A: 503 wrapping groq:413 auto-compacts & recovers
fetchCalls = [];
mockFetch = async (url, body, attempt) => {
  if (attempt === 1) {
    return {
      ok: false,
      status: 503,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({
        error: 'All providers busy',
        details: ['groq:413:{"error":{"message":"Request too large for model `openai/gpt-oss-120b`"}}']
      })
    };
  }
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    text: async () => JSON.stringify({
      model: 'openai/gpt-oss-120b',
      choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }]
    })
  };
};
const selfEditRes = await sandbox.callSelfEditStrongAI('', 'A'.repeat(12000), { maxOutputTokens: 4096, queueGapMs: 0 });
assert.equal(selfEditRes.text, '{"ok":true}');
assert.equal(fetchCalls.length, 2);
assert.ok(fetchCalls[0].body.messages[0].content.length < 300, 'Self-Edit must send compact system prompt');
assert.ok(fetchCalls[1].body.messages[1].content.length < fetchCalls[0].body.messages[1].content.length, '413 retry must strictly shrink payload');

// Test 4B: Persistent 503 returns clean Arabic message (no raw JSON)
fetchCalls = [];
mockFetch = async () => ({
  ok: false,
  status: 503,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify({ error: 'All providers busy', details: ['groq:503:overloaded'] })
});
await assert.rejects(
  () => sandbox.generateWithFallback('', { contents: [{ parts: [{ text: 'hi' }] }], generationConfig: {} }, { queueGapMs: 0 }),
  (err) => err.message.includes('503') && !err.message.includes('{"')
);

// Test 4C: Exhausted 413 returns final actionable Arabic message
fetchCalls = [];
mockFetch = async () => ({
  ok: false,
  status: 503,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify({ error: 'All providers busy', details: ['groq:413:Request too large'] })
});
await assert.rejects(
  () => sandbox.generateWithFallback('', { contents: [{ parts: [{ text: 'Z'.repeat(12000) }] }], generationConfig: {} }, { queueGapMs: 0 }),
  (err) => err.message.includes('413') && err.message.includes('قلّل الوصف')
);

// Test 4D: Smart Capacity Routing prioritizes Custom OpenAI-Compatible provider for heavy:true builds
domState.customAiUrl.value = 'https://custom-llm.example/v1';
domState.customAiModel.value = 'qwen2.5-coder:32b';
domState.customAiKey.value = 'sk-test-custom';
fetchCalls = [];
mockFetch = async () => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => ({ model: 'qwen2.5-coder:32b', choices: [{ message: { content: 'CUSTOM_OK' }, finish_reason: 'stop' }] })
});
const customRes = await sandbox.generateWithFallback('', { contents: [{ parts: [{ text: 'build big app' }] }], generationConfig: { maxOutputTokens: 16384 } }, { heavy: true, queueGapMs: 0 });
assert.equal(customRes.provider, 'custom');
assert.equal(customRes.text, 'CUSTOM_OK');
assert.equal(fetchCalls[0].url, 'https://custom-llm.example/v1/chat/completions');
assert.equal(fetchCalls[0].headers.Authorization, 'Bearer sk-test-custom');

// Test 4E: Unified Diff patch parser & applicator
const patched = sandbox.applyUnifiedDiffPatch('line1\nline2\nline3\n', '@@ -1,3 +1,3 @@\n line1\n-line2\n+lineTWO\n line3');
assert.equal(patched, 'line1\nlineTWO\nline3\n');

// Test 5: Component-by-Component Engine (Blueprint -> Shell -> Core -> Per-Screen -> Bundle)
const compSrc = fs.readFileSync('src/engine/component-engine.js', 'utf8');
const multifileSrc = fs.readFileSync('src/engine/multifile.js', 'utf8');
sandbox.escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
sandbox.isLowCapacityProxyActive = () => true;
sandbox.compactLargePrompt = (t, n) => String(t || '').slice(0, n);
sandbox.ensureEcosystemPrefixInSql = (sql) => sql;
sandbox.extractPrimaryTableName = () => 'items';
vm.runInContext(multifileSrc, sandbox);
vm.runInContext(compSrc, sandbox);

const screenCalls = [];
sandbox.callAiWithAutoContinue = async (_key, prompt) => {
  if (prompt.includes('"screens"')) {
    return {
      text: JSON.stringify({
        title: 'وصلة مصغر',
        accent: '#06b6d4',
        sql: 'CREATE TABLE items (id INT);',
        screens: [
          { id: 'home', label: 'الرئيسية', icon: 'home', desc: 'ملخص' },
          { id: 'flows', label: 'المسارات', icon: 'git-branch', desc: 'إدارة المسارات' },
          { id: 'logs', label: 'السجل', icon: 'list', desc: 'سجل التنفيذ' }
        ]
      })
    };
  }
  const m = prompt.match(/screen-([a-z0-9_]+)\.js/);
  const sid = m ? m[1] : 'home';
  screenCalls.push(sid);
  if (sid === 'flows') {
    // Intentionally return invalid JS syntax to verify isolated fallback recovery without crashing the build!
    return { text: 'window.afRender_flows = function( { BROKEN' };
  }
  return {
    text: `window.afRender_${sid} = function(){ var el = document.getElementById("screen-${sid}"); if(el) el.innerHTML = "<div class='af-card'><h2>${sid}</h2></div>"; };`
  };
};

const compOut = await sandbox.runComponentByComponentBuild('', {
  pid: 'test1',
  name: 'وصلة مصغر',
  desc: 'تطبيق أتمتة عربي بسيط',
  useModernUi: true,
  useSupabase: false,
  useEcosystem: false
});
assert.ok(compOut.files['index.html'].includes('screen-home') && compOut.files['index.html'].includes('screen-flows') && compOut.files['index.html'].includes('screen-logs'));
assert.ok(compOut.files['core.js'] && compOut.files['style.css'] && compOut.files['app.js']);
// All JS modules must be syntax-valid even when one screen's AI output was broken!
for (const [fname, content] of Object.entries(compOut.files)) {
  if (fname.endsWith('.js')) new Function(content);
}
assert.ok(compOut.files['screen-flows.js'].includes('window.afRender_flows'), 'Broken screen must recover cleanly with working fallback renderer');
const compiledBundle = sandbox.compileProjectBundle({ files: compOut.files });
assert.ok(compiledBundle.includes('data-file="core.js"') && compiledBundle.includes('data-file="screen-home.js"') && compiledBundle.includes('data-file="screen-flows.js"') && compiledBundle.includes('data-file="app.js"'));
assert.ok(screenCalls.includes('home') && screenCalls.includes('flows') && screenCalls.includes('logs'));

// Test 6: Studio file-scoped Unified Diff editing (only modifies target screen, preserves all other files!)
const fakeProject = {
  id: 'p_patch_test',
  name: 'تطبيق متعدد',
  files: {
    'index.html': '<!DOCTYPE html><html><head><link rel="stylesheet" href="style.css"></head><body><section id="screen-home"></section><section id="screen-logs"></section><script src="core.js"><\\/script><script src="screen-home.js"><\\/script><script src="screen-logs.js"><\\/script><script src="app.js"><\\/script></body></html>'.replace(/<\\\//g, '</'),
    'style.css': 'body{margin:0}',
    'core.js': 'var X=1;',
    'screen-home.js': 'window.afRender_home = function(){\n  return "OLD_HOME";\n};\n',
    'screen-logs.js': 'window.afRender_logs = function(){ return "UNTOUCHED_LOGS"; };\n',
    'app.js': 'console.log("boot");\n'
  }
};
sandbox.activeCodeTab = 'index.html';
vm.runInContext(pipelineSrc, sandbox);
sandbox.callAiWithAutoContinue = async () => ({
  model: 'mock-patch',
  text: JSON.stringify({
    summary: 'تحديث نص شاشة الرئيسية',
    patch: '@@ -1,3 +1,3 @@\n window.afRender_home = function(){\n-  return "OLD_HOME";\n+  return "NEW_HOME";\n };'
  })
});
const patchRes = await sandbox.runSmartFilePatchEdit('', fakeProject, 'عدّل نص شاشة home');
assert.equal(patchRes.file, 'screen-home.js');
assert.ok(fakeProject.files['screen-home.js'].includes('NEW_HOME'));
assert.ok(fakeProject.files['screen-logs.js'].includes('UNTOUCHED_LOGS'), 'Other screens must remain untouched');

// Test 7: Smart Cloudflare Worker router template
const workerMod = await import('../worker/index.js');
assert.deepEqual(workerMod.chooseProviderOrder(1000, { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'm' }), ['groq', 'gemini']);
assert.deepEqual(workerMod.chooseProviderOrder(1000, { GROQ_API_KEY: 'g', ZAI_API_KEY: 'z', GEMINI_API_KEY: 'm' }), ['groq', 'zai', 'gemini']);
assert.deepEqual(workerMod.chooseProviderOrder(9000, { GROQ_API_KEY: 'g', ZAI_API_KEY: 'z', GEMINI_API_KEY: 'm', DEEPSEEK_API_KEY: 'd' }), ['gemini', 'zai', 'deepseek', 'groq']);
assert.equal(workerMod.isRateLimited('test-ip-limit', 2, 1000), false);
assert.equal(workerMod.isRateLimited('test-ip-limit', 2, 2000), false);
assert.equal(workerMod.isRateLimited('test-ip-limit', 2, 3000), true);
const cors = workerMod.buildCorsHeaders('https://zaaz43707-cell.github.io', 'https://zaaz43707-cell.github.io,https://localhost');
assert.equal(cors['Access-Control-Allow-Origin'], 'https://zaaz43707-cell.github.io');

// Test 7B: api.z.ai browser CORS Failed to fetch produces actionable Arabic error
domState.customAiUrl.value = 'https://api.z.ai/api/paas/v4';
domState.customAiModel.value = 'glm-4.7-flash';
domState.customAiKey.value = 'test-id.test-secret';
mockFetch = async () => { throw new TypeError('Failed to fetch'); };
await assert.rejects(
  () => sandbox.callCustomOpenAiProvider({ contents: [{ parts: [{ text: 'قل: OK' }] }], generationConfig: {} }, { useSystemPrompt: false }),
  (err) => err.message.includes('CORS') && err.message.includes('ZAI_API_KEY')
);
domState.customAiUrl.value = '';
domState.customAiModel.value = '';
domState.customAiKey.value = '';

// Test 8: Regression tests from real phone screenshot (PR #32)
// 8A) extractJsonObject handles trailing commentary + extra braces (was throwing Unexpected non-whitespace character after JSON)
const messyJson = 'إليك التعديل:\n{"summary":"إضافة فلترة","patch":"@@ -1,1 +1,1 @@\\n-a\\n+b"}\nمثال للاستخدام: { ok: true }';
const parsedMessy = sandbox.extractJsonObject(messyJson);
assert.equal(parsedMessy.summary, 'إضافة فلترة');
assert.ok(parsedMessy.patch.includes('+b'));

// Test 8B) core.js seeds valid ISO createdAt timestamps (eliminates Invalid Date) and provides afFormatDate + afGetList
assert.ok(/"\d{4}-\d{2}-\d{2}T/.test(compOut.files['core.js']), 'core.js must seed ISO createdAt timestamps');
assert.ok(compOut.files['core.js'].includes('function afFormatDate(') && compOut.files['core.js'].includes('function afGetList('));
assert.ok(!compOut.files['core.js'].includes('createdAt:new Date().toLocaleDateString'));

// Test 9: Custom Domain Data Model & Cross-Screen Shared Contract (PR #33)
const autoBp = sandbox.buildFallbackBlueprint('وصلة', 'تطبيق أتمتة عربي لربط التطبيقات ومسارات العمل', 'auto99');
assert.ok(autoBp.stateKeys.flows && autoBp.stateKeys.connectors && autoBp.stateKeys.logs && autoBp.stateKeys.activeFlowId, 'Automation blueprint must use domain stateKeys instead of generic items');
assert.equal(autoBp.screens.length, 5);
const autoCore = sandbox.buildComponentCoreJs(autoBp, 'flows', false);
assert.ok(autoCore.includes('AF_PRIMARY_LIST = "flows"') && autoCore.includes('AF_SEED_STATE'));
new Function(autoCore);

const capturedScreenPrompts = [];
sandbox.callAiWithAutoContinue = async (_key, prompt) => {
  if (prompt.includes('"stateKeys"')) {
    return {
      text: JSON.stringify({
        title: 'وصلة',
        accent: '#06b6d4',
        sql: '-- auto',
        stateKeys: { flows: [{ id: 'f1', title: 'طلب ← تلغرام' }], logs: [] },
        sharedActions: ['afRunFlow(id)'],
        screens: [
          { id: 'builder', label: 'المسارات', icon: 'git-branch', desc: 'بناء', reads: ['flows'], writes: ['flows', 'logs'] },
          { id: 'logs', label: 'السجل', icon: 'list', desc: 'عرض السجل', reads: ['logs'], writes: ['logs'] }
        ]
      })
    };
  }
  capturedScreenPrompts.push(prompt);
  if (prompt.includes('screen-builder.js')) {
    return { text: 'window.afRunFlow = function(){ return true; }; window.afRender_builder = function(){ var el=document.getElementById("screen-builder"); if(el) el.innerHTML="ok"; };' };
  }
  return { text: 'window.afRender_logs = function(){ var el=document.getElementById("screen-logs"); if(el) el.innerHTML="ok"; };' };
};
const domainOut = await sandbox.runComponentByComponentBuild('', { pid: 'd1', name: 'وصلة', desc: 'أتمتة عربية', useModernUi: true });
assert.ok(domainOut.files['core.js'].includes('"flows"') && domainOut.files['core.js'].includes('"logs"'));
assert.ok(capturedScreenPrompts[1].includes('afState.flows[]') && capturedScreenPrompts[1].includes('afRunFlow'), 'Second screen must receive shared state contract AND exported functions from earlier screens!');

// Test 10: Engineered Golden Templates & Clean Git/APK-Ready Export
const goldenSrc = fs.readFileSync('src/templates/golden-templates.js', 'utf8');
const ghDeploySrc = fs.readFileSync('src/api/github-deploy.js', 'utf8');
sandbox.injectRuntime = (h) => h;
vm.runInContext(goldenSrc, sandbox);
vm.runInContext(ghDeploySrc, sandbox);

for (const kind of ['store', 'admin', 'automation', 'personal']) {
  const gFiles = sandbox.buildGoldenTemplateFiles(kind, 'test_' + kind);
  assert.ok(gFiles && gFiles['index.html'] && gFiles['style.css'] && gFiles['core.js'] && gFiles['app.js'], `Golden template ${kind} missing core files`);
  assert.ok(!/https?:\/\/(?:cdn|unpkg|fonts\.googleapis)/i.test(JSON.stringify(gFiles)), `Golden template ${kind} must be 100% offline with zero CDN`);
  assert.ok(!/\b(?:alert|confirm|prompt)\s*\(/.test(Object.entries(gFiles).filter(([k]) => k.endsWith('.js')).map(([, v]) => v).join('\n')), `Golden template ${kind} must not use native alert/confirm/prompt`);
  const screenIds = [...gFiles['index.html'].matchAll(/id="screen-([a-z0-9_]+)"/g)].map(m => m[1]);
  assert.ok(screenIds.length >= 3, `Golden template ${kind} must have >=3 screens`);
  for (const [fname, content] of Object.entries(gFiles)) {
    if (fname.endsWith('.js')) new Function(content);
  }
  for (const sid of screenIds) {
    assert.ok(gFiles['screen-' + sid + '.js'] && gFiles['screen-' + sid + '.js'].includes('window.afRender_' + sid), `Golden template ${kind} missing renderer for screen ${sid}`);
  }
  const gBundle = sandbox.compileProjectBundle({ files: gFiles });
  assert.ok(gBundle.includes('data-file="core.js"') && gBundle.includes('data-file="app.js"'));
}

const sampleStoreFiles = sandbox.buildGoldenTemplateFiles('store', 'exp1');
const gitExport = sandbox.collectExportFiles(
  { id: 'exp1', name: 'my-store', version: 2, preset: 'web', engine: 'web', sql: '-- sql', files: sampleStoreFiles },
  { includeReadme: true, includeManifest: true, includeSql: true, includeOta: false, includeGitReady: true }
);
const pkgJson = JSON.parse(gitExport['package.json']);
assert.ok(pkgJson.scripts && pkgJson.scripts.check && pkgJson.scripts.check.includes('readdirSync'));
const capJson = JSON.parse(gitExport['capacitor.config.json']);
assert.equal(capJson.server.androidScheme, 'https');
assert.equal(capJson.server.hostname, 'localhost');
assert.ok(gitExport['.gitignore'].includes('node_modules/'));
assert.ok(gitExport['.github/workflows/build-apk.yml'].includes('assembleDebug'));
assert.ok(gitExport['README.md'].includes('GitHub Actions') && gitExport['README.md'].includes('npm run check'));

const pagesExport = sandbox.collectExportFiles(
  { id: 'exp1', name: 'my-store', version: 2, preset: 'web', engine: 'web', files: sampleStoreFiles },
  { includeReadme: true, includeManifest: true, includeSql: false, includeOta: false, includeGitReady: false }
);
assert.equal(pagesExport['package.json'], undefined, 'Pages deploy must remain web-only without CI files');

// Test 11: Unique APK identity for generated apps (never overwrites AppForge itself)
const genMeta = sandbox.buildGeneratedAppMeta({ id: 'p_1798732897138', name: 'متجري الذكي', domain: 'store' });
assert.equal(genMeta.appName, 'متجري الذكي');
assert.notEqual(genMeta.appId, 'com.appforge.generated');
assert.match(genMeta.appId, /^com\.appforge\.app\.[a-z][a-z0-9]*$/);

// Test 12: Unified Diff mismatch auto-recovers via single-file rewrite + OTA FAB clears bottom nav
const badDiffProj = {
  id: 'p_fb_test',
  name: 'متجر',
  files: {
    'index.html': '<!DOCTYPE html><html><body><section id="screen-home"></section></body></html>',
    'screen-home.js': 'window.afRender_home = function(){\n  return "V1";\n};\n',
    'style.css': 'body{}',
    'app.js': ''
  }
};
let rwStep = 0;
sandbox.callAiWithAutoContinue = async () => {
  rwStep++;
  if (rwStep === 1) {
    return { model: 'mock-diff', text: JSON.stringify({ summary: 'تحديث', patch: '@@ -1,3 +1,3 @@\nWRONG_CONTEXT\n-missing\n+new\n end' }) };
  }
  return { model: 'mock-rewrite', text: '```js\nwindow.afRender_home = function(){\n  return "V2_RECOVERED";\n};\n```' };
};
const fbRes = await sandbox.runSmartFilePatchEdit('', badDiffProj, 'عدّل شاشة home');
assert.equal(rwStep, 2, 'Should retry once with single-file rewrite after Diff mismatch');
assert.ok(badDiffProj.files['screen-home.js'].includes('V2_RECOVERED'));
assert.ok(fbRes.file === 'screen-home.js');

const settingsSrc = fs.readFileSync('src/api/settings-supabase.js', 'utf8');
assert.ok(settingsSrc.includes('.af-bottom-nav') && settingsSrc.includes('navEl.offsetHeight'), '#afOtaFab must auto-offset above fixed bottom nav bars');

// Test 12B: Smart target file picker routes header/screen/style requests accurately
const storeForPick = { files: sandbox.buildGoldenTemplateFiles('store', 'pick1') };
sandbox.activeCodeTab = 'index.html';
assert.equal(sandbox.pickBestEditableProjectFile(storeForPick, 'احذف علامة الحفظ في الشريط العلوي'), 'index.html');
assert.equal(sandbox.pickBestEditableProjectFile(storeForPick, 'عدّل شاشة السلة وأضف ملاحظة'), 'screen-cart.js');
assert.equal(sandbox.pickBestEditableProjectFile(storeForPick, 'غيّر اللون الرئيسي إلى أزرق'), 'style.css');

// Test 13: Clean Focused UI layout invariants
assert.ok(layout.indexOf("useGoldenTemplate('store')") < layout.indexOf('generateComponentProject()'), 'Golden Templates must sit above AI Builder');
assert.ok(!layout.includes("useTemplate('store')"), 'Duplicate legacy store template card should be removed');
assert.ok(layout.includes('admin / 1234'), 'optAuth label must honestly indicate demo lock');
assert.ok(layout.includes('id="aiFallbackOrder" dir="ltr"'), 'Fallback Order select must be LTR to avoid arrow scrambling');
assert.ok(layout.indexOf('id="settingsIntegrationsGroup" open') < layout.indexOf('id="settingsBackupKeysGroup"'), 'GitHub & Supabase group must sit open above collapsed backup keys');
const initSrc = fs.readFileSync('src/engine/init.js', 'utf8');
assert.ok(initSrc.includes('🏆 قالب هندسي') && initSrc.includes('📋 نسخ') && initSrc.includes('📤 JSON'), 'Projects cards must display golden badge and labeled buttons');

// Test 14: Real-device bug fixes (Header routing, Fuzzy Unified Diff + retry, Supabase sb_publishable_, Pyodide/SW)
// 13A) Golden store header save-icon edit routes to index.html, not screen-*.js
assert.equal(
  sandbox.pickBestEditableProjectFile({ files: sampleStoreFiles }, 'احذف علامة الحفظ في الشريط العلوي'),
  'index.html',
  'Header/save-icon edits must route to index.html'
);
assert.equal(
  sandbox.pickBestEditableProjectFile({
    files: {
      'index.html': '<section id="screen-orders" data-screen-title="الطلبات"></section><section id="screen-home" data-screen-title="الرئيسية"></section>',
      'screen-home.js': 'window.afRender_home=function(){};',
      'screen-orders.js': 'window.afRender_orders=function(){};'
    }
  }, 'عدّل زر في صفحة الطلبات'),
  'screen-orders.js',
  'Arabic data-screen-title match must route to matching screen file'
);

// 13B) Unified Diff handles indentation mismatch and echoed line numbers
const indentedSrc = '    <header>\n      <button>SAVE</button>\n      <button>THEME</button>\n    </header>\n';
const fuzzyPatched = sandbox.applyUnifiedDiffPatch(
  indentedSrc,
  '@@ -1,4 +1,3 @@\n <header>\n-  <button>SAVE</button>\n   <button>THEME</button>\n </header>'
);
assert.equal(fuzzyPatched, '    <header>\n      <button>THEME</button>\n    </header>\n', 'Fuzzy diff must remove line and preserve untouched indentation');

const numPatched = sandbox.applyUnifiedDiffPatch(
  'a\nb\nc\n',
  '@@ @@\n 1: a\n-2: b\n+2: B2\n 3: c'
);
assert.equal(numPatched, 'a\nB2\nc\n', 'Unified Diff must strip echoed line-number prefixes and accept bare @@ @@ headers');

// 13C) runSmartFilePatchEdit retries once on bad patch and applies search/replace deletion
const retryProject = {
  id: 'p_retry_header',
  name: 'متجري الذكي',
  files: {
    'index.html': '<header><button title="نسخة احتياطية">💾</button><button title="المظهر">🌓</button></header>',
    'screen-home.js': 'window.afRender_home=function(){};',
    'screen-cart.js': 'window.afRender_cart=function(){};',
    'app.js': 'console.log("ok");'
  }
};
let patchAttempts = 0;
sandbox.callAiWithAutoContinue = async () => {
  patchAttempts++;
  if (patchAttempts === 1) {
    return { model: 'mock', text: JSON.stringify({ summary: 'bad', patch: '@@ -1,2 +1,2 @@\n-MISSING\n+NOPE' }) };
  }
  return { model: 'mock', text: JSON.stringify({ summary: 'حذف زر الحفظ', search: '<button title="نسخة احتياطية">💾</button>', replace: '' }) };
};
const retryRes = await sandbox.runSmartFilePatchEdit('', retryProject, 'احذف علامة الحفظ في الشريط العلوي');
assert.equal(patchAttempts, 2, 'runSmartFilePatchEdit must retry once after failed diff');
assert.equal(retryRes.file, 'index.html');
assert.ok(!retryProject.files['index.html'].includes('💾'), 'Save button should be deleted');
assert.ok(retryProject.files['index.html'].includes('🌓'), 'Theme button must remain untouched');

// 13D) Supabase sb_publishable_* uses apikey only (no Authorization: Bearer) and checks /auth/v1/health
const sbSrc = fs.readFileSync('src/api/settings-supabase.js', 'utf8');
let sbCalls = [];
sandbox.fetchWithTimeout = async (url, opts) => {
  sbCalls.push({ url, headers: opts?.headers || {} });
  return { ok: true, status: 200, json: async () => ({ version: 'v2' }), text: async () => '[]' };
};
sandbox.performance = { now: () => 10 };
sandbox.discoveredDbTables = [];
sandbox.activeProject = { sql: 'CREATE TABLE IF NOT EXISTS public.demo_orders (id BIGSERIAL);' };
domState.sbUrl = { value: 'https://example.supabase.co' };
domState.sbKey = { value: 'sb_publishable_testkey_123' };
vm.runInContext(sbSrc, sandbox);
assert.equal(sandbox.buildSupabaseHeaders('sb_publishable_abc').Authorization, undefined, 'sb_publishable_ key must NOT be sent as Bearer token');
assert.equal(sandbox.buildSupabaseHeaders('sb_publishable_abc').apikey, 'sb_publishable_abc');
assert.equal(sandbox.buildSupabaseHeaders('eyJhbGciOi.legacy.jwt').Authorization, 'Bearer eyJhbGciOi.legacy.jwt', 'Legacy JWT key must keep Bearer header');
await sandbox.testSupabaseConnection();
assert.equal(sbCalls[0].url, 'https://example.supabase.co/auth/v1/health', 'Publishable key health check must hit /auth/v1/health instead of /rest/v1/');
assert.equal(sbCalls[0].headers.Authorization, undefined);
assert.equal(sbCalls[1].url, 'https://example.supabase.co/rest/v1/demo_orders?select=*&limit=0');
assert.equal(sbCalls[1].headers.Authorization, undefined);

// 13E) Service Worker bypasses /pyodide/ & bumps cache version; Pyodide captures boot stderr/stdout
const swSrc = fs.readFileSync('sw.js', 'utf8');
assert.ok(swSrc.includes("const AF_CACHE_VERSION = 'af-cache-v2';"), 'sw.js must bump cache version to clear stale CDN entries');
assert.ok(swSrc.includes('/\\/pyodide\\//i.test(urlObj.pathname)'), 'sw.js must bypass /pyodide/ runtime files');
const pySrc = fs.readFileSync('src/engine/pyodide-runner.js', 'utf8');
assert.ok(pySrc.includes('stderr:') && pySrc.includes('pyodideBootCrashed'), 'pyodide-runner.js must capture boot stderr and guard against poisoned Emscripten state');

console.log(`ALL TESTS PASSED: ${idRefs.length} IDs, ${handlers.length} handlers, 2 </script>, 0 LF-only, 503/413 recovery, compact prompts, custom AI smart routing, Unified Diff + Auto-Fallback, Component Engine (${Object.keys(compOut.files).length} files), Studio Patch Edit, Smart Worker, Balanced JSON, ISO Dates, Domain Contract, 4 Golden Templates, Clean Git/APK Export, Unique APK Identity, OTA FAB Clearance, Clean Focused UI & Regression Fixes.`);
