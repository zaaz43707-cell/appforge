// === معمارية المشاريع متعددة الملفات (Multi-file Projects + Files Explorer) ===
function getLastInlineScriptMatch(html) {
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, last = null;
  while ((m = re.exec(html || '')) !== null) last = { full: m[0], body: m[1], index: m.index, len: m[0].length };
  return last;
}
function splitParts(html) {
  const cssM = (html || '').match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  const jsM = getLastInlineScriptMatch(html);
  return { html: html || '', css: cssM ? cssM[1].trim() : '', js: jsM ? jsM.body.trim() : '' };
}
function escapeRegex(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function stripInjectedScripts(html) {
  return String(html || '')
    .replace(/<script\s+data-af-debug-bridge="1"[\s\S]*?<\/script>/gi, '')
    .replace(/<script\s+data-af-selfheal-probe="1"[\s\S]*?<\/script>/gi, '')
    .replace(/<script\s+data-af-native-bridge="1"[\s\S]*?<\/script>/gi, '')
    .replace(/<script\s+data-af-eco-bridge="1"[\s\S]*?<\/script>/gi, '')
    .replace(/<script\s+data-af-gold-guard="1"[\s\S]*?<\/script>/gi, '')
    .replace(/<!-- APPFORGE_RUNTIME_START -->[\s\S]*?<!-- APPFORGE_RUNTIME_END -->/g, '');
}
function splitHtmlIntoFiles(rawHtml) {
  let html = stripInjectedScripts(rawHtml).trim();
  const cssChunks = [];
  let replacedCss = false;
  html = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (m, body) => {
    const trimmed = String(body || '').trim();
    if (trimmed) cssChunks.push(trimmed);
    if (!replacedCss) {
      replacedCss = true;
      return '<link rel="stylesheet" href="style.css">';
    }
    return '';
  });
  const styleCss = cssChunks.join('\n\n').trim();
  if (!replacedCss && !/<link[^>]*href=["'](?:\.\/)?style\.css["'][^>]*>/i.test(html)) {
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, () => '  <link rel="stylesheet" href="style.css">\n</head>');
  }

  let appJs = '';
  const lastJs = getLastInlineScriptMatch(html);
  if (lastJs) {
    appJs = String(lastJs.body || '').trim();
    html = html.slice(0, lastJs.index) + '<script src="app.js"><\/script>' + html.slice(lastJs.index + lastJs.len);
  } else if (!/<script[^>]*src=["'](?:\.\/)?app\.js["'][^>]*>/i.test(html)) {
    if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, () => '  <script src="app.js"><\/script>\n</body>');
  }

  return {
    'index.html': html || '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="style.css"></head><body><script src="app.js"><\/script></body></html>',
    'style.css': styleCss,
    'app.js': appJs
  };
}
function ensureProjectFiles(project) {
  if (!project) return null;
  if (!project.files || typeof project.files !== 'object' || !project.files['index.html']) {
    project.files = splitHtmlIntoFiles(project.code || '');
  }
  if (typeof project.files['style.css'] !== 'string') project.files['style.css'] = '';
  if (typeof project.files['app.js'] !== 'string') project.files['app.js'] = '';
  return project.files;
}
function syncProjectFromBundle(project, fullHtml) {
  if (!project) return;
  const existing = (project.files && typeof project.files === 'object') ? project.files : {};
  const preservedExtras = {};
  let cleanedHtml = String(fullHtml || '');
  Object.keys(existing).forEach(k => {
    if (k !== 'index.html' && k !== 'style.css' && k !== 'app.js') {
      preservedExtras[k] = existing[k];
      const safeAttr = escapeRegex(escapeHtml(k));
      const styleRe = new RegExp('<style\\s+data-file="' + safeAttr + '"[^>]*>[\\s\\S]*?<\\/style>\\n?', 'gi');
      const scriptRe = new RegExp('<script\\s+data-file="' + safeAttr + '"[^>]*>[\\s\\S]*?<\\/script>\\n?', 'gi');
      cleanedHtml = cleanedHtml.replace(styleRe, '').replace(scriptRe, '');
    }
  });
  const fresh = splitHtmlIntoFiles(cleanedHtml);
  project.files = Object.assign(fresh, preservedExtras);
  project.code = compileProjectBundle(project);
}
function compileProjectBundle(project) {
  if (!project) return '';
  const files = ensureProjectFiles(project);
  let html = String(files['index.html'] || project.code || '');
  const names = Object.keys(files);
  const cssFiles = names.filter(n => n.toLowerCase().endsWith('.css'));
  const jsFiles = names.filter(n => n.toLowerCase().endsWith('.js'));

  const inlinedCss = new Set();
  cssFiles.forEach(name => {
    const content = String(files[name] || '');
    const re = new RegExp('<link[^>]*href=["\'](?:\\.\\/)?' + escapeRegex(name) + '["\'][^>]*>', 'gi');
    if (re.test(html)) {
      re.lastIndex = 0;
      html = html.replace(re, () => content.trim() ? ('<style data-file="' + escapeHtml(name) + '">\n' + content + '\n</style>') : '');
      inlinedCss.add(name);
    }
  });
  const extraCss = cssFiles.filter(n => !inlinedCss.has(n) && String(files[n] || '').trim());
  if (extraCss.length && /<\/head>/i.test(html)) {
    const cssBlock = extraCss.map(n => '<style data-file="' + escapeHtml(n) + '">\n' + files[n] + '\n</style>').join('\n');
    html = html.replace(/<\/head>/i, () => cssBlock + '\n</head>');
  }

  const inlinedJs = new Set();
  jsFiles.forEach(name => {
    const content = String(files[name] || '');
    const re = new RegExp('<script[^>]*src=["\'](?:\\.\\/)?' + escapeRegex(name) + '["\'][^>]*>\\s*<\\/script>', 'gi');
    if (re.test(html)) {
      re.lastIndex = 0;
      html = html.replace(re, () => content.trim() ? ('<script data-file="' + escapeHtml(name) + '">\n' + content + '\n<\/script>') : '');
      inlinedJs.add(name);
    }
  });
  // Insert unlinked extra JS helpers before app.js (or before </body>)
  const extraHelperJs = jsFiles.filter(n => n !== 'app.js' && !inlinedJs.has(n) && String(files[n] || '').trim());
  const extraAppJs = (jsFiles.includes('app.js') && !inlinedJs.has('app.js') && String(files['app.js'] || '').trim()) ? ['app.js'] : [];
  const allExtraJs = extraHelperJs.concat(extraAppJs);
  if (allExtraJs.length) {
    const jsBlock = allExtraJs.map(n => '<script data-file="' + escapeHtml(n) + '">\n' + files[n] + '\n<\/script>').join('\n');
    if (/<script\s+data-file="app\.js"/i.test(html)) {
      html = html.replace(/<script\s+data-file="app\.js"/i, () => jsBlock + '\n<script data-file="app.js"');
    } else if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, () => jsBlock + '\n</body>');
    } else {
      html += '\n' + jsBlock;
    }
  }
  return html;
}
function getFileIcon(name) {
  const n = String(name || '').toLowerCase();
  if (n.endsWith('.html') || n.endsWith('.htm')) return '🌐';
  if (n.endsWith('.css')) return '🎨';
  if (n.endsWith('.js') || n.endsWith('.mjs')) return '⚡';
  if (n.endsWith('.json')) return '🧾';
  if (n.endsWith('.sql')) return '🗄️';
  if (n.endsWith('.md') || n.endsWith('.txt')) return '📝';
  return '📄';
}
function isValidProjectFileName(name) {
  return /^[a-zA-Z0-9._-]{1,48}$/.test(name) && !name.includes('..') && !name.startsWith('.');
}
function normalizeCodeTab(tab) {
  if (tab === 'html') return 'bundle';
  if (tab === 'css') return 'style.css';
  if (tab === 'js') return 'app.js';
  return tab || 'index.html';
}
function updateCodeBreadcrumb() {
  const bc = document.getElementById('codeFileBreadcrumb');
  if (!bc) return;
  if (activeCodeTab === 'bundle') bc.textContent = '📦 bundle (HTML + CSS + JS مدمج)';
  else bc.textContent = getFileIcon(activeCodeTab) + ' ' + activeCodeTab;
}
function renderFilesExplorer() {
  const list = document.getElementById('filesExplorerList');
  if (!list) return;
  if (!activeProject) {
    list.innerHTML = '<div class="dbg-empty">افتح مشروعاً أولاً لعرض ملفاته.</div>';
    return;
  }
  const files = ensureProjectFiles(activeProject);
  const coreOrder = ['index.html', 'style.css', 'app.js'];
  const keys = Object.keys(files).sort((a, b) => {
    const ia = coreOrder.indexOf(a), ib = coreOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
  list.innerHTML = keys.map(name => {
    const content = String(files[name] || '');
    const lines = content ? content.split('\n').length : 0;
    const kb = (new Blob([content]).size / 1024).toFixed(1);
    const isActive = activeCodeTab === name;
    const isCore = name === 'index.html';
    const safeName = escapeHtml(name);
    return '<div class="fx-item' + (isActive ? ' active' : '') + '" data-fname="' + safeName + '" onclick="openProjectFile(this.dataset.fname)">'
      + '<div class="fx-info"><span class="fx-ico">' + getFileIcon(name) + '</span>'
      + '<div class="fx-name-wrap"><div class="fx-name">' + safeName + '</div>'
      + '<div class="fx-meta">' + lines + ' سطر · ' + kb + ' KB' + (coreOrder.includes(name) ? ' · أساسي' : '') + '</div></div></div>'
      + '<div class="fx-actions" onclick="event.stopPropagation()">'
      + '<button type="button" class="btn btn-ghost btn-sm" style="width:auto;min-height:30px;padding:3px 8px;" data-fname="' + safeName + '" onclick="openProjectFile(this.dataset.fname)" title="فتح وتعديل">✏️</button>'
      + (!isCore ? '<button type="button" class="btn btn-ghost btn-sm" style="width:auto;min-height:30px;padding:3px 8px;" data-fname="' + safeName + '" onclick="promptRenameProjectFile(this.dataset.fname)" title="إعادة تسمية">🏷️</button>'
      + '<button type="button" class="btn btn-danger btn-sm" style="width:auto;min-height:30px;padding:3px 8px;" data-fname="' + safeName + '" onclick="promptDeleteProjectFile(this.dataset.fname)" title="حذف">🗑️</button>' : '')
      + '</div></div>';
  }).join('');
}
function openProjectFile(name) {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const files = ensureProjectFiles(activeProject);
  if (!(name in files)) return toast('الملف غير موجود');
  applyEditorToProject();
  activeCodeTab = name;
  findCursor = 0;
  document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === name));
  document.getElementById('codeEditor').value = files[name];
  updateCodeBreadcrumb();
  updateCodeStats();
  switchSub('code');
}
function promptCreateProjectFile() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  openAppModal({
    title: '➕ إنشاء ملف جديد داخل المشروع',
    desc: 'أدخل اسم الملف مع الامتداد (مثال: utils.js أو theme.css أو data.json):',
    inputValue: '',
    inputPlaceholder: 'utils.js',
    confirmText: 'إنشاء وفتح',
    onConfirm: async (val) => {
      const name = (val || '').trim();
      if (!isValidProjectFileName(name)) return toast('اسم ملف غير صالح (استخدم حروف إنجليزية وأرقام ونقطة/شرطة فقط)');
      const files = ensureProjectFiles(activeProject);
      if (name in files) return toast('هذا الملف موجود مسبقاً');
      files[name] = name.endsWith('.css') ? '/* ' + name + ' */\n' : (name.endsWith('.js') ? '// ' + name + '\n' : (name.endsWith('.json') ? '{}\n' : ''));
      activeProject.code = compileProjectBundle(activeProject);
      activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
      await idbPut('projects', activeProject);
      renderFilesExplorer();
      openProjectFile(name);
      toast('تم إنشاء الملف ' + name + ' ✓');
    }
  });
}
function promptRenameProjectFile(oldName) {
  if (!activeProject || oldName === 'index.html') return;
  openAppModal({
    title: '🏷️ إعادة تسمية الملف',
    desc: 'الاسم الحالي: ' + oldName,
    inputValue: oldName,
    inputPlaceholder: oldName,
    confirmText: 'حفظ الاسم',
    onConfirm: async (val) => {
      const newName = (val || '').trim();
      if (!newName || newName === oldName) return;
      if (!isValidProjectFileName(newName)) return toast('اسم ملف غير صالح');
      const files = ensureProjectFiles(activeProject);
      if (newName in files) return toast('يوجد ملف بنفس هذا الاسم');
      files[newName] = files[oldName];
      delete files[oldName];
      if (files['index.html']) {
        files['index.html'] = files['index.html']
          .replace(new RegExp('href=(["\'])(?:\\.\\/)?' + escapeRegex(oldName) + '\\1', 'gi'), 'href=$1' + newName + '$1')
          .replace(new RegExp('src=(["\'])(?:\\.\\/)?' + escapeRegex(oldName) + '\\1', 'gi'), 'src=$1' + newName + '$1');
      }
      if (activeCodeTab === oldName) activeCodeTab = newName;
      activeProject.code = compileProjectBundle(activeProject);
      activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
      await idbPut('projects', activeProject);
      renderFilesExplorer();
      updateCodeBreadcrumb();
      toast('تمت إعادة التسمية إلى ' + newName + ' ✓');
    }
  });
}
function promptDeleteProjectFile(name) {
  if (!activeProject || name === 'index.html') return toast('لا يمكن حذف index.html');
  openAppModal({
    title: '🗑️ حذف الملف',
    desc: 'هل أنت متأكد من حذف الملف "' + name + '" من المشروع؟',
    confirmText: 'نعم، احذف',
    confirmClass: 'btn-danger',
    onConfirm: async () => {
      const files = ensureProjectFiles(activeProject);
      delete files[name];
      if (activeCodeTab === name) {
        activeCodeTab = 'index.html';
        document.getElementById('codeEditor').value = files['index.html'] || '';
        updateCodeBreadcrumb();
      }
      activeProject.code = compileProjectBundle(activeProject);
      activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
      await idbPut('projects', activeProject);
      document.getElementById('previewFrame').srcdoc = getPreviewSrcdoc(activeProject);
      renderFilesExplorer();
      toast('تم حذف ' + name);
    }
  });
}
async function resplitActiveProject() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  pushHistory(activeProject.code, 'قبل إعادة فصل الملفات');
  const sourceHtml = (activeCodeTab === 'bundle') ? document.getElementById('codeEditor').value : compileProjectBundle(activeProject);
  syncProjectFromBundle(activeProject, sourceHtml);
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  activeCodeTab = 'index.html';
  document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === 'index.html'));
  document.getElementById('codeEditor').value = activeProject.files['index.html'];
  updateCodeBreadcrumb();
  updateCodeStats();
  renderFilesExplorer();
  toast('تم فصل الملفات إلى index.html و style.css و app.js ✓');
}
function switchCodeFile(tab) {
  if (!activeProject) return;
  const target = normalizeCodeTab(tab);
  applyEditorToProject();
  const files = ensureProjectFiles(activeProject);
  activeCodeTab = target;
  findCursor = 0;
  document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === target));
  if (target === 'bundle') {
    document.getElementById('codeEditor').value = compileProjectBundle(activeProject);
  } else {
    document.getElementById('codeEditor').value = files[target] || '';
  }
  updateCodeBreadcrumb();
  updateCodeStats();
}
function applyEditorToProject() {
  if (!activeProject) return;
  const val = document.getElementById('codeEditor').value;
  const files = ensureProjectFiles(activeProject);
  if (activeCodeTab === 'bundle' || activeCodeTab === 'html') {
    syncProjectFromBundle(activeProject, val);
  } else if (activeCodeTab === 'css') {
    files['style.css'] = val;
    activeProject.code = compileProjectBundle(activeProject);
  } else if (activeCodeTab === 'js') {
    files['app.js'] = val;
    activeProject.code = compileProjectBundle(activeProject);
  } else {
    files[activeCodeTab] = val;
    activeProject.code = compileProjectBundle(activeProject);
  }
}

