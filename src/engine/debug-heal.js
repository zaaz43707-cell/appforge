/* src/engine/debug-heal.js */

// === إصلاح أخطاء الكونسول يدوياً أو تلقائياً بالذكاء الاصطناعي ===
async function fixErrorsWithAI(specificIdx = null) {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  if (autoHealBusy) return toast('جارٍ إصلاح خطأ آخر حالياً...');
  const key = document.getElementById('geminiKey')?.value.trim() || '';
  if (!hasAnyAiKey()) { go('vSettings'); return toast('أضف مفتاح Gemini أو OpenRouter أو Groq في الإعدادات أولاً'); }

  let targetErrors = [];
  if (typeof specificIdx === 'number' && debugEntries[specificIdx]) {
    targetErrors = [debugEntries[specificIdx]];
  } else {
    targetErrors = debugEntries.filter(e => e.level === 'error').slice(0, 8);
    if (!targetErrors.length) targetErrors = debugEntries.filter(e => e.level === 'warn').slice(0, 5);
  }
  if (!targetErrors.length) return toast('لا توجد أخطاء أو تحذيرات مسجلة لإصلاحها ✓');

  autoHealBusy = true;
  const errSummary = targetErrors.map((e, i) => (i + 1) + '. [' + e.level.toUpperCase() + ']' + (e.line ? ' Line ' + e.line : '') + ': ' + e.msg + (e.stack ? '\n   Stack: ' + e.stack.split('\n').slice(0, 3).join(' | ') : '')).join('\n');
  setDbgStatus('🩹 جارٍ تحليل وإصلاح ' + targetErrors.length + ' خطأ بالذكاء الاصطناعي...');
  toast('🩹 جارٍ إصلاح الأخطاء بالذكاء الاصطناعي...');
  let rafId = null;
  let lastChars = 0;
  try {
    const bundle = compileProjectBundle(activeProject);
    saveStudioHistory();
    pushHistory(bundle, 'قبل إصلاح الأخطاء بالذكاء');
    await saveProjectSnapshot(activeProject, 'قبل إصلاح الأخطاء');
    const ctxSummary = buildProjectContextSummary(activeProject);
    const prompt = ctxSummary + '\n\nلديك كود تطبيق HTML/CSS/JS كامل ظهرت فيه الأخطاء التالية وقت التشغيل:\n' + errSummary + '\n\nالكود الحالي:\n' + bundle + '\n\nالمطلوب: أصلح كل هذه الأخطاء بدقة بدون حذف أو تعطيل أي ميزة أو دالة أو معرّف DOM، وممنوع alert/prompt/confirm. أعد ملف HTML الكامل فقط (من <!DOCTYPE html> إلى </html>) بدون أي شرح.';
    const fixed = await callGemini(key, prompt, {
      onModel: (m, isStream) => setDbgStatus('🩹 ' + (isStream ? 'بث حي' : 'جارٍ الإصلاح') + ' عبر ' + m + '...'),
      onChunk: (fullTxt) => {
        lastChars = fullTxt.length;
        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = null;
            setDbgStatus('🩹 جارٍ كتابة الإصلاح... (' + (lastChars / 1024).toFixed(1) + ' KB)');
          });
        }
      }
    });

    // ---------- بدء طبقة التنظيف الصارمة ----------
    const sanitized = sanitizeHtmlOutput(fixed);
    if (!sanitized) {
      setDbgStatus('❌ فشل التنظيف: مخرجات HTML غير صالحة');
      toast('فشل التنظيف: مخرجات HTML غير صالحة');
      return;
    }
    // ---------- انتهاء طبقة التنظيف ----------

    syncProjectFromBundle(activeProject, sanitized);
    activeProject.source = 'gemini';
    activeProject.version = (activeProject.version || 1) + 1;
    activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
    await idbPut('projects', activeProject);
    activeCodeTab = 'index.html';
    document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === 'index.html'));
    document.getElementById('codeEditor').value = activeProject.files['index.html'] || '';
    document.getElementById('studioVer').textContent = 'v' + activeProject.version;
    document.getElementById('studioSource').textContent = '🤖 Gemini AI';
    updateCodeBreadcrumb();
    updateCodeStats();
    renderFilesExplorer();
    resetConsole();
    document.getElementById('previewFrame').srcdoc = getPreviewSrcdoc(activeProject);
    setDbgStatus('✓ تم إصلاح الأخطاء وحفظ نسخة جديدة (v' + activeProject.version + ') — تمت إعادة تشغيل المعاينة للفحص.');
    logDiag('AI Debugger fixed ' + targetErrors.length + ' error(s).');
    toast('✓ تم إصلاح الأخطاء بنجاح وتحديث المعاينة');
  } catch (e) {
    setDbgStatus('❌ فشل الإصلاح: ' + e.message);
    logDiag('AI Debugger fix failed: ' + e.message);
    toast('فشل الإصلاح: ' + e.message);
  } finally {
    if (rafId) cancelAnimationFrame(rafId);
    autoHealBusy = false;
  }
}

