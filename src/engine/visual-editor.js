// === حالة ودوال المحرر المرئي الحي (Phase 3) ===
let visualEditMode = false;
let visualHasSelection = false;
let visualOffsetX = 0;
let visualOffsetY = 0;
let visualDirtyCount = 0;
let visualExportPending = null;

function updateVeSaveBadge() {
  const btn = document.getElementById('veSaveBtn');
  if (!btn) return;
  btn.textContent = visualDirtyCount > 0
    ? ('💾 حفظ التعديلات في الكود (' + visualDirtyCount + ')')
    : '💾 حفظ التعديلات في الكود';
}

function markVeDirty() {
  visualDirtyCount++;
  updateVeSaveBadge();
}

function postToPreview(msg) {
  const f = document.getElementById('previewFrame');
  if (f && f.contentWindow) f.contentWindow.postMessage(msg, '*');
}

function resetVisualSelectionUI() {
  visualHasSelection = false;
  visualOffsetX = 0;
  visualOffsetY = 0;
  const badge = document.getElementById('veSelBadge');
  const empty = document.getElementById('veEmptyState');
  const ctrls = document.getElementById('veControls');
  const offVal = document.getElementById('veOffsetVal');
  if (badge) badge.textContent = 'لم يُحدد عنصر';
  if (empty) empty.style.display = '';
  if (ctrls) ctrls.style.display = 'none';
  if (offVal) offVal.textContent = '0, 0';
}

function toggleVisualEditMode(forceState, silent) {
  if (!activeProject && forceState !== false) return toast('افتح مشروعاً أولاً');
  visualEditMode = typeof forceState === 'boolean' ? forceState : !visualEditMode;
  const btn = document.getElementById('btnToggleVisualEdit');
  const panel = document.getElementById('visualEditorPanel');
  if (btn) btn.classList.toggle('active', visualEditMode);
  if (panel) panel.style.display = visualEditMode ? 'block' : 'none';
  if (!visualEditMode) {
    resetVisualSelectionUI();
    visualDirtyCount = 0;
    updateVeSaveBadge();
  }
  postToPreview({ type: 'AF_VE_SET_MODE', enabled: visualEditMode });
  if (!silent) {
    toast(visualEditMode ? '🎨 تم تفعيل التعديل الحي — اضغط على أي عنصر في المعاينة' : 'تم إيقاف وضع التعديل الحي');
  }
}