// === نقاط الاستعادة (آخر 5 نسخ) ===
function pushHistory(code, label = 'تعديل') {
  if (!code) return;
  const t = new Date().toLocaleTimeString('en-GB', { hour12: false });
  codeHistory.unshift({ time: t, label, code });
  if (codeHistory.length > 5) codeHistory.pop();
  const cnt = document.getElementById('histCount');
  if (cnt) cnt.textContent = String(codeHistory.length);
  renderHistoryPanel();
}
function toggleHistoryPanel() {
  const p = document.getElementById('historyPanel');
  if (!p) return;
  p.style.display = p.style.display === 'none' ? 'block' : 'none';
  renderHistoryPanel();
}
function renderHistoryPanel() {
  const p = document.getElementById('historyPanel');
  if (!p) return;
  if (!codeHistory.length) {
    p.innerHTML = '<div class="hint">لا توجد نقاط استعادة محفوظة بعد.</div>';
    return;
  }
  p.innerHTML = codeHistory.map((h, i) => '<div class="hist-item"><span>🕒 ' + h.time + ' — ' + escapeHtml(h.label) + '</span><button class="btn btn-warn btn-sm" style="width:auto;" onclick="restoreHistory(' + i + ')">استعادة</button></div>').join('');
}
async function restoreHistory(idx) {
  if (!activeProject || !codeHistory[idx]) return;
  syncProjectFromBundle(activeProject, codeHistory[idx].code);
  activeCodeTab = 'index.html';
  document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === 'index.html'));
  document.getElementById('codeEditor').value = activeProject.files['index.html'] || '';
  updateCodeBreadcrumb();
  await saveCodeChanges(true);
  toast('تمت استعادة النسخة السابقة ↩️');
}

