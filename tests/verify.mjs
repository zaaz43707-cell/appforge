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

console.log(`ALL TESTS PASSED: ${idRefs.length} IDs, ${handlers.length} handlers, 2 </script>, 0 LF-only, 503/413 recovery, compact prompts, custom AI smart routing, Unified Diff.`);