/**
 * تنقية مخرجات HTML الصادرة عن نموذج الذكاء الاصطناعي.
 * - يقتصر الإخراج على الجزء بين <!DOCTYPE html> و </html>.
 * - يزيل أي نص غير HTML داخل <body> مثل رسائل التفكير أو مسارات الملفات.
 * @param {string} html مخرجات النموذج
 * @returns {string} HTML نظيف أو سلسلة فارغة إذا كان غير صالح
 */
function sanitizeHtmlOutput(html) {
  if (!html) return '';
  const lower = html.toLowerCase();
  const doctypeIdx = lower.indexOf('<!doctype html');
  const htmlStartIdx = lower.indexOf('<html');
  let startIdx = -1;
  if (doctypeIdx !== -1) startIdx = doctypeIdx;
  else if (htmlStartIdx !== -1) startIdx = htmlStartIdx;
  else return '';
  const endIdx = lower.lastIndexOf('</html>');
  if (endIdx === -1) return '';
  let extracted = html.slice(startIdx, endIdx + 7); // 7 = length of </html>

  // Helper to detect markdown symbols or analysis phrases
  const containsMarkdownOrPhrases = (text) => {
    const txt = text.toLowerCase();
    if (txt.includes('**') || txt.includes('`')) return true;
    const phrases = ['سأحلل', 'السبب الجذري', "i'll start by", 'here is', "let's fix"];
    return phrases.some(p => txt.includes(p));
  };

  // Parse the extracted HTML
  const parser = new DOMParser();
  const doc = parser.parseFromString(extracted, 'text/html');
  const body = doc.body;
  if (body) {
    // Remove direct text nodes that are not whitespace
    const bodyChildren = Array.from(body.childNodes);
    bodyChildren.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent.trim() !== '') {
          node.parentNode.removeChild(node);
        }
      } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'P') {
        const txt = node.textContent;
        if (containsMarkdownOrPhrases(txt)) {
          node.parentNode.removeChild(node);
        }
      }
    });
  }

  const cleaned = doc.documentElement.outerHTML;
  return cleaned.trim();
}

// === استقبال رسائل الكونسول والأخطاء من المعاينة (Debug Bridge + Auto-Heal) ===
window.addEventListener('message', async (ev) => {
  const d = ev.data || {};
  if (!activeProject) return;
  if (d.type === 'AF_VE_SELECTED') { handleVeSelectedMessage(d); return; }
  if (d.type === 'AF_VE_DELETED') { resetVisualSelectionUI(); toast('تم حذف العنصر من المعاينة (اضغط حفظ لتثبيت التغيير)'); return; }
  if (d.type === 'AF_VE_BODY_HTML') { await commitVisualBodyExport(d); return; }
  if (d.type === 'AF_DEBUG') {
    addDebugEntry({
      level: d.level || 'log',
      msg: d.msg || '',
      line: d.line || 0,
      col: d.col || 0,
      source: d.source || '',
      stack: d.stack || ''
    });
    if (d.level !== 'error') return;
    logDiag('Preview Error (L' + (d.line || 0) + '): ' + d.msg);
    const enabled = document.getElementById('autoHealToggle')?.checked;
    if (!enabled || autoHealBusy) return;
    if (!hasAnyAiKey()) return;
    fixErrorsWithAI(0);
    return;
  }
  if (d.type === 'AF_ERROR') {
    // Avoid duplicate when bridge already sent AF_DEBUG
    const recentSame = debugEntries[0] && debugEntries[0].level === 'error' && debugEntries[0].msg === String(d.msg || 'Error');
    if (recentSame) return;
    addConsoleError(d.msg || 'Error', d.line || 0, d.col || 0, d.stack || '');
    logDiag('Preview Error (L' + (d.line || 0) + '): ' + d.msg);
    const enabled = document.getElementById('autoHealToggle')?.checked;
    if (!enabled || autoHealBusy) return;
    if (!hasAnyAiKey()) return;
    fixErrorsWithAI(0);
  }
});