// === البحث والاستبدال داخل محرر الكود ===
function findInCode() {
  const q = document.getElementById('findInp').value;
  const ed = document.getElementById('codeEditor');
  if (!q) return toast('اكتب كلمة للبحث');
  const text = ed.value;
  let pos = text.indexOf(q, findCursor);
  if (pos === -1) pos = text.indexOf(q, 0);
  if (pos === -1) return toast('لم يتم العثور على الكلمة');
  ed.focus();
  ed.setSelectionRange(pos, pos + q.length);
  findCursor = pos + q.length;
}
function replaceAllInCode() {
  const q = document.getElementById('findInp').value;
  const rep = document.getElementById('replaceInp').value;
  const ed = document.getElementById('codeEditor');
  if (!q) return toast('اكتب كلمة للبحث والاستبدال');
  const parts = ed.value.split(q);
  if (parts.length <= 1) return toast('لم يتم العثور على الكلمة');
  pushHistory(activeProject ? activeProject.code : ed.value, 'استبدال "' + q + '"');
  ed.value = parts.join(rep);
  updateCodeStats();
  toast('تم استبدال ' + (parts.length - 1) + ' موضع ✓');
}

// === فاحص الأمان وإحصائيات الكود ===
function updateCodeStats() {
  const code = document.getElementById('codeEditor').value || '';
  const lines = code ? code.split('\n').length : 0;
  const kb = (new Blob([code]).size / 1024).toFixed(1);
  document.getElementById('codeStats').textContent = lines + ' سطر · ' + kb + ' KB';
  const secEl = document.getElementById('secStatus');
  if (/eval\s*\(/i.test(code)) {
    secEl.textContent = '⚠️ تنبيه: استخدام eval';
    secEl.style.color = '#f59e0b';
  } else {
    secEl.textContent = '🛡️ الفحص: سليم';
    secEl.style.color = '#10b981';
  }
}
