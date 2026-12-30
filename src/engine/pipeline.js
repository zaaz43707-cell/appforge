const studioHistory = [];
function saveStudioHistory() {
  if (!activeProject || !activeProject.code) return;
  const bundle = compileProjectBundle(activeProject);
  if (studioHistory[studioHistory.length - 1] !== bundle) {
    studioHistory.push(bundle);
    if (studioHistory.length > 5) studioHistory.shift();
  }
}
async function undoStudioChange() {
  if (!activeProject || !studioHistory.length) return toast('لا توجد نسخة سابقة للتراجع');
  syncProjectFromBundle(activeProject, studioHistory.pop());
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  if (typeof openInStudio === 'function') openInStudio(activeProject);
  toast('✓ تم التراجع للنسخة السابقة');
}
function setStudioStreamStatus(msg, show = true) {
  const el = document.getElementById('studioStreamStatus');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('show', !!show && !!msg);
}
async function refineActiveProject() {
  const reqEl = document.getElementById('refineInput');
  const req = reqEl ? reqEl.value.trim() : '';
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  if (!activeProject || !activeProject.code) return toast('افتح مشروعاً أولاً');
  if (!req) return toast('اكتب التعديل المطلوب');
  if (!hasAnyAiKey()) return toast('أضف مفتاح Gemini أو OpenRouter أو Groq أولاً');
  saveStudioHistory();
  setStudioStreamStatus('⚡ جارٍ تنفيذ التعديل الذكي...');
  toast('جاري تنفيذ التعديل الذكي...');
  let rafId = null;
  let lastLen = 0;
  let curModel = '';
  try {
    const bundle = compileProjectBundle(activeProject);
    await saveProjectSnapshot(activeProject, 'قبل تعديل: ' + req.slice(0, 30));
    const ctxSummary = buildProjectContextSummary(activeProject);
    const refinePrompt = ctxSummary + '\n\nقواعد صارمة: نفّذ التعديل كاملاً بدون اختصار أو حذف أي ميزة سابقة. التزم بـ padding-bottom: 88px للمحتوى الرئيسي. ممنوع alert/prompt/confirm. استخدم escapeHtml. أعد الكود الكامل فقط:\n' + req + '\n\nالكود الحالي:\n' + bundle;
    const updated = await callGemini(gemKey, refinePrompt, {
      onModel: (m, isStream) => {
        curModel = m;
        setStudioStreamStatus((isStream ? '⚡ بث حي عبر ' : '⏳ جارٍ التعديل عبر ') + m + '...');
      },
      onChunk: (fullTxt) => {
        lastLen = fullTxt.length;
        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = null;
            setStudioStreamStatus('⚡ بث حي (' + curModel + ') · ' + (lastLen / 1024).toFixed(1) + ' KB');
          });
        }
      }
    });
    syncProjectFromBundle(activeProject, updated);
    activeProject.source = 'gemini';
    activeProject.version = (activeProject.version || 1) + 1;
    activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
    await idbPut('projects', activeProject);
    if (reqEl) reqEl.value = '';
    if (typeof openInStudio === 'function') openInStudio(activeProject);
    setStudioStreamStatus('', false);
    toast('✓ تم التعديل الذكي بنجاح');
  } catch (e) {
    setStudioStreamStatus('❌ تعذّر التعديل: ' + e.message, true);
    toast('تعذّر التعديل: ' + e.message);
  } finally {
    if (rafId) cancelAnimationFrame(rafId);
  }
}

function setGenProgress(show, pct, text) {
  const wrap = document.getElementById('genProgressWrap');
  const bar = document.getElementById('genProgressBar');
  const txt = document.getElementById('genProgressText');
  const num = document.getElementById('genProgressPct');
  if (!wrap) return;
  wrap.style.display = show ? 'block' : 'none';
  if (bar && typeof pct === 'number') {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    bar.style.width = clamped + '%';
    if (num) num.textContent = clamped + '%';
  }
  if (txt && text) txt.textContent = text;
  if (!show) {
    const live = document.getElementById('genLiveCode');
    if (live) { live.textContent = ''; live.classList.remove('show'); }
    streamPreviewOpen = false;
    const tBtn = document.getElementById('btnToggleStreamPreview');
    if (tBtn) tBtn.textContent = '👁️ عرض البث الحي';
  }
}
function toggleStreamPreview() {
  streamPreviewOpen = !streamPreviewOpen;
  const live = document.getElementById('genLiveCode');
  const btn = document.getElementById('btnToggleStreamPreview');
  if (live) live.classList.toggle('show', streamPreviewOpen);
  if (btn) btn.textContent = streamPreviewOpen ? '🙈 إخفاء البث الحي' : '👁️ عرض البث الحي';
}
function cancelActiveGeneration() {
  if (activeGenController) {
    activeGenController.abort();
    activeGenController = null;
    toast('تم إيقاف التوليد ⏹️');
  }
}

function stripFence(txt) {
  return String(txt || '').replace(/^```[a-z0-9_-]*\s*/i, '').replace(/\s*```$/i, '').trim();
}

