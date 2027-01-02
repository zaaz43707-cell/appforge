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
const PIPELINE_STRICT_RULES = [
  '1. ممنوع الهياكل الفارغة أو الاختصارات (No Stubs): كل زر وتبويب ونموذج يجب أن يعمل فعلياً مع حفظ البيانات في localStorage (أو Supabase عند التفعيل).',
  '2. عند التعديل على كود موجود، يُمنع منعاً باتاً حذف أو تبسيط أي ميزة أو دالة أو معرّف DOM أو تنسيق سابق (مثل الوضع الداكن Dark Mode) إلا بطلب صريح من المستخدم.',
  '3. عند وجود شريط تنقل سفلي ثابت (bottom-nav / fixed bottom)، افرض padding-bottom: 88px (أو calc(88px + env(safe-area-inset-bottom))) على المحتوى الرئيسي حتى لا ينقطع أي عنصر خلف الشريط.',
  '4. افرض تناسق حقول الإدخال (input, select, textarea) مع الوضع الداكن عند تفعيله (خلفية داكنة، نص واضح التباين، حدود مناسبة، placeholder مقروء، font-size:16px).',
  '5. استخدم Optional Chaining أو تحقق null قبل أي استدعاء مثل document.getElementById(...)?.classList.',
  '6. ممنوع alert() أو prompt() أو confirm() أو // TODO أو أي نص تفكير/شرح/Markdown خارج الكود الصافي.'
].join('\n');

function pickBestEditableProjectFile(project, reqText) {
  const files = ensureProjectFiles(project) || {};
  const names = Object.keys(files).filter(n => /\.(?:js|css|html|json|sql)$/i.test(n));
  if (!names.length) return 'index.html';
  const low = String(reqText || '').toLowerCase();
  // 1) Direct filename mention
  for (const n of names) {
    if (low.includes(n.toLowerCase())) return n;
  }
  // 2) Header / top bar / bottom nav / brand / backup / theme icon keywords -> index.html
  const isShellOrHeaderReq = /(?:شريط\s*علوي|الشريط\s*العلوي|هيدر|الهيدر|رأس\s*الصفحة|أعلى\s*الصفحة|الترويسة|شريط\s*التنقل|الشريط\s*السفلي|القائمة\s*السفلية|عنوان\s*التطبيق|اسم\s*التطبيق|شعار|أيقونة\s*الحفظ|علامة\s*الحفظ|زر\s*الحفظ|نسخة\s*احتياطية|تبديل\s*المظهر|زر\s*المظهر|نافذة|مودال|💾|🌓|header|topbar|top\s*bar|navbar|bottom.?nav|footer|modal|brand|title|logo|backup|theme.?btn|afexportjson|aftoggletheme)/i.test(low);
  if (isShellOrHeaderReq && names.includes('index.html')) {
    return 'index.html';
  }
  // 3) CSS/color/theme keywords -> style.css (unless user specifically asked for the theme toggle button above)
  if (/(?:لون|ألوان|الوان|ثيم|داكن|نهاري|خط|تصميم|حجم|مسافة|padding|color|theme|dark|css|style|font)/i.test(low) && names.includes('style.css')) {
    return 'style.css';
  }
  // 4) Explicitly active editor file if it is a concrete module
  if (typeof activeCodeTab === 'string' && activeCodeTab !== 'bundle' && names.includes(activeCodeTab) && activeCodeTab !== 'index.html') {
    return activeCodeTab;
  }
  // 5) Component screen match (screen-*.js) by Arabic synonym map, English ID, or data-screen-title in index.html
  const screenFiles = names.filter(n => /^screen-[a-z0-9_]+\.js$/i.test(n));
  if (screenFiles.length) {
    const arScreenMap = [
      ['catalog', /منتج|كتالوج/], ['cart', /سلة/], ['orders', /طلب/], ['stats', /تقرير|تقارير|إحصاء|احصاء/],
      ['dash', /رئيسية|لوحة/], ['clients', /عميل|عملاء|زبون|زبائن/], ['inventory', /مخزون/], ['invoices', /فاتور|فواتير/],
      ['builder', /مسار نشط|بناء/], ['flows', /مسارات/], ['vault', /خزينة|ربط|توكن/], ['logs', /سجل/],
      ['tasks', /مهام|مهمة/], ['expenses', /مصروف|مصاريف/], ['summary', /ملخص|ميزانية/]
    ];
    for (const [id, re] of arScreenMap) {
      const target = 'screen-' + id + '.js';
      if (screenFiles.includes(target) && re.test(low)) return target;
    }
    const indexHtml = String(files['index.html'] || '');
    for (const sf of screenFiles) {
      const sid = sf.replace(/^screen-|\.js$/gi, '').toLowerCase();
      if (sid && low.includes(sid)) return sf;
      if (indexHtml && sid) {
        const reTitle = new RegExp('id=["\']screen-' + sid + '["\'][^>]*data-screen-title=["\']([^"\']+)["\']', 'i');
        const m = indexHtml.match(reTitle);
        if (m && m[1] && low.includes(m[1].trim().toLowerCase())) return sf;
      }
    }
  }
  // 6) Core / state / storage / toast keywords -> core.js
  if (/(?:تخزين|localstorage|بيانات\s*أولية|تصفير|استيراد|تصدير|toast|afstate|afsave|afexport)/i.test(low) && names.includes('core.js')) {
    return 'core.js';
  }
  // 7) Lightweight content match for iconic keywords present in a single file
  const iconMatches = reqText ? String(reqText).match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) : null;
  if (iconMatches && iconMatches.length) {
    const hitFiles = names.filter(n => iconMatches.some(ic => String(files[n] || '').includes(ic)));
    if (hitFiles.length === 1) return hitFiles[0];
  }
  if (screenFiles.length) return screenFiles[0];
  if (names.includes('app.js') && String(files['app.js'] || '').trim().length > 20) {
    return 'app.js';
  }
  return 'index.html';
}

function applySearchReplaceEdit(origContent, searchBlock, replaceBlock) {
  const src = String(origContent || '').replace(/\r\n/g, '\n');
  const needle = String(searchBlock || '').replace(/\r\n/g, '\n');
  const repl = String(replaceBlock ?? '').replace(/\r\n/g, '\n');
  if (!needle) throw new Error('نص البحث (search) فارغ.');
  const idx = src.indexOf(needle);
  if (idx !== -1 && src.indexOf(needle, idx + 1) === -1) {
    return src.slice(0, idx) + repl + src.slice(idx + needle.length);
  }
  // Fallback: line-trimmed unique match
  const srcLines = src.split('\n');
  const needleLines = needle.split('\n');
  const norm = (s) => s.trim().replace(/\s+/g, ' ');
  const hits = [];
  for (let i = 0; i <= srcLines.length - needleLines.length; i++) {
    let ok = true;
    for (let j = 0; j < needleLines.length; j++) {
      if (norm(srcLines[i + j]) !== norm(needleLines[j])) { ok = false; break; }
    }
    if (ok) {
      hits.push(i);
      if (hits.length > 1) break;
    }
  }
  if (hits.length === 1) {
    const next = srcLines.slice();
    next.splice(hits[0], needleLines.length, ...repl.split('\n'));
    return next.join('\n');
  }
  throw new Error('تعذّر العثور على مقطع search بشكل فريد داخل الملف.');
}