// === حلقة الإصلاح الذاتي الصامتة بالخلفية (Phase 6A: Silent Self-Healing Loop) ===
const SELFHEAL_MAX_ATTEMPTS = 3;
const SELFHEAL_WAIT_AFTER_LOAD_MS = 850;
const SELFHEAL_HARD_TIMEOUT_MS = 2600;

function isIgnorableSelfHealError(err) {
  const msg = String((err && err.msg) || '').trim();
  const src = String((err && err.source) || '').trim();
  if (!msg) return true;
  if (/^Resource failed to load:/i.test(msg)) return true;
  if (/^Script error\.?$/i.test(msg) && !(err && err.line)) return true;
  if (/ResizeObserver loop/i.test(msg)) return true;
  if (/favicon\.ico/i.test(msg + ' ' + src)) return true;
  if (/Failed to fetch|NetworkError|Load failed|ERR_INTERNET_DISCONNECTED|supabase\.co/i.test(msg)) return true;
  if (/tailwind|lucide|fonts\.googleapis|fonts\.gstatic|cdnjs\.cloudflare|unpkg\.com|cdn\.jsdelivr/i.test(msg + ' ' + src)) {
    if (!/(ReferenceError|TypeError|SyntaxError)/i.test(msg)) return true;
  }
  return false;
}

function buildSilentProbeBridge(reqId) {
  const idLit = JSON.stringify(String(reqId || ''));
  return '\n<script data-af-selfheal-probe="1">(function(){if(window.__AF_SELFHEAL_PROBE__)return;window.__AF_SELFHEAL_PROBE__=true;var REQ=' + idLit + ';window.alert=function(){};window.confirm=function(){return false;};window.prompt=function(){return null;};function ser(v){if(v===null)return"null";if(v===undefined)return"undefined";if(typeof v==="string")return v;if(v instanceof Error)return v.name+": "+v.message;try{return JSON.stringify(v);}catch(_){return String(v);}}function sendErr(msg,line,col,source,stack){try{parent.postMessage({type:"AF_SELFHEAL_ERR",reqId:REQ,msg:String(msg||""),line:line||0,col:col||0,source:source||"",stack:stack||""},"*");}catch(_){}}window.addEventListener("error",function(e){if(e&&e.target&&e.target!==window&&e.target.tagName){sendErr("Resource failed to load: <"+e.target.tagName.toLowerCase()+"> "+(e.target.src||e.target.href||""),0,0,"resource","");return;}sendErr((e&&e.message)||"Runtime Error",e&&e.lineno||0,e&&e.colno||0,e&&e.filename||"",e&&e.error&&e.error.stack||"");},true);window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;sendErr("Unhandled Promise Rejection: "+ser(r),0,0,"promise",(r&&r.stack)||"");});var origErr=console.error;console.error=function(){try{var args=Array.prototype.slice.call(arguments).map(ser).join(" ");sendErr(args,0,0,"console.error","");}catch(_){}if(origErr)return origErr.apply(console,arguments);};window.addEventListener("load",function(){try{parent.postMessage({type:"AF_SELFHEAL_LOADED",reqId:REQ},"*");}catch(_){}});})();<\/script>';
}

function injectSilentProbe(html, reqId) {
  const clean = String(html || '')
    .replace(/<script\s+data-af-debug-bridge="1"[\s\S]*?<\/script>/gi, '')
    .replace(/<script\s+data-af-selfheal-probe="1"[\s\S]*?<\/script>/gi, '')
    .replace(/<script\s+data-af-ve-bridge="1"[\s\S]*?<\/script>/gi, '');
  const bridge = buildSilentProbeBridge(reqId);
  if (/<head[^>]*>/i.test(clean)) return clean.replace(/<head[^>]*>/i, (m) => m + bridge);
  if (/<html[^>]*>/i.test(clean)) return clean.replace(/<html[^>]*>/i, (m) => m + bridge);
  return bridge + clean;
}