function parseTaggedBlock(raw, tag) {
  const s = String(raw || '');
  const startMarker = '<<<' + tag + '>>>';
  const startIdx = s.indexOf(startMarker);
  if (startIdx === -1) return '';
  const bodyStart = startIdx + startMarker.length;
  const endMarker = '<<<END:' + tag + '>>>';
  let endIdx = s.indexOf(endMarker, bodyStart);
  if (endIdx === -1) endIdx = s.indexOf('<<<END>>>', bodyStart);
  if (endIdx === -1) {
    const nextTag = s.indexOf('<<<', bodyStart);
    endIdx = nextTag !== -1 ? nextTag : s.length;
  }
  return stripFence(s.slice(bodyStart, endIdx));
}

function parseStage2DesignOutput(rawText) {
  const raw = String(rawText || '');
  let html = parseTaggedBlock(raw, 'FILE:index.html');
  let css = parseTaggedBlock(raw, 'FILE:style.css');
  if (!html) {
    const mHtml = raw.match(/```html\s*([\s\S]*?)```/i);
    if (mHtml) html = mHtml[1].trim();
  }
  if (!css) {
    const mCss = raw.match(/```css\s*([\s\S]*?)```/i);
    if (mCss) css = mCss[1].trim();
  }
  return { html: String(html || '').trim(), css: String(css || '').trim() };
}

function ensureLinkedAssets(html, hasCss, hasJs) {
  let out = String(html || '');
  if (hasCss && !/href=["'](?:\.\/)?style\.css["']/i.test(out)) {
    const linkTag = '<link rel="stylesheet" href="style.css">';
    if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, () => linkTag + '\n</head>');
    else out = linkTag + '\n' + out;
  }
  if (hasJs && !/src=["'](?:\.\/)?app\.js["']/i.test(out)) {
    const scriptTag = '<script src="app.js" defer><\/script>';
    if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, () => scriptTag + '\n</body>');
    else out = out + '\n' + scriptTag;
  }
  return out;
}