function buildPatchReferenceSlice(origContent, req, maxRef) {
  const normalized = String(origContent || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const numbered = lines.map((l, i) => (i + 1) + ': ' + l).join('\n');
  if (numbered.length <= maxRef) return numbered;
  // Keep top section and any keyword-matching lines in context window
  const tokens = String(req || '')
    .toLowerCase()
    .split(/[\s,.;:!?()\[\]{}"'«»]+/)
    .filter(t => t.length >= 3);
  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < lines.length; i++) {
    const ll = lines[i].toLowerCase();
    let score = 0;
    for (const tk of tokens) {
      if (ll.includes(tk)) score++;
    }
    if (score > bestScore) { bestScore = score; bestIdx = i; }
  }
  if (bestIdx === -1) {
    return numbered.slice(0, maxRef) + '\n... (trimmed for safe size) ...';
  }
  const headPart = lines.slice(0, 35).map((l, i) => (i + 1) + ': ' + l).join('\n');
  const winStart = Math.max(35, bestIdx - 25);
  const winEnd = Math.min(lines.length, bestIdx + 35);
  const winPart = lines.slice(winStart, winEnd).map((l, i) => (winStart + i + 1) + ': ' + l).join('\n');
  const combined = headPart + (winStart > 35 ? '\n... (skipped) ...\n' : '\n') + winPart;
  return combined.length > maxRef ? combined.slice(0, maxRef) + '\n... (trimmed for safe size) ...' : combined;
}

async function runSmartFilePatchEdit(gemKey, project, req, opts = {}) {
  const files = ensureProjectFiles(project);
  const targetFile = (opts.targetFile && files[opts.targetFile] !== undefined)
    ? opts.targetFile
    : pickBestEditableProjectFile(project, req);
  const origContent = String(files[targetFile] || '');
  const lowCap = typeof isLowCapacityProxyActive === 'function' && isLowCapacityProxyActive();
  const maxRef = lowCap ? 6500 : 18000;
  const refSlice = buildPatchReferenceSlice(origContent, req, maxRef);

  const PATCH_SYS = 'You are a surgical code editor. Return STRICT JSON ONLY with NO markdown: either {"summary":"short arabic summary","patch":"@@ -line,count +line,count @@\\n context\\n-old\\n+new\\n context"} OR {"summary":"short arabic summary","search":"exact existing lines","replace":"new lines"}. Never echo line numbers. Never remove unrelated features.';

  let lastErr = null;
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const retryHint = attempt === 1
      ? ''
      : ('\nتنبيه هام (المحاولة ' + attempt + '): فشلت المحاولة السابقة بسبب: ' + (lastErr ? lastErr.message : 'صيغة غير صالحة')
        + '. انسخ السياق حرفياً بدون أرقام الأسطر، أو أرجع {"summary":"...","search":"نص مطابق حرفياً من الملف","replace":"النص البديل"}'
        + (origContent.length <= 12000 ? '، أو أرجع {"summary":"...","content":"محتوى الملف الكامل بعد التعديل"}.' : '.') + '\n');
    const prompt = 'الملف المستهدف: ' + targetFile + '\n'
      + 'التعديل المطلوب: ' + req + retryHint + '\n'
      + 'قواعد: أرجع JSON فقط يحتوي patch (Unified Diff بـ 2-3 أسطر سياق بدون أرقام أسطر) أو search/replace. ممنوع حذف ميزات قائمة أو استخدام alert/prompt/confirm.\n\n'
      + 'محتوى ' + targetFile + ' (أرقام الأسطر للمرجع فقط ولا تُكتب داخل patch أو search):\n' + refSlice;

    const res = await callAiWithAutoContinue(gemKey, prompt, {
      heavy: true,
      temperature: 0.1,
      maxOutputTokens: 4096,
      maxContinuations: 0,
      systemPrompt: PATCH_SYS,
      onModel: opts.onModel,
      onUsedModel: opts.onUsedModel
    });

    if (typeof extractJsonObject !== 'function' || typeof applyUnifiedDiffPatch !== 'function') {
      throw new Error('محرك Unified Diff غير متاح');
    }

    try {
      let parsed = null;
      let nextContent = '';
      let usedMode = 'Unified Diff';
      let summaryText = '';
      try {
        parsed = extractJsonObject(res.text);
      } catch (jsonErr) {
        // PR #37 fallback: on retry attempt accept raw/fenced full-file code if model skipped JSON wrapper
        if (attempt === maxAttempts) {
          let cleaned = String(res.text || '').trim();
          const fenceMatch = cleaned.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n```$/);
          if (fenceMatch) cleaned = fenceMatch[1].trim();
          if (cleaned && cleaned.length >= 20) {
            if (origContent.split('\n').length > 25 && cleaned.split('\n').length < Math.floor(origContent.split('\n').length * 0.45)) {
              throw new Error('رفض التعديل التلقائي لحماية الملف من الاختصار المفرط');
            }
            nextContent = cleaned;
            usedMode = 'تحديث الملف الكامل (بديل تلقائي لـ Diff)';
            summaryText = usedMode;
          } else {
            throw jsonErr;
          }
        } else {
          throw jsonErr;
        }
      }
      if (!nextContent && parsed) {
        summaryText = String(parsed.summary || '').trim();
        const patchText = String(parsed.patch || '').trim();
        const searchText = typeof parsed.search === 'string' ? parsed.search : '';
        const replaceText = typeof parsed.replace === 'string' ? parsed.replace : '';
        const fullAlt = typeof parsed.content === 'string' ? parsed.content.trim() : '';
        if (patchText && /@@[^@\n]*@@/.test(patchText)) {
          try {
            nextContent = applyUnifiedDiffPatch(origContent, patchText);
            usedMode = 'Unified Diff';
          } catch (patchErr) {
            if (fullAlt && fullAlt.length > 20) {
              nextContent = fullAlt;
              usedMode = 'تحديث الملف الكامل';
            } else {
              throw patchErr;
            }
          }
        } else if (searchText.trim()) {
          nextContent = applySearchReplaceEdit(origContent, searchText, replaceText);
          usedMode = 'استبدال مباشر (Search/Replace)';
        } else if (fullAlt && fullAlt.length > 20) {
          if (origContent.split('\n').length > 25 && fullAlt.split('\n').length < Math.floor(origContent.split('\n').length * 0.45)) {
            throw new Error('رفض التعديل التلقائي لحماية الملف من الاختصار المفرط');
          }
          nextContent = fullAlt;
          usedMode = 'تحديث الملف الكامل';
        } else {
          throw new Error('لم تُرجع الاستجابة مقطع Unified Diff أو search/replace أو محتوى صالحاً للتعديل — أعد المحاولة.');
        }
      }
      if (targetFile.endsWith('.js')) {
        if (/<\/script\s*>/i.test(nextContent)) throw new Error('تم رصد وسم إغلاق سكربت غير مهرب');
        new Function(nextContent);
      }
      if (targetFile.endsWith('.json')) {
        JSON.parse(nextContent);
      }
      files[targetFile] = nextContent;
      project.code = compileProjectBundle(project);
      return { file: targetFile, summary: summaryText || usedMode, model: res.model, mode: usedMode };
    } catch (err) {
      lastErr = err;
      if (attempt === maxAttempts) throw err;
    }
  }
  throw lastErr || new Error('فشل تطبيق التعديل الجراحي.');
}

async function refineActiveProject() {
  const reqEl = document.getElementById('refineInput');
  const req = reqEl ? reqEl.value.trim() : '';
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  if (!activeProject || !activeProject.code) return toast('افتح مشروعاً أولاً');
  if (!req) return toast('اكتب التعديل المطلوب');
  if (!hasAnyAiKey()) return toast('فعّل البروكسي السحابي أو أضف مفتاح AI أولاً');
  saveStudioHistory();
  setStudioStreamStatus('⚡ جارٍ تنفيذ التعديل الذكي...');
  toast('جاري تنفيذ التعديل الذكي...');
  let rafId = null;
  let lastLen = 0;
  let curModel = '';
  try {
    const bundle = compileProjectBundle(activeProject);
    await saveProjectSnapshot(activeProject, 'قبل تعديل: ' + req.slice(0, 30));
    const files = ensureProjectFiles(activeProject);
    const isMultiOrLarge = Object.keys(files).length > 3 || bundle.length > 6000;
    let patchedOk = false;
    let patchInfo = null;
    if (isMultiOrLarge && typeof applyUnifiedDiffPatch === 'function') {
      try {
        setStudioStreamStatus('🧩 جارٍ تطبيق تعديل جراحي (Unified Diff) على ملف واحد فقط...');
        patchInfo = await runSmartFilePatchEdit(gemKey, activeProject, req, {
          onModel: (m) => { curModel = m; setStudioStreamStatus('🧩 تعديل جراحي عبر ' + m + '...'); }
        });
        patchedOk = true;
      } catch (pErr) {
        logDiag('[Studio Patch] Fallback to full edit: ' + pErr.message);
        if (bundle.length > 10000 && typeof isLowCapacityProxyActive === 'function' && isLowCapacityProxyActive()) {
          throw pErr;
        }
      }
    }
    if (!patchedOk) {
      const ctxSummary = buildProjectContextSummary(activeProject);
      const refinePrompt = ctxSummary + '\n\n=== قواعد التعديل الصارمة ===\n' + PIPELINE_STRICT_RULES + '\n\nلديك كود HTML كامل يعمل حالياً. نفّذ هذا التعديل فقط بدون حذف أو تعطيل أي ميزة أو تنسيق سابق (بما في ذلك الوضع الداكن)، وأعد ملف HTML الكامل النقي فقط (من <!DOCTYPE html> إلى </html>) بدون أي شرح أو Markdown:\n' + req + '\n\nالكود الحالي:\n' + bundle;
      const updated = await callGemini(gemKey, refinePrompt, {
        heavy: true,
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
    }
    activeProject.source = activeProject.source === 'golden' ? 'golden' : (activeProject.source === 'component-engine' ? 'component-engine' : 'gemini');
    activeProject.version = (activeProject.version || 1) + 1;
    activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
    await idbPut('projects', activeProject);
    if (reqEl) reqEl.value = '';
    if (typeof openInStudio === 'function') openInStudio(activeProject);
    setStudioStreamStatus('', false);
    toast(patchInfo ? ('✓ تم تعديل ' + patchInfo.file + ' جراحياً بدون لمس بقية الملفات!') : '✓ تم التعديل الذكي وفصل الملفات بنجاح');
  } catch (e) {
    setStudioStreamStatus('❌ تعذّر التعديل: ' + e.message, true);
    toast('تعذّر التعديل: ' + e.message);
  } finally {
    if (rafId) cancelAnimationFrame(rafId);
  }
}

// === توليد المشروع مع مؤشر تقدم حي وبث تدريجي (SSE Streaming) ===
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

// === نظام البناء على 3 مراحل متتالية (Multi-Step Generation Pipeline) ===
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
  if (!html && /<html[\s>]/i.test(raw)) {
    const parts = splitHtmlIntoFiles(stripFence(raw));
    html = parts['index.html'] || '';
    if (!css) css = parts['style.css'] || '';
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
  if (/\balert\s*\(/i.test(cleaned)) issues.push('استخدام alert() الممنوعة — استبدلها بنافذة Modal داخلية');
  if (/\bprompt\s*\(/i.test(cleaned)) issues.push('استخدام prompt() الممنوعة — استبدلها بحقل إدخال داخل Modal');
  if (/\bconfirm\s*\(/i.test(cleaned)) issues.push('استخدام confirm() الممنوعة — استبدلها بنافذة تأكيد Modal');
  if (/[\u0400-\u04FF]/.test(code)) issues.push('يحتوي app.js على حروف غريبة/روسية');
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
    onStatus: cb.onStatus,
    onUsedModel: trackModel
  };
  const lowCap = typeof isLowCapacityProxyActive === 'function' && isLowCapacityProxyActive();
  const safePlanForPrompt = (raw) => (typeof compactLargePrompt === 'function' ? compactLargePrompt(raw, lowCap ? 2200 : 4500) : String(raw || '').slice(0, lowCap ? 2200 : 4500));
  const safeDescCap = lowCap ? 2400 : 4800;
  const PIPE_SYS_PLAN = 'You are a concise software architect for Arabic RTL web apps. Output strictly <<<PLAN>>>...<<<END:PLAN>>> and <<<SQL>>>...<<<END:SQL>>> only.';
  const PIPE_SYS_UI = 'You are a senior Arabic RTL UI engineer. Output strictly <<<FILE:index.html>>>...<<<END:FILE:index.html>>> and <<<FILE:style.css>>>...<<<END:FILE:style.css>>>. Mobile-first 100dvh, dark-mode inputs, padding-bottom:88px for fixed bottom-nav. No TODOs, no markdown.';
  const PIPE_SYS_JS = 'You are a senior JavaScript engineer. Output strictly <<<FILE:app.js>>>...<<<END:FILE:app.js>>> with zero raw HTML or markdown. No stubs/TODOs, no alert/prompt/confirm, protect .classList with ?., use escapeHtml and localStorage/afDB.';

  // --- المرحلة 1/3: خطة الميزات وهيكل المشروع + schema.sql (تُتخطّى عند اعتماد خطة المبرمج المستشار) ---
  let planText = String(ctx.approvedPlan || '').trim();
  let finalSql = String(ctx.approvedSql || ctx.defaultSql || '');
  if (planText) {
    setGenStageUI(2, [1]);
    if (cb.onStage) cb.onStage(2, 32, 'المرحلة 1/3 مكتملة (خطة معتمدة) — تجهيز المرحلة 2/3...');
    logDiag('Stage 1/3 skipped (using approved Architect Mode plan, ' + planText.length + ' chars)');
  } else {
    setGenStageUI(1, []);
    if (cb.onStage) cb.onStage(1, 8, 'المرحلة 1/3: تجهيز هيكل المشروع والميزات وملف schema.sql...');
    try {
      const safeDesc1 = typeof compactLargePrompt === 'function' ? compactLargePrompt(ctx.desc, safeDescCap) : String(ctx.desc || '');
      const p1 = 'أنت مهندس معماري برمجي. أنتج خطة تنفيذية دقيقة ومختصرة لمشروع ويب عربي + مخطط SQL.\n'
        + 'المشروع: ' + ctx.name + '\n'
        + 'القالب: ' + ctx.preset + '\n'
        + 'النوع: ' + ctx.domain + '\n'
        + 'المحرك: ' + ctx.engine + '\n'
        + 'ربط Supabase: ' + (ctx.useSupabase ? 'مفعّل' : 'غير مفعّل') + (ctx.useAuth ? ' مع تسجيل دخول' : '') + '\n'
        + (ctx.style ? 'طراز التصميم: ' + ctx.style + '\n' : '')
        + (ctx.ecoContext || '')
        + 'وصف المستخدم: ' + safeDesc1 + '\n\n'
        + 'أعد النتيجة بهذه الصيغة الحرفية فقط:\n'
        + '<<<PLAN>>>\n'
        + '- قائمة جميع الشاشات/التبويبات المطلوبة بدون اختصار\n'
        + '- قائمة البطاقات والنماذج والنوافذ المنبثقة (Modals)\n'
        + '- قائمة جميع الأزرار والدوال التفاعلية المطلوبة\n'
        + '- نموذج البيانات ومفاتيح localStorage ببادئة app_' + ctx.pid + '_\n'
        + '<<<END:PLAN>>>\n'
        + '<<<SQL>>>\n'
        + ((ctx.useSupabase || ctx.useEcosystem) ? ('مخطط PostgreSQL كامل مع CREATE TABLE IF NOT EXISTS' + (ctx.useEcosystem ? (' ببادئة ' + ctx.ecoPrefix) : '') + ' وENABLE ROW LEVEL SECURITY وسياسات RLS' + (ctx.useAuth ? ' مرتبطة بـ auth.uid()' : '')) : '-- Local-first app (يمكنك إبقاء هذا التعليق أو كتابة جدول احتياطي)')
        + '\n<<<END:SQL>>>';
      if (cb.onMilestone) cb.onMilestone(14, 'المرحلة 1/3: إرسال طلب التخطيط للمزوّد...');
      const r1 = await callAiWithAutoContinue(gemKey, p1, Object.assign({}, baseOpts, {
        temperature: 0.2,
        maxOutputTokens: 8192,
        maxContinuations: 1,
        systemPrompt: PIPE_SYS_PLAN,
        isComplete: (t) => t.includes('<<<END:SQL>>>') || t.includes('<<<PLAN>>>')
      }));
      stageModels.push('1:' + r1.model);
      if (cb.onMilestone) cb.onMilestone(28, 'المرحلة 1/3: استخراج الخطة ومخطط SQL...');
      planText = parseTaggedBlock(r1.text, 'PLAN') || stripFence(r1.text).slice(0, 2500);
      const sqlCandidate = parseTaggedBlock(r1.text, 'SQL');
      if (sqlCandidate && /CREATE\s+TABLE/i.test(sqlCandidate)) {
        finalSql = sqlCandidate;
      }
      if (ctx.useEcosystem && typeof ensureEcosystemPrefixInSql === 'function') {
        finalSql = ensureEcosystemPrefixInSql(finalSql, ctx.ecoPrefix || 'eco_');
      }
      logDiag('Stage 1/3 complete (' + r1.model + ', plan=' + planText.length + ' chars)');
    } catch (e1) {
      if (e1 && e1.name === 'AbortError') throw e1;
      logDiag('Stage 1/3 soft fallback: ' + e1.message);
      planText = 'مشروع: ' + ctx.name + '\nالوصف: ' + ctx.desc + '\nالنوع: ' + ctx.domain + '\nالمحرك: ' + ctx.engine;
    }
  }

  const primaryTable = extractPrimaryTableName(finalSql) || ctx.primaryTable || 'items';
  const useModernUi = ctx.useModernUi !== false;
  const modernUiRule2 = useModernUi
    ? '- التصميم الاحترافي (Tailwind CSS + Lucide Icons): أضف داخل <head> كلا المكتبتين: <script src="https://cdn.tailwindcss.com"><\/script> و <script src="https://unpkg.com/lucide@latest"><\/script> واستخدم كلاسات Tailwind الحديثة (تدرجات، زجاجية backdrop-blur، حدود ناعمة border-slate-800، ظلال، شبكة grid/flex متجاوبة، تباين واضح) مع أيقونات <i data-lucide="..."></i> أنيقة في الهيدر والتبويبات والأزرار والبطاقات.\n'
    : '';

  // --- المرحلة 2/3: ملفات التصميم الكاملة (index.html + style.css) ---
  setGenStageUI(2, [1]);
  if (cb.onStage) cb.onStage(2, 32, 'المرحلة 2/3: تجهيز التصميم الكامل (index.html + style.css)...');
  const p2 = 'أنت مصمم واجهات محترف. ابنِ التصميم الكامل للتطبيق بناءً على الخطة التالية، بدون أي اختصار أو تقليص لعدد التبويبات أو البطاقات أو النماذج:\n\n'
    + '=== خطة المشروع ===\n' + safePlanForPrompt(planText) + '\n\n'
    + '=== مواصفات التصميم ===\n'
    + '- اسم المشروع: ' + ctx.name + '\n'
    + '- فكرة المستخدم الكاملة: ' + (typeof compactLargePrompt === 'function' ? compactLargePrompt(ctx.desc, 4000) : ctx.desc) + '\n'
    + '- اللغة: العربية بالكامل (lang="ar" dir="rtl")\n'
    + '- الثيم: ' + (ctx.style || 'داكن أنيق (#070b14) ببطاقات (#0f172a) وأكسنت سماوي (#06b6d4)') + '\n'
    + modernUiRule2
    + (typeof GOLD_STANDARD_PROMPT_BLOCK === 'string' ? (GOLD_STANDARD_PROMPT_BLOCK + '\n') : '')
    + '- شريط التنقل السفلي: عند استخدام شريط تنقل سفلي ثابت (bottom-nav / fixed bottom)، أضف padding-bottom: 88px (أو calc(88px + env(safe-area-inset-bottom))) للمحتوى الرئيسي حتى لا ينقطع أي عنصر خلف الشريط.\n'
    + '- تناسق حقول الإدخال مع الوضع الداكن: عرّف تنسيقات واضحة لـ input, select, textarea في الوضع الداكن (خلفية داكنة، لون نص فاتح عالي التباين، حدود متناسقة، placeholder واضح، font-size:16px).\n'
    + '- التجاوب: viewport-fit=cover، min-height:100dvh، env(safe-area-inset-top/bottom/left/right).\n'
    + '- ضع جميع الشاشات والأقسام والتبويبات والبطاقات والنماذج والنوافذ المنبثقة (Modals) وحالات الفراغ في index.html بمعرّفات id واضحة.\n'
    + '- اربط <link rel="stylesheet" href="style.css"> داخل <head> و <script src="app.js" defer><\/script> قبل </body>.\n'
    + '- لا تكتب كود JavaScript التفاعلي هنا (سنولده كاملاً في المرحلة الثالثة)، لكن ضع onclick/ids الواضحة.\n'
    + (ctx.preset === 'game2d' || ctx.engine === 'phaser' ? '- ضع <canvas id="gameCanvas"> متجاوب مع HUD للنقاط وأزرار تحكم باللمس وشاشة بداية/إعادة اللعب.\n' : '')
    + '\nممنوع تماماً تعليقات مثل /* ... */ أو // TODO أو حذف أي قسم أو تسريب نص Markdown/تحليل.\n'
    + 'أعد الملفين بهذه الصيغة الحرفية فقط:\n'
    + '<<<FILE:index.html>>>\n<!DOCTYPE html>...\n<<<END:FILE:index.html>>>\n'
    + '<<<FILE:style.css>>>\n/* كل التنسيقات الكاملة */\n<<<END:FILE:style.css>>>';

  if (cb.onMilestone) cb.onMilestone(36, 'المرحلة 2/3: إرسال طلب التصميم للمزوّد...');
  const r2 = await callAiWithAutoContinue(gemKey, p2, Object.assign({}, baseOpts, {
    heavy: true,
    temperature: 0.25,
    maxOutputTokens: 65536,
    maxContinuations: 2,
    systemPrompt: PIPE_SYS_UI,
    isComplete: (t) => t.includes('<<<END:FILE:style.css>>>') || (/<\/html>/i.test(t) && (t.includes('<<<FILE:style.css>>>') || /<style/i.test(t)))
  }));
  stageModels.push('2:' + r2.model);
  if (cb.onMilestone) cb.onMilestone(56, 'المرحلة 2/3: تحليل index.html و style.css...');
  let design = parseStage2DesignOutput(r2.text);
  if (!design.html || !/<body/i.test(design.html)) {
    throw new Error('المرحلة 2/3 لم تُرجِع بنية HTML كاملة');
  }
  design.html = ensureModernUiLibs(ensureLinkedAssets(design.html, true, true), useModernUi);
  if (cb.onMilestone) cb.onMilestone(61, 'المرحلة 2/3: تم ربط ملفات التصميم والمكتبات ✓');
  logDiag('Stage 2/3 complete (' + r2.model + ', html=' + design.html.length + ', css=' + design.css.length + ', modernUi=' + useModernUi + ')');

  // --- المرحلة 3/3: ملف البرمجة الكامل (app.js) لربط كل زر وميزة ---
  setGenStageUI(3, [1, 2]);
  if (cb.onStage) cb.onStage(3, 64, 'المرحلة 3/3: استخراج عقد العناصر (DOM Contract)...');
  const contract = extractDomContract(design.html);
  const sbRule = ctx.useSupabase
    ? ('- قاعدة بيانات Supabase مفعّلة: استخدم window.afDB.table("' + primaryTable + '") بالدوال async: list() و add(row) و update(id, patch) و remove(id) (تعود تلقائياً لـ localStorage عند عدم الاتصال).' + (ctx.useAuth ? ' واستخدم window.afAuth (signUp/signIn/signOut/getUser) لشاشة الحساب.' : '') + '\n')
    : '- الحفظ المحلي: احفظ جميع البيانات في localStorage باستخدام البادئة app_' + ctx.pid + '_ (مع JSON.parse محمي بـ try/catch).\n';
  const lucideRule = useModernUi
    ? '- أيقونات Lucide: استدعِ `if (window.lucide && typeof window.lucide.createIcons === "function") window.lucide.createIcons();` عند التحميل وبعد كل إعادة رسم للـ DOM.\n'
    : '';

  let p3 = 'أنت مهندس JavaScript محترف. اكتب ملف app.js الكامل 100% لربط كل عنصر وزر وتبويب ونموذج وModal داخل index.html بدون أي اختصار أو // TODO أو هياكل فارغة (No Stubs):\n\n'
    + '=== خطة المشروع ===\n' + safePlanForPrompt(planText) + '\n\n'
    + '=== عقد العناصر (DOM Contract) المستخرج من index.html ===\n'
    + 'المعرّفات (IDs): ' + (contract.ids.slice(0, 80).join(', ') || 'لا يوجد') + '\n'
    + 'الدوال المطلوبة (inline handlers): ' + (contract.handlers.slice(0, 60).join(', ') || 'اربط عبر addEventListener') + '\n\n'
    + '=== قواعد إلزامية ===\n'
    + sbRule
    + lucideRule
    + '- ممنوع الهياكل الفارغة (No Stubs): كل زر وتبويب ونموذج يجب أن يعمل فعلياً مع حفظ البيانات في localStorage.\n'
    + '- حماية classList: استخدم دائماً Optional Chaining أو تحقق null قبل أي استدعاء مثل document.getElementById(id)?.classList.toggle(...).\n'
    + '- ممنوع تماماً alert() أو prompt() أو confirm() — استخدم Modals وتنبيهات Toast داخلية.\n'
    + '- ممنوع تعليقات الكسل مثل // TODO أو // ... أو ترك أي دالة فارغة.\n'
    + '- استخدم escapeHtml() عند عرض أي نصوص من المستخدم داخل innerHTML.\n'
    + '- إذا احتجت للصوت: أنشئ AudioContext واحد (singleton) مع resume() داخل تفاعل المستخدم، وللنطق استخدم speechSynthesis بانتظار 80ms بعد cancel().\n'
    + '- تأكد من التوافق مع التحميل عبر DOMContentLoaded وتضمين بيانات تجريبية أولية مفيدة عند أول فتح حتى لا يبدو التطبيق فارغاً.\n'
    + (ctx.preset === 'game2d' || ctx.engine === 'phaser' ? '- ابنِ حلقة اللعبة كاملة بـ requestAnimationFrame، تحكم باللمس والفأرة ولوحة المفاتيح، ضبط مقاس canvas عند resize، ونظام نقاط وإعادة اللعب.\n' : '')
    + '\nأعد كود JavaScript الصافي فقط لملف app.js بدون وسوم <script> وبدون أي شرح أو Markdown:\n'
    + '<<<FILE:app.js>>>\n/* كود app.js الكامل */\n<<<END:FILE:app.js>>>';

  let appJs = '';
  let lastJsIssues = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (cb.onMilestone) cb.onMilestone(attempt === 1 ? 68 : 78, 'المرحلة 3/3: توليد منطق app.js (محاولة ' + attempt + '/2)...');
    const r3 = await callAiWithAutoContinue(gemKey, p3, Object.assign({}, baseOpts, {
      heavy: true,
      temperature: attempt === 1 ? 0.2 : 0.1,
      maxOutputTokens: 65536,
      maxContinuations: 2,
      systemPrompt: PIPE_SYS_JS,
      isComplete: (t) => t.includes('<<<END:FILE:app.js>>>') || hasBalancedBracesRough(stripFence(parseTaggedBlock(t, 'FILE:app.js') || t))
    }));
    stageModels.push('3.' + attempt + ':' + r3.model);
    if (cb.onMilestone) cb.onMilestone(86, 'المرحلة 3/3: فحص صيغة JavaScript وNo Stubs...');
    let candidate = parseTaggedBlock(r3.text, 'FILE:app.js') || stripFence(r3.text);
    candidate = candidate.replace(/^<script[^>]*>/i, '').replace(/<\/script>\s*$/i, '').trim();
    lastJsIssues = validateJsModule(candidate);
    appJs = candidate;
    if (lastJsIssues.length === 0) {
      logDiag('Stage 3/3 complete & JS PASSED (' + r3.model + ', ' + appJs.length + ' chars)');
      break;
    }
    logDiag('Stage 3/3 attempt ' + attempt + ' issues: ' + lastJsIssues.join(' | '));
    if (attempt < 2) {
      p3 = 'الكود السابق لملف app.js احتوى على الأخطاء التالية:\n- ' + lastJsIssues.join('\n- ')
        + '\n\nأعد كتابة ملف app.js كاملاً من الصفر بدون أي تعليقات اختصار وبدون alert/prompt/confirm وبصيغة JavaScript سليمة 100%.\n'
        + 'المعرّفات: ' + contract.ids.slice(0, 80).join(', ') + '\nالدوال: ' + contract.handlers.slice(0, 60).join(', ');
    }
  }
  if (lastJsIssues.length > 0 && /Syntax/.test(lastJsIssues.join(' '))) {
    throw new Error('فشل التحقق من صيغة app.js: ' + lastJsIssues.join(' | '));
  }

  setGenStageUI(0, [1, 2, 3]);
  if (cb.onMilestone) cb.onMilestone(90, 'اكتملت المراحل الـ 3 — جارٍ الفحص الصامت بالخلفية...');
  return {
    files: {
      'index.html': design.html,
      'style.css': design.css || '/* AppForge generated styles */\n*{box-sizing:border-box;}body{margin:0;background:#070b14;color:#f8fafc;font-family:system-ui;}',
      'app.js': appJs,
      'PLAN.md': planText
    },
    sql: finalSql,
    plan: planText,
    usedModel: lastModel,
    usedLite,
    stageModels
  };
}

// === وضع "المبرمج المستشار" (Chat-Before-Code / Architect Mode - Phase 5A) ===
let architectChat = [];
let architectLastPlan = '';
let architectBusy = false;

function renderArchitectMessages() {
  const box = document.getElementById('archMessages');
  if (!box) return;
  if (!architectChat.length) {
    box.innerHTML = '<div class="hint">اضغط «🧠 المبرمج المستشار» لبدء مناقشة الخطة قبل كتابة الكود.</div>';
    return;
  }
  box.innerHTML = architectChat.map(m =>
    '<div class="arch-msg ' + (m.role === 'user' ? 'user' : 'ai') + '">' + escapeHtml(m.text) + '</div>'
  ).join('');
  box.scrollTop = box.scrollHeight;
}

function closeArchitectPanel() {
  const p = document.getElementById('architectPanel');
  if (p) p.classList.remove('show');
}

async function runArchitectTurn(userMessage) {
  if (architectBusy) return toast('انتظر رد المستشار الحالي...');
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  if (!hasAnyAiKey()) { go('vSettings'); return toast('أضف مفتاح Gemini أو OpenRouter أو Groq أولاً'); }

  architectBusy = true;
  const sendBtn = document.getElementById('btnArchSend');
  const approveBtn = document.getElementById('btnArchApprove');
  if (sendBtn) sendBtn.disabled = true;
  architectChat.push({ role: 'user', text: userMessage });
  renderArchitectMessages();

  try {
    const transcript = architectChat.map(m => (m.role === 'user' ? 'المستخدم: ' : 'المستشار: ') + m.text).join('\n\n');
    const prompt = 'أنت "المبرمج المستشار" (Software Architect) تتحدث بالعربية الواضحة قبل كتابة أي كود.\n'
      + 'ممنوع تماماً كتابة كود HTML/CSS/JS الآن! مهمتك فقط مناقشة الفكرة مع المستخدم وتقديم خطة هندسية منظمة تشمل:\n'
      + '1. الشاشات والتبويبات المقترحة بالتفصيل.\n'
      + '2. البطاقات والنماذج والنوافذ المنبثقة (Modals) وأهم الأزرار.\n'
      + '3. جداول قاعدة البيانات (Supabase أو localStorage) وأعمدتها.\n'
      + '4. سؤال أو سؤالين ذكيين لتخصيص المشروع إن لزم.\n'
      + 'اجعل ردك منظماً بنقاط واضحة وقابلاً للاعتماد مباشرةً في البناء.\n\n'
      + '=== المحادثة ===\n' + transcript;
    const res = await generateWithFallback(gemKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.35, maxOutputTokens: 4096 }
    }, { stream: false, useSystemPrompt: false });
    const reply = String(res.text || '').trim() || 'لم يصل رد من المستشار — حاول مرة أخرى.';
    architectChat.push({ role: 'ai', text: reply });
    architectLastPlan = reply;
    if (approveBtn) approveBtn.disabled = false;
    if (res.isLite) setLiteModelWarning(true, res.model);
    renderArchitectMessages();
  } catch (e) {
    architectChat.push({ role: 'ai', text: '❌ تعذّر الاتصال بالمستشار: ' + e.message });
    renderArchitectMessages();
    toast('فشل رد المستشار: ' + e.message);
  } finally {
    architectBusy = false;
    if (sendBtn) sendBtn.disabled = false;
  }
}

async function startArchitectSession() {
  const name = document.getElementById('pName')?.value.trim() || 'مشروع جديد';
  const desc = document.getElementById('pDesc')?.value.trim() || '';
  if (!desc) return toast('اكتب وصف فكرة مشروعك أولاً في الحقل رقم 5');
  const useSupabase = !!document.getElementById('optSupabase')?.checked;
  const useAuth = !!document.getElementById('optAuth')?.checked;
  const useModernUi = document.getElementById('optTailwind') ? !!document.getElementById('optTailwind').checked : true;
  const panel = document.getElementById('architectPanel');
  if (panel) {
    panel.classList.add('show');
    if (typeof panel.scrollIntoView === 'function') panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  architectChat = [];
  architectLastPlan = '';
  const approveBtn = document.getElementById('btnArchApprove');
  if (approveBtn) approveBtn.disabled = true;
  const initialMsg = 'أريد بناء مشروع باسم «' + name + '».\nالفكرة: ' + desc
    + '\nالقالب: ' + selectedPreset + ' | المحرك: ' + selectedEngine
    + ' | Supabase: ' + (useSupabase ? 'نعم' : 'لا') + ' | تسجيل دخول: ' + (useAuth ? 'نعم' : 'لا')
    + ' | Tailwind+Lucide: ' + (useModernUi ? 'نعم' : 'لا')
    + '\nاعرض عليّ خطة الشاشات والبطاقات والجداول المقترحة قبل كتابة الكود.';
  await runArchitectTurn(initialMsg);
}

async function sendArchitectReply() {
  const inp = document.getElementById('archInput');
  const msg = inp ? inp.value.trim() : '';
  if (!msg) return toast('اكتب ردك أو التعديل المطلوب على الخطة');
  if (inp) inp.value = '';
  await runArchitectTurn(msg);
}

async function approveArchitectAndBuild() {
  if (!architectLastPlan) return toast('ناقش الخطة مع المستشار أولاً');
  closeArchitectPanel();
  toast('✅ تم اعتماد الخطة — بدء البناء الاحترافي الآن...');
  await generateProject(architectLastPlan);
}

async function generateProject(approvedPlanOverride = null) {
  if (activeGenController) return toast('يوجد توليد جارٍ حالياً — انتظر أو اضغط إيقاف');
  const name = document.getElementById('pName').value.trim() || 'مشروع جديد';
  const rawDomain = document.getElementById('pDomain').value;
  const desc = document.getElementById('pDesc').value.trim();
  const pStyleVal = document.getElementById('pStyle')?.value || '';
  const useSupabase = document.getElementById('optSupabase').checked;
  const useAuth = document.getElementById('optAuth').checked;
  const useModernUi = document.getElementById('optTailwind') ? !!document.getElementById('optTailwind').checked : true;
  const useEcosystem = !!document.getElementById('optEcosystem')?.checked;
  const ecoPrefix = (typeof getSelectedEcoPrefix === 'function') ? getSelectedEcoPrefix() : 'eco_';
  const ecoContext = (useEcosystem && typeof buildEcosystemPromptContext === 'function') ? await buildEcosystemPromptContext(ecoPrefix) : '';
  const domain = detectDomain(rawDomain, desc, name);
  const gemKey = document.getElementById('geminiKey').value.trim();
  const pid = 'p_' + Date.now();
  const defaultSql = buildSQL(domain, name, { useSupabase, useAuth, useEcosystem, ecoPrefix });
  const primaryTable = extractPrimaryTableName(defaultSql);

  const metaModel = document.getElementById('genMetaModel');
  const metaElapsed = document.getElementById('genMetaElapsed');
  const metaSize = document.getElementById('genMetaSize');
  const liveEl = document.getElementById('genLiveCode');
  const cancelBtn = document.getElementById('btnCancelGen');
  const startMs = performance.now();
  const elapsedTimer = setInterval(() => {
    if (metaElapsed) metaElapsed.textContent = ((performance.now() - startMs) / 1000).toFixed(1) + 's';
  }, 150);

  if (metaModel) metaModel.textContent = 'model: —';
  if (metaElapsed) metaElapsed.textContent = '0.0s';
  if (metaSize) metaSize.textContent = '0 chars';
  if (liveEl) liveEl.textContent = '';
  setLiteModelWarning(false, '');
  setGenStageUI(0, []);

  setGenProgress(true, 6, approvedPlanOverride ? 'تم اعتماد خطة المستشار — جارٍ البناء مباشرةً...' : 'جارٍ بدء نظام البناء الاحترافي (3 مراحل)...');
  let code = '';
  let files = null;
  let sqlText = defaultSql;
  let planText = approvedPlanOverride || '';
  let usedModel = '';
  let usedLite = false;
  let source = 'offline';
  let selfHealReport = null;
  let cancelled = false;

  if (hasAnyAiKey() && desc) {
    if (cancelBtn) cancelBtn.style.display = '';
    activeGenController = new AbortController();
    toast(approvedPlanOverride ? '⚡ جارٍ تنفيذ الخطة المعتمدة...' : '⚡ جارٍ البناء على 3 مراحل متتالية بدون اختصار...');
    let rafId = null;
    let latestText = '';
    let activeModel = '';
    let stageBasePct = 8;
    let stageCapPct = 27;
    let stageCurrentPct = 8;
    let stageLabel = 'المرحلة 1/3';
    let stageStatusNote = '';
    let stageStartedAt = Date.now();
    let gotStageStream = false;

    const pushProgress = (pct, text) => {
      const safePct = Math.max(stageCurrentPct, Math.min(99, Math.round(pct)));
      stageCurrentPct = safePct;
      setGenProgress(true, safePct, text);
    };

    const progressTickTimer = setInterval(() => {
      if (gotStageStream || stageCurrentPct >= stageCapPct) return;
      const elapsedSec = (Date.now() - stageStartedAt) / 1000;
      const band = Math.max(1, stageCapPct - stageBasePct);
      const easePct = stageBasePct + Math.round(band * (1 - Math.exp(-elapsedSec / 9)));
      const nextPct = Math.min(stageCapPct, Math.max(stageCurrentPct + (elapsedSec > 1.2 ? 1 : 0), easePct));
      const label = stageStatusNote || (stageLabel + ' · انتظار رد المزوّد (' + elapsedSec.toFixed(1) + 's)...');
      pushProgress(nextPct, label);
    }, 650);

    const flushStreamUI = () => {
      rafId = null;
      const len = latestText.length;
      const lines = len ? (latestText.match(/\n/g) || []).length + 1 : 0;
      const kb = (len / 1024).toFixed(1);
      const span = Math.max(1, stageCapPct - stageBasePct);
      const pct = Math.min(stageCapPct, stageBasePct + Math.round(span * (1 - Math.exp(-len / 4500))));
      pushProgress(pct, (stageStatusNote || stageLabel) + ' · (' + lines + ' سطر)...');
      if (metaSize) metaSize.textContent = kb + ' KB · ' + len + ' chars';
      if (metaModel && activeModel) metaModel.textContent = 'model: ' + activeModel;
      if (liveEl && streamPreviewOpen) {
        liveEl.textContent = latestText.slice(-1400);
        liveEl.scrollTop = liveEl.scrollHeight;
      }
    };
    try {
      const result = await runMultiStepGeneration(gemKey, {
        pid, name, desc, domain, engine: selectedEngine, preset: selectedPreset,
        style: pStyleVal, useSupabase, useAuth, useModernUi,
        useEcosystem, ecoPrefix, ecoContext,
        approvedPlan: approvedPlanOverride || '',
        defaultSql, primaryTable,
        signal: activeGenController.signal
      }, {
        onStage: (num, pct, text) => {
          stageBasePct = pct;
          stageCapPct = num === 1 ? 27 : (num === 2 ? 55 : 85);
          stageLabel = 'المرحلة ' + num + '/3';
          stageStatusNote = '';
          stageStartedAt = Date.now();
          gotStageStream = false;
          latestText = '';
          pushProgress(pct, text);
        },
        onMilestone: (pct, text) => {
          stageBasePct = Math.max(stageBasePct, pct);
          stageStatusNote = '';
          stageStartedAt = Date.now();
          pushProgress(pct, text);
        },
        onStatus: (note) => {
          stageStatusNote = String(note || '');
          pushProgress(stageCurrentPct, stageStatusNote);
        },
        onModel: (m, isStream) => {
          activeModel = m;
          if (metaModel) metaModel.textContent = 'model: ' + m + (isStream ? ' ⚡' : '');
        },
        onUsedModel: (m, isLite) => {
          usedModel = m;
          if (isLite) {
            usedLite = true;
            setLiteModelWarning(true, m);
          }
        },
        onContinue: (c, maxC) => {
          pushProgress(Math.max(stageCurrentPct, stageCapPct - 2), '↻ إكمال الكود تلقائياً (' + c + '/' + maxC + ')...');
        },
        onChunk: (fullTxt) => {
          gotStageStream = true;
          latestText = fullTxt;
          if (!rafId) rafId = requestAnimationFrame(flushStreamUI);
        }
      });
      clearInterval(progressTickTimer);
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      files = result.files;
      sqlText = result.sql;
      planText = result.plan;
      usedModel = result.usedModel;
      usedLite = result.usedLite;
      source = 'gemini';

      // Phase 6A: Silent Self-Healing Loop in isolated background iframe (max 3 attempts)
      const selfHealDraft = {
        id: pid, name, domain, desc, source, version: 1,
        useSupabase, useAuth, useModernUi, engine: selectedEngine, preset: selectedPreset,
        code: '',
        files,
        sql: sqlText,
        plan: planText
      };
      selfHealDraft.code = compileProjectBundle(selfHealDraft);
      if (typeof runSilentSelfHealLoop === 'function') {
        pushProgress(92, '🧪 فحص صامت بالخلفية (بيئة معزولة) للتأكد من خلو التطبيق من الأخطاء...');
        try {
          selfHealReport = await runSilentSelfHealLoop(gemKey, selfHealDraft, {
            signal: activeGenController.signal,
            maxAttempts: 3,
            onProgress: (attempt, maxAttempts, errs) => {
              pushProgress(Math.min(96, 92 + attempt), '🩹 إصلاح ذاتي صامت بالخلفية (محاولة ' + attempt + '/' + maxAttempts + ' — ' + errs.length + ' خطأ)...');
            },
            onModel: (m) => {
              if (metaModel) metaModel.textContent = 'model: ' + m + ' (self-heal)';
            }
          });
          files = selfHealDraft.files;
          code = selfHealDraft.code;
        } catch (shErr) {
          if (shErr && shErr.name === 'AbortError') throw shErr;
          logDiag('[Self-Heal] خطأ غير متوقع في حلقة الفحص الصامت: ' + shErr.message);
        }
      }

      pushProgress(97, 'اكتملت المراحل الـ 3 والفحص الصامت — جارٍ التجميع...');
      if (usedLite) toast('⚠️ ' + LITE_MODEL_WARN_MSG);
      else if (selfHealReport && selfHealReport.attempts > 0 && selfHealReport.fixed) {
        toast('✓ اكتمل البناء وتم إصلاح ' + selfHealReport.initialErrors.length + ' خطأ تلقائياً بالخلفية!');
      } else {
        toast('✓ اكتمل البناء بنجاح (' + Object.keys(files).length + ' ملفات)');
      }
    } catch (e) {
      clearInterval(progressTickTimer);
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (e && e.name === 'AbortError') {
        cancelled = true;
      } else {
        pushProgress(90, 'تعذّر الاتصال — جارٍ بناء قالب محلي بديل...');
        logDiag('Pipeline fallback to offline: ' + e.message);
        toast('تعذّر البناء بالذكاء الاصطناعي (' + e.message + ') — تم بناء قالب محلي');
        code = buildSmartOfflineCode(name, desc, domain, selectedEngine, pid);
        files = splitHtmlIntoFiles(code);
      }
    } finally {
      clearInterval(progressTickTimer);
      activeGenController = null;
      if (cancelBtn) cancelBtn.style.display = 'none';
    }
  } else {
    if (cancelBtn) cancelBtn.style.display = 'none';
    if (metaModel) metaModel.textContent = 'model: offline-template';
    setGenProgress(true, 70, 'جارٍ بناء قالب ذكي متعدد الملفات أوفلاين...');
    code = buildSmartOfflineCode(name, desc, domain, selectedEngine, pid);
    files = splitHtmlIntoFiles(code);
    toast('تم بناء قالب ذكي متعدد الملفات ✓');
  }

  if (cancelled) {
    clearInterval(elapsedTimer);
    setGenProgress(false, 0, '');
    return;
  }

  setGenProgress(true, 99, '💾 جارٍ التحقق من الحفظ في IndexedDB...');
  const project = {
    id: pid, name, domain, desc, source, version: 1,
    useSupabase, useAuth, useModernUi, useEcosystem, ecoPrefix, engine: selectedEngine, preset: selectedPreset,
    code: code || '',
    files: files || splitHtmlIntoFiles(code),
    sql: sqlText,
    plan: planText,
    usedModel,
    usedLiteModel: usedLite,
    selfHeal: selfHealReport || null,
    assets: [],
    updatedAt: new Date().toLocaleString('ar-IQ')
  };
  if (typeof ensureGoldStandardProjectFiles === 'function') {
    ensureGoldStandardProjectFiles(project);
  }
  project.code = compileProjectBundle(project);
  try {
    await idbPut('projects', project);
    const verified = await idbGet('projects', project.id);
    if (!verified || verified.id !== project.id) {
      throw new Error('لم يتم التحقق من حفظ المشروع داخل IndexedDB');
    }
    await saveProjectSnapshot(project, 'نسخة البناء الأولي v1');
    if (useEcosystem && typeof registerProjectInEcosystem === 'function') {
      await registerProjectInEcosystem(project);
    }
    if (typeof renderProjects === 'function') await renderProjects();
    if (typeof refreshIdbCounterUI === 'function') await refreshIdbCounterUI();
    logDiag('IDB confirmed: saved & verified project "' + project.name + '" (' + project.id + ').');
  } catch (dbErr) {
    clearInterval(elapsedTimer);
    setGenProgress(false, 0, '');
    logDiag('IDB save error: ' + dbErr.message);
    return toast('تعذّر حفظ المشروع محلياً: ' + dbErr.message);
  }
  clearInterval(elapsedTimer);
  setGenProgress(true, 100, 'اكتمل البناء (' + Object.keys(project.files).length + ' ملفات)! جارٍ فتح الاستوديو...');
  requestAnimationFrame(() => {
    setTimeout(() => { setGenProgress(false, 0, ''); openInStudio(project); }, 200);
  });
}


async function modifyCodeWithAI() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  applyEditorToProject();
  const reqEl = document.getElementById('refineInput');
  const req = reqEl ? reqEl.value.trim() : '';
  const gemKey = document.getElementById('geminiKey').value.trim();
  if (!req) return toast('اكتب التعديل المطلوب أولاً');
  if (!hasAnyAiKey()) { go('vSettings'); return toast('فعّل البروكسي السحابي أو أضف مفتاح AI في الإعدادات أولاً'); }
  toast('جارٍ تطبيق التعديل مع فحص الجودة...');
  setStudioStreamStatus('⚡ جارٍ تطبيق التعديل بالذكاء الاصطناعي...');
  try {
    const bundle = compileProjectBundle(activeProject);
    saveStudioHistory();
    pushHistory(bundle, 'قبل تعديل AI');
    await saveProjectSnapshot(activeProject, 'قبل تعديل AI: ' + req.slice(0, 28));
    const files = ensureProjectFiles(activeProject);
    const isMultiOrLarge = Object.keys(files).length > 3 || bundle.length > 6000;
    let editedFile = 'index.html';
    let patchInfo = null;
    if (isMultiOrLarge && typeof applyUnifiedDiffPatch === 'function') {
      try {
        setStudioStreamStatus('🧩 جارٍ تطبيق تعديل جراحي (Unified Diff) على ملف واحد...');
        patchInfo = await runSmartFilePatchEdit(gemKey, activeProject, req, {
          onModel: (m) => setStudioStreamStatus('🧩 تعديل جراحي عبر ' + m + '...')
        });
        editedFile = patchInfo.file;
      } catch (pErr) {
        logDiag('[Code AI Patch] Fallback to full edit: ' + pErr.message);
        if (bundle.length > 10000 && typeof isLowCapacityProxyActive === 'function' && isLowCapacityProxyActive()) {
          throw pErr;
        }
      }
    }
    if (!patchInfo) {
      const ctxSummary = buildProjectContextSummary(activeProject);
      const prompt = ctxSummary + '\n\n=== قواعد التعديل الصارمة ===\n' + PIPELINE_STRICT_RULES + '\n\nهذا كود HTML حالي:\n' + bundle + '\n\nالمطلوب تعديله أو إضافته:\n' + req + '\n\nأعد ملف HTML الكامل النقي بعد التعديل فقط (من <!DOCTYPE html> إلى </html>) بدون أي شرح أو Markdown.';
      const newCode = await callGemini(gemKey, prompt, {
        heavy: true,
        onModel: (m, isStream) => setStudioStreamStatus((isStream ? '⚡ بث حي عبر ' : '⏳ تعديل عبر ') + m + '...')
      });
      syncProjectFromBundle(activeProject, newCode);
    }
    activeProject.source = activeProject.source === 'component-engine' ? 'component-engine' : 'gemini';
    activeProject.version = (activeProject.version || 1) + 1;
    activeCodeTab = editedFile;
    document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === editedFile));
    document.getElementById('codeEditor').value = activeProject.files[editedFile] || '';
    await saveCodeChanges(true);
    if (reqEl) reqEl.value = '';
    const srcEl = document.getElementById('studioSource');
    if (srcEl) srcEl.textContent = activeProject.source === 'component-engine' ? '🧱 شاشة بشاشة' : '🤖 Gemini AI';
    const verEl = document.getElementById('studioVer');
    if (verEl) verEl.textContent = 'v' + activeProject.version;
    updateCodeBreadcrumb();
    renderFilesExplorer();
    setStudioStreamStatus('', false);
    toast(patchInfo ? ('تم تعديل ' + patchInfo.file + ' جراحياً واجتياز فحص الصيغة ✓') : 'تم تعديل الكود واجتياز فحص الجودة ✓');
  } catch (e) {
    setStudioStreamStatus('❌ فشل التعديل: ' + e.message, true);
    toast('فشل التعديل: ' + e.message);
  }
}

function openInStudio(p) {
  activeProject = p;
  ensureProjectFiles(activeProject);
  activeProject.code = compileProjectBundle(activeProject);
  activeCodeTab = 'index.html';
  if (!activeProject.version) activeProject.version = 1;
  codeHistory = [];
  const cnt = document.getElementById('histCount');
  if (cnt) cnt.textContent = '0';
  if (!activeProject.assets) activeProject.assets = [];
  resetConsole();
  toggleVisualEditMode(false, true);
  if (typeof refreshEcosystemPreviewForActive === 'function') refreshEcosystemPreviewForActive();
  setDbgStatus('', false);
  if (p && p.selfHeal && p.selfHeal.checked) {
    if (p.selfHeal.attempts > 0 && p.selfHeal.fixed) {
      setDbgStatus('✓ [Self-Heal] تم فحص التطبيق بالخلفية وإصلاح ' + p.selfHeal.initialErrors.length + ' خطأ تلقائياً (خلال ' + p.selfHeal.attempts + ' محاولة) قبل العرض.');
    } else if (p.selfHeal.attempts > 0 && p.selfHeal.remainingErrors && p.selfHeal.remainingErrors.length) {
      setDbgStatus('⚠️ [Self-Heal] جرت ' + p.selfHeal.attempts + ' محاولة إصلاح ذاتي وبقي ' + p.selfHeal.remainingErrors.length + ' خطأ — يمكنك الضغط على «إصلاح بالذكاء».');
    } else {
      setDbgStatus('✓ [Self-Heal] اجتاز التطبيق الفحص الصامت بالخلفية بدون أخطاء.');
    }
  }
  setStudioStreamStatus('', false);
  setLiteModelWarning(!!(p && p.usedLiteModel), (p && p.usedModel) || '');
  refreshSnapBadgeForActive();
  document.getElementById('studioTitle').textContent = p.name;
  document.getElementById('studioVer').textContent = 'v' + p.version;
  document.getElementById('studioEngine').textContent = (p.engine || 'web').toUpperCase();
  const srcEl = document.getElementById('studioSource');
  if (srcEl) srcEl.textContent = p.source === 'golden' ? '🏆 قالب هندسي' : (p.source === 'component-engine' ? '🧱 شاشة بشاشة' : (p.source === 'gemini' ? '🤖 Gemini AI' : (p.source === 'template' ? '⚡ قالب' : '📦 محلي')));
  document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === 'index.html'));
  document.getElementById('codeEditor').value = activeProject.files['index.html'] || '';
  updateCodeBreadcrumb();
  updateCodeStats();
  document.getElementById('sqlEditor').value = p.sql || '';
  const dbTblInp = document.getElementById('dbTableInput');
  const dbRowsBox = document.getElementById('dbRowsContainer');
  const dbRowsSt = document.getElementById('dbRowsStatus');
  const dbRowCnt = document.getElementById('dbRowCountTag');
  if (dbTblInp) dbTblInp.value = '';
  if (dbRowsBox) dbRowsBox.innerHTML = '';
  if (dbRowsSt) dbRowsSt.textContent = 'أدخل اسم الجدول واضغط «جلب» لعرض السجلات الحقيقية من Supabase.';
  if (dbRowCnt) dbRowCnt.textContent = '0 صف';
  document.getElementById('previewFrame').srcdoc = getPreviewSrcdoc(activeProject);
  renderFilesExplorer();
  renderDatabaseTab();
  renderAssets();
  go('vStudio');
  switchSub('preview');
}

async function saveCodeChanges(skipHistory = false) {
  if (!activeProject) return toast('اختر مشروعاً أولاً');
  if (!skipHistory) pushHistory(compileProjectBundle(activeProject), 'حفظ يدوي');
  applyEditorToProject();
  activeProject.code = compileProjectBundle(activeProject);
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  resetConsole();
  document.getElementById('previewFrame').srcdoc = getPreviewSrcdoc(activeProject);
  updateCodeStats();
  renderFilesExplorer();
  toast('تم الحفظ وتحديث المعاينة ✓');
}
async function undoCode() {
  if (!activeProject || !codeHistory.length) return toast('لا توجد نسخة سابقة للتراجع');
  const prev = codeHistory.shift();
  const cnt = document.getElementById('histCount');
  if (cnt) cnt.textContent = String(codeHistory.length);
  syncProjectFromBundle(activeProject, prev.code);
  activeCodeTab = 'index.html';
  document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === 'index.html'));
  document.getElementById('codeEditor').value = activeProject.files['index.html'] || '';
  updateCodeBreadcrumb();
  await saveCodeChanges(true);
  resetVisualSelectionUI();
  visualDirtyCount = 0;
  updateVeSaveBadge();
  toast('تم التراجع للنسخة السابقة ↩️');
}
async function copyCode() {
  const txt = document.getElementById('codeEditor').value;
  try { await navigator.clipboard.writeText(txt); toast('تم نسخ الكود ✓'); }
  catch { document.getElementById('codeEditor').select(); document.execCommand('copy'); toast('تم النسخ ✓'); }
}
function clearCode() {
  if (!activeProject) return;
  pushHistory(activeProject.code, 'قبل المسح');
  document.getElementById('codeEditor').value = '';
  updateCodeStats();
  toast('تم المسح (يمكنك الاستعادة من ↩️ تراجع أو نقاط الاستعادة)');
}