function probeBundleInHiddenIframe(bundleHtml, signal = null, waitAfterLoadMs = SELFHEAL_WAIT_AFTER_LOAD_MS) {
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve({ errors: [], skipped: true, timedOut: false });
  }
  return new Promise((resolve, reject) => {
    const reqId = 'sh_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const errors = [];
    const seen = new Set();
    let settled = false;
    let loadTimer = null;
    let hardTimer = null;
    let frame = null;

    const cleanup = () => {
      if (loadTimer) { clearTimeout(loadTimer); loadTimer = null; }
      if (hardTimer) { clearTimeout(hardTimer); hardTimer = null; }
      window.removeEventListener('message', onMsg);
      if (signal && onAbort) signal.removeEventListener('abort', onAbort);
      if (frame && frame.parentNode) {
        try { frame.parentNode.removeChild(frame); } catch (_) {}
      }
      frame = null;
    };

    const finish = (timedOut = false) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ errors, skipped: false, timedOut });
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const abortErr = new Error('تم إيقاف التوليد');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };

    const onMsg = (ev) => {
      const d = ev && ev.data;
      if (!d || d.reqId !== reqId) return;
      if (d.type === 'AF_SELFHEAL_ERR') {
        const entry = {
          msg: String(d.msg || 'Runtime Error'),
          line: d.line || 0,
          col: d.col || 0,
          source: String(d.source || ''),
          stack: String(d.stack || '')
        };
        if (isIgnorableSelfHealError(entry)) return;
        const key = entry.msg + ':' + entry.line;
        if (!seen.has(key)) {
          seen.add(key);
          errors.push(entry);
        }
      } else if (d.type === 'AF_SELFHEAL_LOADED') {
        if (!loadTimer && !settled) {
          loadTimer = setTimeout(() => finish(false), waitAfterLoadMs);
        }
      }
    };

    if (signal && signal.aborted) {
      onAbort();
      return;
    }

    window.addEventListener('message', onMsg);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    try {
      frame = document.createElement('iframe');
      frame.setAttribute('data-af-selfheal-frame', '1');
      frame.setAttribute('aria-hidden', 'true');
      frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-same-origin');
      frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:-9999px;top:-9999px;';
      frame.onload = () => {
        if (!loadTimer && !settled) {
          loadTimer = setTimeout(() => finish(false), waitAfterLoadMs);
        }
      };
      frame.srcdoc = injectSilentProbe(bundleHtml, reqId);
      document.body.appendChild(frame);
      hardTimer = setTimeout(() => finish(true), SELFHEAL_HARD_TIMEOUT_MS);
    } catch (e) {
      settled = true;
      cleanup();
      resolve({ errors: [], skipped: true, timedOut: false, probeError: e.message });
    }
  });
}

