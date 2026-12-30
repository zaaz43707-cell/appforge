// === IndexedDB ===
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = e => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings', { keyPath: 'k' });
      if (!d.objectStoreNames.contains('snapshots')) {
        const snapStore = d.createObjectStore('snapshots', { keyPath: 'id' });
        snapStore.createIndex('projectId', 'projectId', { unique: false });
      }
      if (!d.objectStoreNames.contains('templates')) {
        d.createObjectStore('templates', { keyPath: 'id' });
      }
      if (!d.objectStoreNames.contains('ecosystem')) {
        d.createObjectStore('ecosystem', { keyPath: 'id' });
      }
    };
    req.onsuccess = e => { db = e.target.result; resolve(db); };
    req.onerror = e => reject(e.target.error);
  });
}
function notifyIdbCountChanged(store) {
  if (store === 'projects' || store === 'snapshots' || store === 'templates' || store === 'ecosystem') {
    if (typeof refreshIdbCounterUI === 'function') {
      try { refreshIdbCounterUI(); } catch (_) {}
    }
  }
}
async function ensureDbReady() {
  if (!db) await openDB();
  return db;
}
function idbPut(store, val) {
  return ensureDbReady().then((activeDb) => new Promise((res, rej) => {
    const tx = activeDb.transaction(store, 'readwrite');
    tx.objectStore(store).put(val);
    tx.oncomplete = () => {
      notifyIdbCountChanged(store);
      res(true);
    };
    tx.onerror = e => rej(e.target.error);
  }));
}
function idbGetAll(store) {
  return ensureDbReady().then((activeDb) => new Promise((res, rej) => {
    const tx = activeDb.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => res(req.result || []);
    req.onerror = e => rej(e.target.error);
  }));
}
function idbGet(store, key) {
  return ensureDbReady().then((activeDb) => new Promise((res, rej) => {
    const tx = activeDb.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => res(req.result);
    req.onerror = e => rej(e.target.error);
  }));
}
function idbDelete(store, key) {
  return ensureDbReady().then((activeDb) => new Promise((res, rej) => {
    const tx = activeDb.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => {
      notifyIdbCountChanged(store);
      res(true);
    };
    tx.onerror = e => rej(e.target.error);
  }));
}

// === آلة الزمن وسجل النسخ الدائم داخل IndexedDB (آخر 10 نسخ لكل مشروع) ===
const MAX_SNAPSHOTS_PER_PROJECT = 10;

function hasSnapshotsStore() {
  return !!(db && db.objectStoreNames && db.objectStoreNames.contains('snapshots'));
}

async function listProjectSnapshots(projectId) {
  if (!hasSnapshotsStore() || !projectId) return [];
  try {
    const all = await idbGetAll('snapshots');
    return all
      .filter(s => s && s.projectId === projectId)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (_) {
    return [];
  }
}

async function saveProjectSnapshot(project, label = 'نسخة تلقائية') {
  if (!hasSnapshotsStore() || !project || !project.id) return null;
  try {
    const filesCopy = Object.assign({}, ensureProjectFiles(project));
    const totalChars = Object.values(filesCopy).reduce((sum, v) => sum + String(v || '').length, 0);
    const snap = {
      id: project.id + '_snap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      projectId: project.id,
      label: String(label || 'نسخة').slice(0, 60),
      version: project.version || 1,
      files: filesCopy,
      sql: String(project.sql || ''),
      plan: String(project.plan || ''),
      usedModel: String(project.usedModel || ''),
      usedLiteModel: !!project.usedLiteModel,
      fileCount: Object.keys(filesCopy).length,
      sizeKb: (totalChars / 1024).toFixed(1),
      ts: Date.now(),
      createdAt: new Date().toLocaleString('ar-IQ')
    };
    await idbPut('snapshots', snap);
    const list = await listProjectSnapshots(project.id);
    if (list.length > MAX_SNAPSHOTS_PER_PROJECT) {
      for (const old of list.slice(MAX_SNAPSHOTS_PER_PROJECT)) {
        await idbDelete('snapshots', old.id);
      }
    }
    if (activeProject && activeProject.id === project.id) {
      updateSnapBadge(Math.min(list.length, MAX_SNAPSHOTS_PER_PROJECT));
    }
    return snap;
  } catch (e) {
    logDiag('Snapshot save error: ' + (e.message || e));
    return null;
  }
}

function updateSnapBadge(count) {
  const el = document.getElementById('snapCount');
  if (el) el.textContent = String(count || 0);
}

async function refreshSnapBadgeForActive() {
  if (!activeProject) { updateSnapBadge(0); return; }
  const list = await listProjectSnapshots(activeProject.id);
  updateSnapBadge(list.length);
}

async function renderSnapshotsList() {
  const box = document.getElementById('snapListContainer');
  if (!box) return;
  if (!activeProject) {
    box.innerHTML = '<div class="hint">افتح مشروعاً أولاً لعرض سجل نسخه.</div>';
    return;
  }
  const list = await listProjectSnapshots(activeProject.id);
  updateSnapBadge(list.length);
  if (!list.length) {
    box.innerHTML = '<div class="hint">لا توجد نسخ محفوظة لهذا المشروع بعد. اضغط «📸 حفظ نسخة الآن» لحفظ أول نسخة.</div>';
    return;
  }
  box.innerHTML = list.map(s => {
    const safeId = escapeHtml(s.id);
    return '<div class="snap-item">'
      + '<div class="snap-meta">'
      + '<strong>v' + (s.version || 1) + ' — ' + escapeHtml(s.label || 'نسخة') + '</strong>'
      + '<small>🕒 ' + escapeHtml(s.createdAt || '') + ' · ' + (s.fileCount || 0) + ' ملفات · ' + escapeHtml(s.sizeKb || '0') + ' KB</small>'
      + '</div>'
      + '<div class="snap-actions">'
      + '<button type="button" class="btn btn-ok btn-sm" style="width:auto;" data-snap="' + safeId + '" onclick="restoreProjectSnapshot(this.dataset.snap)">↩️ استعادة</button>'
      + '<button type="button" class="btn btn-danger btn-sm" style="width:auto;" data-snap="' + safeId + '" onclick="deleteProjectSnapshot(this.dataset.snap)" title="حذف النسخة">🗑️</button>'
      + '</div></div>';
  }).join('');
}

async function openSnapshotsModal() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const ov = document.getElementById('afSnapOverlay');
  if (ov) ov.classList.add('show');
  await renderSnapshotsList();
}