function handleVeSelectedMessage(d) {
  visualHasSelection = true;
  visualOffsetX = parseInt(d.ox, 10) || 0;
  visualOffsetY = parseInt(d.oy, 10) || 0;
  const badge = document.getElementById('veSelBadge');
  const empty = document.getElementById('veEmptyState');
  const ctrls = document.getElementById('veControls');
  const txtInp = document.getElementById('veTextInput');
  const txtHint = document.getElementById('veTextHint');
  const colPick = document.getElementById('veColorPicker');
  const colHex = document.getElementById('veColorHex');
  const bgPick = document.getElementById('veBgPicker');
  const bgHex = document.getElementById('veBgHex');
  const fsInp = document.getElementById('veFontSize');
  const fsVal = document.getElementById('veFontSizeVal');
  const radInp = document.getElementById('veRadius');
  const radVal = document.getElementById('veRadiusVal');
  const offVal = document.getElementById('veOffsetVal');

  if (badge) badge.textContent = d.label || d.tag || 'element';
  if (empty) empty.style.display = 'none';
  if (ctrls) ctrls.style.display = 'block';
  if (txtInp) {
    txtInp.disabled = !d.textEditable;
    txtInp.value = d.textEditable ? (d.text || '') : '';
    txtInp.placeholder = d.textEditable ? 'اكتب النص الجديد هنا...' : 'اضغط مباشرةً على النص الداخلي';
  }
  if (txtHint) txtHint.textContent = d.textHint || '';
  if (colPick && /^#[0-9a-f]{6}$/i.test(d.color || '')) colPick.value = d.color;
  if (colHex) colHex.value = d.color || '#ffffff';
  if (bgPick && /^#[0-9a-f]{6}$/i.test(d.bg || '')) bgPick.value = d.bg;
  if (bgHex) bgHex.value = d.bg || 'transparent';
  const fs = Math.max(10, Math.min(56, parseInt(d.fontSize, 10) || 14));
  if (fsInp) fsInp.value = String(fs);
  if (fsVal) fsVal.textContent = fs + 'px';
  const rad = Math.max(0, Math.min(40, parseInt(d.borderRadius, 10) || 0));
  if (radInp) radInp.value = String(rad);
  if (radVal) radVal.textContent = rad + 'px';
  if (offVal) offVal.textContent = visualOffsetX + ', ' + visualOffsetY;
}

function veApplyText(val) {
  if (!visualHasSelection) return;
  postToPreview({ type: 'AF_VE_APPLY', prop: 'text', value: val });
  markVeDirty();
}

function veApplyColor(val) {
  if (!visualHasSelection) return;
  const v = String(val || '').trim();
  if (!v) return;
  const pick = document.getElementById('veColorPicker');
  const hex = document.getElementById('veColorHex');
  if (pick && /^#[0-9a-f]{6}$/i.test(v)) pick.value = v;
  if (hex && hex.value !== v) hex.value = v;
  postToPreview({ type: 'AF_VE_APPLY', prop: 'color', value: v });
  markVeDirty();
}

function veApplyBg(val) {
  if (!visualHasSelection) return;
  const v = String(val || '').trim();
  if (!v) return;
  const pick = document.getElementById('veBgPicker');
  const hex = document.getElementById('veBgHex');
  if (pick && /^#[0-9a-f]{6}$/i.test(v)) pick.value = v;
  if (hex && hex.value !== v) hex.value = v;
  postToPreview({ type: 'AF_VE_APPLY', prop: 'backgroundColor', value: v });
  markVeDirty();
}

function veApplyStyleNum(prop, val, unit, labelId) {
  if (!visualHasSelection) return;
  const lbl = document.getElementById(labelId);
  if (lbl) lbl.textContent = val + unit;
  postToPreview({ type: 'AF_VE_APPLY', prop, value: val + unit });
  markVeDirty();
}

function veNudge(dx, dy) {
  if (!visualHasSelection) return;
  visualOffsetX += dx;
  visualOffsetY += dy;
  const offVal = document.getElementById('veOffsetVal');
  if (offVal) offVal.textContent = visualOffsetX + ', ' + visualOffsetY;
  postToPreview({ type: 'AF_VE_APPLY', prop: 'offset', ox: visualOffsetX, oy: visualOffsetY });
  markVeDirty();
}

function veResetOffset() {
  if (!visualHasSelection) return;
  visualOffsetX = 0;
  visualOffsetY = 0;
  const offVal = document.getElementById('veOffsetVal');
  if (offVal) offVal.textContent = '0, 0';
  postToPreview({ type: 'AF_VE_APPLY', prop: 'offset', ox: 0, oy: 0 });
  markVeDirty();
}

function veReorder(dir) {
  if (!visualHasSelection) return;
  postToPreview({ type: 'AF_VE_REORDER', dir });
  markVeDirty();
}

function veDuplicateSelected() {
  if (!visualHasSelection) return toast('حدد عنصراً أولاً من المعاينة');
  postToPreview({ type: 'AF_VE_DUPLICATE' });
  markVeDirty();
  toast('تم نسخ العنصر داخل المعاينة ✓');
}

function veDeleteSelected() {
  if (!visualHasSelection) return toast('حدد عنصراً أولاً من المعاينة');
  postToPreview({ type: 'AF_VE_DELETE' });
  markVeDirty();
}

function mergeBodyIntoHtml(indexHtml, newBodyInner) {
  const src = String(indexHtml || '');
  const bodyMatch = src.match(/(<body[^>]*>)([\s\S]*?)(<\/body>)/i);
  if (!bodyMatch) return src;
  const origBody = bodyMatch[2] || '';
  const origScripts = origBody.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || [];
  const cleanBody = String(newBodyInner || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\s+data-file="[^"]*"[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<!--\s*APPFORGE_RUNTIME_START\s*-->[\s\S]*?<!--\s*APPFORGE_RUNTIME_END\s*-->/g, '')
    .trim();
  const tail = origScripts.length ? ('\n' + origScripts.join('\n') + '\n') : '\n';
  return src.replace(/(<body[^>]*>)[\s\S]*?(<\/body>)/i, (_, openTag, closeTag) => openTag + '\n' + cleanBody + tail + closeTag);
}

function saveVisualEditsToProject() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  if (visualExportPending) return;
  const reqId = 've_' + Date.now();
  const timer = setTimeout(() => {
    if (visualExportPending && visualExportPending.reqId === reqId) {
      visualExportPending = null;
      toast('انتهى وقت استجابة المعاينة — أعد المحاولة');
    }
  }, 4000);
  visualExportPending = { reqId, timer };
  postToPreview({ type: 'AF_VE_EXPORT_BODY', reqId });
}

async function commitVisualBodyExport(d) {
  if (!visualExportPending || d.reqId !== visualExportPending.reqId) return;
  clearTimeout(visualExportPending.timer);
  visualExportPending = null;
  if (d.error) return toast('تعذّر قراءة HTML: ' + d.error);
  if (!activeProject) return;
  ensureProjectFiles(activeProject);
  const currentIdx = activeProject.files['index.html'] || activeProject.code || '';
  if (!/<body[^>]*>[\s\S]*?<\/body>/i.test(currentIdx)) {
    return toast('ملف index.html لا يحتوي على وسم <body> قياسي للحفظ التلقائي');
  }
  pushHistory(compileProjectBundle(activeProject), 'قبل التعديل المرئي');
  await saveProjectSnapshot(activeProject, 'قبل التعديل المرئي');
  activeProject.files['index.html'] = mergeBodyIntoHtml(currentIdx, d.html || '');
  activeProject.code = compileProjectBundle(activeProject);
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  if (activeCodeTab === 'index.html') {
    const ed = document.getElementById('codeEditor');
    if (ed) ed.value = activeProject.files['index.html'];
  }
  visualDirtyCount = 0;
  updateVeSaveBadge();
  updateCodeStats();
  renderFilesExplorer();
  toast('✓ تم حفظ التعديلات المرئية في index.html');
}

(function bindPreviewVeReloadSync() {
  const pf = document.getElementById('previewFrame');
  if (!pf || pf.dataset.veSyncBound) return;
  pf.dataset.veSyncBound = '1';
  pf.addEventListener('load', () => {
    if (visualEditMode) postToPreview({ type: 'AF_VE_SET_MODE', enabled: true });
  });
})();

function getPreviewSrcdoc(project, withVisualEditor = true) {
  if (!project) return '';
  let compiled = compileProjectBundle(project);
  if (typeof buildNativeBridgeScript === 'function') {
    const natBridge = buildNativeBridgeScript();
    if (/<\/head>/i.test(compiled)) compiled = compiled.replace(/<\/head>/i, () => natBridge + '\n</head>');
    else compiled = natBridge + compiled;
  }
  if (project.useEcosystem && typeof buildEcosystemBridgeScript === 'function') {
    const ecoBridge = buildEcosystemBridgeScript(project, window.__afEcoCache || []);
    if (ecoBridge) {
      if (/<\/head>/i.test(compiled)) compiled = compiled.replace(/<\/head>/i, () => ecoBridge + '\n</head>');
      else compiled = ecoBridge + compiled;
    }
  }
  if (project.useSupabase) {
    const sbUrl = document.getElementById('sbUrl')?.value.trim() || '';
    const sbKey = document.getElementById('sbKey')?.value.trim() || '';
    if (sbUrl && sbKey) {
      const sbBridge = buildSupabaseBridgeScript(project, sbUrl, sbKey);
      if (/<\/head>/i.test(compiled)) compiled = compiled.replace(/<\/head>/i, () => sbBridge + '\n</head>');
      else compiled = sbBridge + compiled;
    }
  }
  const withDbg = injectPreviewDebug(compiled);
  return withVisualEditor ? injectVisualEditor(withDbg) : withDbg;
}

function openFullscreen() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const frame = document.getElementById('fsFrame');
  frame.srcdoc = getPreviewSrcdoc(activeProject, false);
  document.getElementById('fsOverlay').classList.add('show');
}
function closeFullscreen() {
  document.getElementById('fsOverlay').classList.remove('show');
  document.getElementById('fsFrame').srcdoc = '';
}
function reloadPreview() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  resetConsole();
  resetVisualSelectionUI();
  const f = document.getElementById('previewFrame');
  f.srcdoc = '';
  setTimeout(() => { f.srcdoc = getPreviewSrcdoc(activeProject); }, 40);
  toast('تمت إعادة تشغيل المعاينة ↻');
}
function clearPreviewData() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const prefix = 'app_' + activeProject.id + '_';
  let count = 0;
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && (k.startsWith(prefix) || k.startsWith('af_note_') || k.startsWith('soc_') || k.startsWith('med_'))) {
      localStorage.removeItem(k);
      count++;
    }
  }
  reloadPreview();
  toast(count ? ('تم مسح ' + count + ' مفتاح تجريبي وإعادة التشغيل 🧹') : 'لا توجد بيانات تجريبية محفوظة');
}

