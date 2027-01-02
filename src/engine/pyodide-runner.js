// === بيئة تشغيل Python داخل المتصفح عبر Pyodide / WebAssembly (Lazy Loading — Phase 7) ===
const PYODIDE_CDN_VERSION = '0.27.3';
const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v' + PYODIDE_CDN_VERSION + '/full/';
const PYODIDE_SCRIPT_URL = PYODIDE_INDEX_URL + 'pyodide.js';

let pyodideInstance = null;
let pyodideLoadPromise = null;
let pyodideRunning = false;
let pyodideBootCrashed = false;

const PY_DEFAULT_SAMPLE = [
  '# تجربة سريعة لـ Python داخل المتصفح (Pyodide WebAssembly)',
  'import sys, math, datetime',
  '',
  'print("مرحباً من Python داخل AppForge! 🐍")',
  'print("الإصدار:", sys.version.split()[0])',
  'print("الوقت الحالي:", datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"))',
  '',
  'nums = [12, 25, 38, 49, 64]',
  'total = sum(nums)',
  'avg = total / len(nums)',
  'print(f"الأرقام: {nums} | المجموع: {total} | المتوسط: {avg:.2f}")',
  '',
  '{"status": "ok", "sqrt_total": round(math.sqrt(total), 3)}'
].join('\n');

function setPyStatus(text, tone = '') {
  const badge = document.getElementById('pyStatusBadge');
  if (!badge) return;
  badge.textContent = text;
  badge.classList.remove('py-ready', 'py-busy', 'py-err');
  if (tone) badge.classList.add('py-' + tone);
}

function appendPyOutput(text, kind = 'log') {
  const box = document.getElementById('pyOutputBox');
  if (!box) return;
  if (box.dataset.empty === '1') {
    box.innerHTML = '';
    box.dataset.empty = '0';
  }
  const line = document.createElement('div');
  line.className = 'py-line py-line-' + kind;
  line.textContent = String(text);
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}

function clearPythonOutput() {
  const box = document.getElementById('pyOutputBox');
  if (!box) return;
  box.innerHTML = '<div class="py-line py-line-muted">لا توجد مخرجات بعد — اضغط «▶️ تشغيل Python».</div>';
  box.dataset.empty = '1';
}

function initPythonPanel() {
  const ed = document.getElementById('pyCodeInput');
  if (ed && !ed.value.trim()) {
    ed.value = PY_DEFAULT_SAMPLE;
  }
  if (pyodideInstance) {
    setPyStatus('جاهز ● (Pyodide ' + PYODIDE_CDN_VERSION + ')', 'ready');
  } else if (pyodideLoadPromise) {
    setPyStatus('جارٍ التحميل...', 'busy');
  } else {
    setPyStatus('غير محمّل (Lazy Load)');
  }
}

function loadPythonSample() {
  const ed = document.getElementById('pyCodeInput');
  if (!ed) return;
  ed.value = PY_DEFAULT_SAMPLE;
  toast('تم تحميل مثال Python تجريبي ✓');
}

function loadProjectPythonIntoRunner() {
  const ed = document.getElementById('pyCodeInput');
  if (!ed) return;
  if (activeProject && activeProject.files && activeProject.files['main.py']) {
    ed.value = activeProject.files['main.py'];
    toast('تم تحميل main.py من ملفات المشروع ✓');
    return;
  }
  const appName = (activeProject && activeProject.name) ? activeProject.name : 'AppForge App';
  const fileList = activeProject ? Object.keys(ensureProjectFiles(activeProject)) : ['index.html'];
  ed.value = [
    '# سكربت اختبار مرتبط بمشروعك الحالي',
    'project_name = ' + JSON.stringify(appName),
    'files = ' + JSON.stringify(fileList),
    '',
    'print(f"فحص مشروع: {project_name}")',
    'print(f"عدد الملفات: {len(files)}")',
    'for idx, name in enumerate(files, 1):',
    '    print(f"  {idx}. {name}")',
    '',
    '# يمكنك لصق أي كود Python هنا أو تجربة منطق الحسابات/البيانات',
    '{"project": project_name, "files_count": len(files)}'
  ].join('\n');
  toast('تم تجهيز سكربت اختبار للمشروع الحالي ✓');
}