function closeSnapshotsModal() {
  const ov = document.getElementById('afSnapOverlay');
  if (ov) ov.classList.remove('show');
}

async function saveManualSnapshot() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  applyEditorToProject();
  await saveProjectSnapshot(activeProject, 'نسخة يدوية');
  await renderSnapshotsList();
  toast('📸 تم حفظ نسخة كاملة في سجل المشروع ✓');
}

async function restoreProjectSnapshot(snapId) {
  if (!activeProject || !snapId) return;
  try {
    const snap = await idbGet('snapshots', snapId);
    if (!snap || snap.projectId !== activeProject.id) return toast('النسخة غير موجودة');
    await saveProjectSnapshot(activeProject, 'نسخة أمان قبل الاستعادة');
    activeProject.files = Object.assign({}, snap.files || {});
    activeProject.sql = String(snap.sql || '');
    activeProject.plan = String(snap.plan || '');
    activeProject.usedModel = String(snap.usedModel || '');
    activeProject.usedLiteModel = !!snap.usedLiteModel;
    activeProject.code = compileProjectBundle(activeProject);
    activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
    await idbPut('projects', activeProject);
    activeCodeTab = 'index.html';
    document.querySelectorAll('.filetab').forEach(b => b.classList.toggle('active', b.dataset.file === 'index.html'));
    const ed = document.getElementById('codeEditor');
    if (ed) ed.value = activeProject.files['index.html'] || '';
    const sqlEd = document.getElementById('sqlEditor');
    if (sqlEd) sqlEd.value = activeProject.sql;
    updateCodeBreadcrumb();
    updateCodeStats();
    renderFilesExplorer();
    renderDatabaseTab();
    setLiteModelWarning(!!activeProject.usedLiteModel, activeProject.usedModel);
    resetConsole();
    resetVisualSelectionUI();
    document.getElementById('previewFrame').srcdoc = getPreviewSrcdoc(activeProject);
    await renderSnapshotsList();
    closeSnapshotsModal();
    toast('✓ تمت استعادة النسخة «' + (snap.label || '') + '» بنجاح');
  } catch (e) {
    toast('فشل استعادة النسخة: ' + e.message);
  }
}

async function deleteProjectSnapshot(snapId) {
  if (!snapId) return;
  await idbDelete('snapshots', snapId);
  await renderSnapshotsList();
  toast('تم حذف النسخة');
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3400);
}

// === التنقل والواجهات ===
function go(viewId, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(viewId).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  else {
    const match = document.querySelector('.nav-btn[data-view="' + viewId + '"]');
    if (match) match.classList.add('active');
  }
  if (viewId === 'vProjects') {
    renderProjects();
    if (typeof renderLocalTemplates === 'function') renderLocalTemplates();
  }
  if (viewId === 'vBuilder') {
    if (typeof renderLocalTemplates === 'function') renderLocalTemplates();
    if (typeof renderEcosystemRegistry === 'function') renderEcosystemRegistry();
    if (typeof refreshPerfMonitorMetrics === 'function') refreshPerfMonitorMetrics(true);
  }
  if (viewId === 'vSettings') {
    if (typeof startPerfMonitorLoop === 'function') startPerfMonitorLoop();
  } else if (typeof stopPerfMonitorLoop === 'function') {
    stopPerfMonitorLoop();
  }
}

function switchSub(tab) {
  document.querySelectorAll('.subtab').forEach(t => t.classList.toggle('active', t.dataset.sub === tab));
  document.getElementById('subPreview').style.display = tab === 'preview' ? 'block' : 'none';
  document.getElementById('subFiles').style.display = tab === 'files' ? 'block' : 'none';
  document.getElementById('subDebug').style.display = tab === 'debug' ? 'block' : 'none';
  document.getElementById('subCode').style.display = tab === 'code' ? 'block' : 'none';
  document.getElementById('subAssets').style.display = tab === 'assets' ? 'block' : 'none';
  document.getElementById('subSql').style.display = tab === 'sql' ? 'block' : 'none';
  const pyEl = document.getElementById('subPython');
  if (pyEl) pyEl.style.display = tab === 'python' ? 'block' : 'none';
  if (tab !== 'preview' && visualEditMode) toggleVisualEditMode(false, true);
  if (tab === 'files') renderFilesExplorer();
  if (tab === 'debug') renderDebugConsole();
  if (tab === 'sql') {
    renderDatabaseTab();
    if (typeof renderEcosystemRegistry === 'function') renderEcosystemRegistry();
  }
  if (tab === 'python' && typeof initPythonPanel === 'function') initPythonPanel();
}

function setPreviewWidth(w) { document.getElementById('previewFrame').style.width = w; }