document.querySelectorAll('#engineGrid .eng').forEach(el => {
  el.addEventListener('click', () => {
    document.querySelectorAll('#engineGrid .eng').forEach(x => x.classList.remove('active'));
    el.classList.add('active');
    selectedEngine = el.dataset.engine;
    saveDraft();
  });
});

// === اختيار نوع المشروع (قالب البناء السريع - Phase 4) ===
const PRESET_HINTS = {
  web: 'الوضع الحالي: تطبيق ويب عادي متعدد الملفات (HTML/CSS/JS) مع حفظ محلي.',
  db: 'الوضع الحالي: تطبيق مرتبط بقاعدة بيانات Supabase (سيتم توليد SQL + سياسات RLS وربط window.afDB وتسجيل الدخول).',
  game2d: 'الوضع الحالي: لعبة 2D باستخدام Canvas متجاوبة مع اللمس والفأرة ولوحة المفاتيح بمعدل إطارات سلس.'
};

function selectProjectPreset(preset, silent) {
  const valid = ['web', 'db', 'game2d'].includes(preset) ? preset : 'web';
  selectedPreset = valid;
  document.querySelectorAll('#presetGrid .preset-card').forEach(c => {
    c.classList.toggle('active', c.dataset.preset === valid);
  });
  const hint = document.getElementById('presetHint');
  if (hint) hint.textContent = PRESET_HINTS[valid] || PRESET_HINTS.web;

  if (!silent) {
    const sbEl = document.getElementById('optSupabase');
    const authEl = document.getElementById('optAuth');
    const styleEl = document.getElementById('pStyle');
    if (valid === 'web') {
      selectedEngine = 'web';
      if (sbEl) sbEl.checked = false;
      if (authEl) authEl.checked = false;
    } else if (valid === 'db') {
      selectedEngine = 'web';
      if (sbEl) sbEl.checked = true;
      if (authEl) authEl.checked = true;
      if (styleEl && !styleEl.value) styleEl.value = 'نظيف وبسيط بألوان هادئة وتباين واضح (Clean Minimal)';
    } else if (valid === 'game2d') {
      selectedEngine = 'phaser';
      if (sbEl) sbEl.checked = false;
      if (authEl) authEl.checked = false;
      if (styleEl && !styleEl.value) styleEl.value = 'نيون داكن مع توهج سماوي ووردي (Neon Dark #070b14)';
    }
    document.querySelectorAll('#engineGrid .eng').forEach(x => x.classList.toggle('active', x.dataset.engine === selectedEngine));
    saveDraft();
  }
}