async function runSilentSelfHealLoop(apiKey, tempProject, opts = {}) {
  const maxAttempts = typeof opts.maxAttempts === 'number' ? opts.maxAttempts : SELFHEAL_MAX_ATTEMPTS;
  const signal = opts.signal || null;
  const report = {
    checked: true,
    attempts: 0,
    fixed: false,
    initialErrors: [],
    remainingErrors: []
  };

  if (!tempProject || !tempProject.files) {
    report.checked = false;
    return report;
  }

  // First silent runtime probe in isolated background iframe
  let probe = await probeBundleInHiddenIframe(compileProjectBundle(tempProject), signal);
  if (probe.skipped) {
    report.checked = false;
    logDiag('[Self-Heal] تم تخطي الفحص الصامت بالخلفية (بيئة iframe غير متاحة).');
    return report;
  }

  if (!probe.errors.length) {
    logDiag('✓ [Self-Heal] الفحص الصامت بالخلفية نجح بدون أي أخطاء وقت التشغيل.');
    return report;
  }

  report.initialErrors = probe.errors.slice(0, 8);
  report.remainingErrors = probe.errors.slice(0, 8);

  if (!hasAnyAiKey()) {
    logDiag('[Self-Heal] تم اكتشاف ' + probe.errors.length + ' خطأ لكن لا يوجد مفتاح AI للإصلاح التلقائي.');
    return report;
  }

  logDiag('[Self-Heal] اكتشف الفحص الصامت ' + probe.errors.length + ' خطأ: ' + probe.errors.map(e => e.msg).slice(0, 3).join(' | ') + ' — بدء حلقة الإصلاح الذاتي...');

  const prevBusy = autoHealBusy;
  autoHealBusy = true;
  try {
    let currentErrors = probe.errors.slice(0, 8);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (signal && signal.aborted) {
        const abortErr = new Error('تم إيقاف التوليد');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      report.attempts = attempt;
      if (opts.onProgress) opts.onProgress(attempt, maxAttempts, currentErrors);
      logDiag('[Self-Heal] محاولة إصلاح ' + attempt + '/' + maxAttempts + ' لعدد ' + currentErrors.length + ' خطأ...');

      const errSummary = currentErrors.map((e, i) =>
        (i + 1) + '. [ERROR]' + (e.line ? ' Line ' + e.line : '') + ': ' + e.msg +
        (e.stack ? '\n   Stack: ' + e.stack.split('\n').slice(0, 3).join(' | ') : '')
      ).join('\n');

      const bundle = compileProjectBundle(tempProject);
      const snapshotFiles = Object.assign({}, tempProject.files);
      const snapshotCode = tempProject.code;
      const ctxSummary = buildProjectContextSummary(tempProject);
      const prompt = ctxSummary +
        '\n\nتم تشغيل هذا التطبيق تلقائياً في بيئة معاينة معزولة (iframe) فظهرت أخطاء وقت التشغيل التالية:\n' +
        errSummary +
        '\n\nالكود الحالي:\n' + bundle +
        '\n\nالمطلوب: أصلح كل هذه الأخطاء بدقة وجذرياً بدون حذف أو تبسيط أو تعطيل أي ميزة أو شاشة أو زر أو دالة أو معرّف DOM، وبدون تعليقات اختصار مثل // TODO أو alert/prompt/confirm. أعد ملف HTML الكامل فقط (من <!DOCTYPE html> إلى </html>) بدون أي شرح.';

      let fixed = '';
      try {
        fixed = await callGemini(apiKey, prompt, {
          signal,
          onModel: opts.onModel
        });
      } catch (aiErr) {
        if (aiErr && aiErr.name === 'AbortError') throw aiErr;
        logDiag('[Self-Heal] توقفت المحاولة ' + attempt + '/' + maxAttempts + ': ' + aiErr.message);
        tempProject.files = snapshotFiles;
        tempProject.code = snapshotCode;
        break;
      }

      if (!fixed || !/<html/i.test(fixed)) {
        logDiag('[Self-Heal] أعاد الذكاء الاصطناعي مخرجاً غير صالح في المحاولة ' + attempt + '/' + maxAttempts + ' — الإبقاء على النسخة السابقة.');
        tempProject.files = snapshotFiles;
        tempProject.code = snapshotCode;
        break;
      }

      // تنظيف مخرجات HTML قبل المزامنة
      const sanitized = sanitizeHtmlOutput(fixed);
      if (!sanitized) {
        logDiag('[Self-Heal] فشل التنظيف في المحاولة ' + attempt + '/' + maxAttempts + ' — الإبقاء على النسخة السابقة.');
        tempProject.files = snapshotFiles;
        tempProject.code = snapshotCode;
        break;
      }

      syncProjectFromBundle(tempProject, sanitized);
      probe = await probeBundleInHiddenIframe(compileProjectBundle(tempProject), signal);
      currentErrors = probe.errors.slice(0, 8);
      report.remainingErrors = currentErrors;

      if (!currentErrors.length) {
        report.fixed = true;
        logDiag('✓ [Self-Heal] نجح الإصلاح الذاتي الصامت في المحاولة ' + attempt + '/' + maxAttempts + ' — التطبيق الآن نظيف من الأخطاء!');
        break;
      } else {
        logDiag('[Self-Heal] بعد المحاولة ' + attempt + '/' + maxAttempts + ' بقي ' + currentErrors.length + ' خطأ: ' + currentErrors.map(e => e.msg).slice(0, 2).join(' | '));
      }
    }

    if (!report.fixed && report.remainingErrors.length) {
      logDiag('⚠️ [Self-Heal] انتهت المحاولات (' + report.attempts + '/' + maxAttempts + ') وبقي ' + report.remainingErrors.length + ' خطأ للمراجعة في تبويب Console.');
    }
  } finally {
    autoHealBusy = prevBusy;
  }
  return report;
}