async function copyPythonCode() {
  const ed = document.getElementById('pyCodeInput');
  if (!ed) return;
  try {
    await navigator.clipboard.writeText(ed.value);
    toast('تم نسخ كود Python ✓');
  } catch (_) {
    ed.select();
    document.execCommand('copy');
    toast('تم النسخ ✓');
  }
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-af-pyodide-loader="1"]');
    if (existing) {
      if (typeof window.loadPyodide === 'function') return resolve();
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        if (existing.parentNode) existing.parentNode.removeChild(existing);
        reject(new Error('تعذّر تحميل سكربت Pyodide من الشبكة'));
      }, { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.setAttribute('data-af-pyodide-loader', '1');
    s.onload = () => resolve();
    s.onerror = () => {
      if (s.parentNode) s.parentNode.removeChild(s);
      reject(new Error('تعذّر تحميل Pyodide (تحقق من الاتصال بالإنترنت أو حجب jsdelivr)'));
    };
    document.head.appendChild(s);
  });
}

async function ensurePyodideLoaded() {
  if (pyodideInstance) return pyodideInstance;
  if (pyodideLoadPromise) return pyodideLoadPromise;
  if (pyodideBootCrashed) {
    throw new Error('توقفت بيئة Python WebAssembly سابقاً (exit(1)) — أعد تحميل الصفحة (أو امسح كاش التطبيق) ثم أعد المحاولة.');
  }

  const bootErrors = [];
  pyodideLoadPromise = (async () => {
    setPyStatus('⏳ جارٍ تحميل Pyodide...', 'busy');
    appendPyOutput('⏳ تحميل بيئة Python WebAssembly عند الطلب (المرة الأولى فقط)...', 'info');
    if (typeof window.loadPyodide !== 'function') {
      await loadScriptOnce(PYODIDE_SCRIPT_URL);
    }
    if (typeof window.loadPyodide !== 'function') {
      throw new Error('لم تتوفر الدالة loadPyodide بعد تحميل السكربت');
    }
    const py = await window.loadPyodide({
      indexURL: PYODIDE_INDEX_URL,
      stdout: (line) => {
        if (line && String(line).trim()) bootErrors.push(String(line));
      },
      stderr: (line) => {
        if (line && String(line).trim()) {
          bootErrors.push(String(line));
          appendPyOutput(String(line), 'err');
        }
      }
    });
    pyodideInstance = py;
    setPyStatus('جاهز ● (Pyodide ' + PYODIDE_CDN_VERSION + ')', 'ready');
    appendPyOutput('✓ تم تحميل Pyodide بنجاح — جاهز للتشغيل الفوري بدون إنترنت إضافي.', 'ok');
    logDiag('[Pyodide] Loaded WebAssembly Python runtime v' + PYODIDE_CDN_VERSION);
    return py;
  })().catch((err) => {
    pyodideLoadPromise = null;
    const rawMsg = err && err.message ? err.message : String(err);
    const isFatalExit = /Program terminated with exit\(|ExitStatus|RuntimeError:.*out of bounds/i.test(rawMsg);
    if (isFatalExit) {
      pyodideBootCrashed = true;
      try { delete window.__pyodide_module; } catch (_) {}
      setPyStatus('تعطل WebAssembly — أعد تحميل الصفحة', 'err');
      const tail = bootErrors.length ? ('\nتفاصيل الإقلاع:\n' + bootErrors.slice(-6).join('\n')) : '';
      throw new Error(rawMsg + tail + '\n💡 أعد تحميل الصفحة أو امسح كاش التطبيق ثم أعد المحاولة (قد تكون حالة WebAssembly السابقة أو كاش Service Worker تالفاً).');
    }
    setPyStatus('فشل التحميل', 'err');
    throw err;
  });

  return pyodideLoadPromise;
}

async function preloadPyodide() {
  try {
    await ensurePyodideLoaded();
    toast('✓ بيئة Pyodide جاهزة لتشغيل Python');
  } catch (e) {
    appendPyOutput('❌ ' + (e.message || e), 'err');
    toast('فشل تحميل Pyodide: ' + (e.message || e));
  }
}

async function runPythonInBrowser() {
  if (pyodideRunning) return toast('يوجد سكربت Python قيد التشغيل حالياً...');
  const ed = document.getElementById('pyCodeInput');
  const code = ed ? ed.value : '';
  if (!code.trim()) return toast('اكتب كود Python أولاً');

  const btn = document.getElementById('btnRunPy');
  pyodideRunning = true;
  if (btn) btn.disabled = true;
  clearPythonOutput();

  const startedAt = performance.now();
  try {
    const py = await ensurePyodideLoaded();
    setPyStatus('⚙️ جارٍ التشغيل...', 'busy');

    let hasOutput = false;
    if (typeof py.setStdout === 'function') {
      py.setStdout({ batched: (msg) => { hasOutput = true; appendPyOutput(msg, 'out'); } });
    }
    if (typeof py.setStderr === 'function') {
      py.setStderr({ batched: (msg) => { hasOutput = true; appendPyOutput(msg, 'err'); } });
    }

    let result;
    if (typeof py.setStdout === 'function') {
      result = await py.runPythonAsync(code);
    } else {
      // Fallback stdout/stderr capture for minimal Pyodide builds
      const wrapped = 'import sys, io\n_af_out = io.StringIO()\n_af_err = io.StringIO()\n_af_old_o, _af_old_e = sys.stdout, sys.stderr\nsys.stdout, sys.stderr = _af_out, _af_err\ntry:\n    exec(' + JSON.stringify(code) + ', {})\nfinally:\n    sys.stdout, sys.stderr = _af_old_o, _af_old_e\n(_af_out.getvalue(), _af_err.getvalue())';
      const pair = await py.runPythonAsync(wrapped);
      const outTxt = pair && pair[0] ? String(pair[0]) : '';
      const errTxt = pair && pair[1] ? String(pair[1]) : '';
      if (outTxt.trim()) { hasOutput = true; appendPyOutput(outTxt.replace(/\n$/, ''), 'out'); }
      if (errTxt.trim()) { hasOutput = true; appendPyOutput(errTxt.replace(/\n$/, ''), 'err'); }
    }

    const elapsed = Math.round(performance.now() - startedAt);
    if (result !== undefined && result !== null) {
      hasOutput = true;
      appendPyOutput('↩ الناتج: ' + String(result), 'ok');
    }
    if (!hasOutput) {
      appendPyOutput('(انتهى التنفيذ بدون طباعة مخرجات)', 'muted');
    }
    appendPyOutput('⏱ اكتمل في ' + elapsed + 'ms', 'info');
    setPyStatus('جاهز ● (' + elapsed + 'ms)', 'ready');
    logDiag('[Pyodide] Script executed in ' + elapsed + 'ms');
  } catch (e) {
    const elapsed = Math.round(performance.now() - startedAt);
    appendPyOutput('❌ خطأ Python:\n' + (e && e.message ? e.message : String(e)), 'err');
    appendPyOutput('⏱ توقف بعد ' + elapsed + 'ms', 'muted');
    setPyStatus('خطأ في التشغيل', 'err');
    logDiag('[Pyodide] Error: ' + (e && e.message ? e.message.split('\n').slice(-1)[0] : String(e)));
  } finally {
    pyodideRunning = false;
    if (btn) btn.disabled = false;
  }
}