// === حفظ المسودة التلقائي (Auto-Save Draft) ===
function saveDraft() {
  try {
    const draft = {
      name: document.getElementById('pName').value,
      domain: document.getElementById('pDomain').value,
      desc: document.getElementById('pDesc').value,
      style: document.getElementById('pStyle')?.value || '',
      useSupabase: !!document.getElementById('optSupabase')?.checked,
      useAuth: !!document.getElementById('optAuth')?.checked,
      useModernUi: document.getElementById('optTailwind') ? !!document.getElementById('optTailwind').checked : true,
      useEcosystem: !!document.getElementById('optEcosystem')?.checked,
      ecoPrefix: document.getElementById('ecoPrefix')?.value || 'eco_',
      engine: selectedEngine,
      preset: selectedPreset
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    const b = document.getElementById('draftBadge');
    if (b) b.textContent = draft.desc || draft.name ? '· محفوظ تلقائياً ✓' : '';
  } catch (_) {}
}
function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.name) document.getElementById('pName').value = d.name;
    if (d.domain) document.getElementById('pDomain').value = d.domain;
    if (d.desc) document.getElementById('pDesc').value = d.desc;
    if (typeof d.style === 'string' && document.getElementById('pStyle')) document.getElementById('pStyle').value = d.style;
    if (typeof d.useSupabase === 'boolean' && document.getElementById('optSupabase')) document.getElementById('optSupabase').checked = d.useSupabase;
    if (typeof d.useAuth === 'boolean' && document.getElementById('optAuth')) document.getElementById('optAuth').checked = d.useAuth;
    if (typeof d.useModernUi === 'boolean' && document.getElementById('optTailwind')) document.getElementById('optTailwind').checked = d.useModernUi;
    if (typeof d.useEcosystem === 'boolean' && document.getElementById('optEcosystem')) document.getElementById('optEcosystem').checked = d.useEcosystem;
    if (typeof d.ecoPrefix === 'string' && document.getElementById('ecoPrefix')) document.getElementById('ecoPrefix').value = d.ecoPrefix;
    if (d.engine) {
      selectedEngine = d.engine;
      document.querySelectorAll('#engineGrid .eng').forEach(x => x.classList.toggle('active', x.dataset.engine === d.engine));
    }
    if (d.preset) {
      selectProjectPreset(d.preset, true);
    }
    const b = document.getElementById('draftBadge');
    if (b && (d.name || d.desc)) b.textContent = '· تمت استعادة المسودة ✓';
  } catch (_) {}
}