function extractDomContract(html) {
  const src = String(html || '');
  const ids = [];
  const idSeen = new Set();
  const idRe = /\bid\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = idRe.exec(src)) !== null) {
    if (!idSeen.has(m[1])) { idSeen.add(m[1]); ids.push(m[1]); }
  }
  const fns = [];
  const fnSeen = new Set();
  const builtIns = new Set(['if', 'event', 'this', 'window', 'document', 'console', 'return', 'true', 'false', 'null']);
  const hRe = /\bon(?:click|input|change|submit)\s*=\s*["']([^"']+)["']/gi;
  while ((m = hRe.exec(src)) !== null) {
    const fnRe = /(?:^|[;({!\s&|?,:])([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g;
    let fm;
    while ((fm = fnRe.exec(m[1])) !== null) {
      const fn = fm[1];
      if (!builtIns.has(fn) && !fnSeen.has(fn)) { fnSeen.add(fn); fns.push(fn); }
    }
  }
  return { ids: ids.slice(0, 120), handlers: fns.slice(0, 80) };
}

function validateJsModule(jsCode) {
  const issues = [];
  const code = String(jsCode || '').trim();
  if (!code || code.length < 80) {
    issues.push('ملف app.js فارغ أو مختصر جداً');
    return issues;
  }
  const cleaned = stripStringsAndComments(code);
  if (/\balert\s*\(/i.test(cleaned)) issues.push('استخدام alert() الممنوعة');
  if (/\bprompt\s*\(/i.test(cleaned)) issues.push('استخدام prompt() الممنوعة');
  if (/\bconfirm\s*\(/i.test(cleaned)) issues.push('استخدام confirm() الممنوعة');
  findLazinessIssues(code).forEach(msg => issues.push(msg));
  try {
    new Function(code);
  } catch (synErr) {
    issues.push('خطأ Syntax في app.js: ' + synErr.message);
  }
  return issues;
}

function hasBalancedBracesRough(code) {
  const cleaned = stripStringsAndComments(String(code || ''));
  let depth = 0;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') depth--;
  }
  return depth === 0 && cleaned.includes('{');
}

async function runMultiStepGeneration(gemKey, ctx, cb = {}) {
  const stageModels = [];
  let usedLite = false;
  let lastModel = '';
  const trackModel = (m, isLite) => {
    lastModel = m || lastModel;
    if (isLite || isLiteModel(m)) {
      usedLite = true;
      setLiteModelWarning(true, m);
    }
    if (cb.onUsedModel) cb.onUsedModel(m, isLite);
  };
  const baseOpts = {
    signal: ctx.signal,
    onModel: cb.onModel,
    onChunk: cb.onChunk,
    onContinue: cb.onContinue,
    onUsedModel: trackModel
  };

  let planText = String(ctx.approvedPlan || '').trim();
  let finalSql = String(ctx.approvedSql || ctx.defaultSql || '');
  
  setGenStageUI(1, []);
  if (cb.onStage) cb.onStage(1, 10, 'المرحلة 1/3: تخطيط هيكل المشروع...');
  
  const p1 = 'أنت مهندس معماري برمجي. أنتج خطة تنفيذية دقيقة ومختصرة لمشروع ويب عربي + مخطط SQL.\n'
    + 'المشروع: ' + ctx.name + '\n'
    + 'وصف المستخدم: ' + ctx.desc + '\n\n'
    + 'أعد النتيجة بهذه الصيغة الحرفية فقط:\n'
    + '<<<PLAN>>>\n- قائمة جميع الشاشات/التبويبات المطلوبة بدون اختصار\n- قائمة البطاقات والنماذج والنوافذ المنبثقة (Modals)\n- قائمة جميع الأزرار والدوال التفاعلية المطلوبة\n- نموذج البيانات ومفاتيح localStorage ببادئة app_' + ctx.pid + '_\n<<<END:PLAN>>>\n'
    + '<<<SQL>>>\n' + finalSql + '\n<<<END:SQL>>>';
    
  const r1 = await callAiWithAutoContinue(gemKey, p1, Object.assign({}, baseOpts, {
    temperature: 0.2,
    maxOutputTokens: 8192,
    maxContinuations: 1,
    isComplete: (t) => t.includes('<<<END:SQL>>>')
  }));
  planText = parseTaggedBlock(r1.text, 'PLAN') || stripFence(r1.text);

  setGenStageUI(2, [1]);
  if (cb.onStage) cb.onStage(2, 34, 'المرحلة 2/3: بناء التصميم الكامل (index.html + style.css)...');
  const p2 = 'أنت مصمم واجهات محترف. ابنِ التصميم الكامل للتطبيق بناءً على الخطة التالية:\n\n'
    + '=== خطة المشروع ===\n' + planText + '\n\n'
    + '=== قواعد إلزامية ===\n'
    + '- ممنوع منعاً باتاً أي اختصار أو تعليقات مثل // TODO.\n'
    + '- التصميم: استخدم Tailwind CSS و Lucide Icons. كل شاشة، زر، نموذج، وModal يجب أن يكون موجوداً فعلياً.\n'
    + '- التجاوب: عند استخدام شريط تنقل سفلي (fixed bottom)، يجب إضافة padding-bottom: 88px للمحتوى الرئيسي.\n'
    + '- التوافق: viewport-fit=cover، min-height:100dvh، font-size:16px للحقول.\n'
    + '- أعد الملفين بهذه الصيغة الحرفية فقط:\n'
    + '<<<FILE:index.html>>>\n<!DOCTYPE html>...\n<<<END:FILE:index.html>>>\n'
    + '<<<FILE:style.css>>>\n/* كل التنسيقات الكاملة */\n<<<END:FILE:style.css>>>';

  const r2 = await callAiWithAutoContinue(gemKey, p2, Object.assign({}, baseOpts, {
    temperature: 0.25,
    maxOutputTokens: 65536,
    maxContinuations: 2,
    isComplete: (t) => t.includes('<<<END:FILE:style.css>>>')
  }));
  let design = parseStage2DesignOutput(r2.text);
  design.html = ensureModernUiLibs(ensureLinkedAssets(design.html, true, true), true);

  setGenStageUI(3, [1, 2]);
  if (cb.onStage) cb.onStage(3, 66, 'المرحلة 3/3: كتابة المنطق الكامل (app.js)...');
  const contract = extractDomContract(design.html);
  let p3 = 'أنت مهندس JavaScript محترف. اكتب ملف app.js الكامل 100% لربط كل عنصر وزر وتبويب ونموذج وModal داخل index.html:\n\n'
    + '=== قواعد إلزامية ===\n'
    + '- ممنوع منعاً باتاً alert() أو prompt() أو confirm() — استخدم Modals وتنبيهات Toast.\n'
    + '- ممنوع تعليقات الكسل مثل // TODO أو // ... أو ترك أي دالة فارغة.\n'
    + '- استخدم escapeHtml() عند عرض أي نصوص من المستخدم داخل innerHTML.\n'
    + '- احفظ جميع البيانات في localStorage ببادئة app_' + ctx.pid + '_.\n'
    + '- اربط كل زر ودالة موجودة في: ' + contract.ids.join(', ') + '\n'
    + 'أعد كود JavaScript الصافي فقط لملف app.js بدون وسوم <script> وبدون أي شرح:\n'
    + '<<<FILE:app.js>>>\n/* كود app.js الكامل */\n<<<END:FILE:app.js>>>';

  let appJs = '';
  const r3 = await callAiWithAutoContinue(gemKey, p3, Object.assign({}, baseOpts, {
    temperature: 0.1,
    maxOutputTokens: 65536,
    maxContinuations: 2,
    isComplete: (t) => t.includes('<<<END:FILE:app.js>>>')
  }));
  appJs = parseTaggedBlock(r3.text, 'FILE:app.js') || stripFence(r3.text);

  setGenStageUI(0, [1, 2, 3]);
  return {
    files: { 'index.html': design.html, 'style.css': design.css, 'app.js': appJs },
    sql: finalSql,
    plan: planText,
    usedModel: lastModel,
    usedLite,
    stageModels
  };
}