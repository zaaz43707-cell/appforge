// === مكتبة القوالب الشخصية المحلية داخل IndexedDB (Local Template Library — Phase 7) ===
function hasTemplatesStore() {
  return !!(db && db.objectStoreNames && db.objectStoreNames.contains('templates'));
}

async function listLocalTemplates() {
  if (!hasTemplatesStore()) return [];
  try {
    const rows = await idbGetAll('templates');
    return rows.sort((a, b) => (b.savedAtMs || 0) - (a.savedAtMs || 0));
  } catch (_) {
    return [];
  }
}

function updateLocalTemplateCounts(count) {
  const badge1 = document.getElementById('localTplCount');
  if (badge1) badge1.textContent = String(count);
  const badge2 = document.getElementById('myTplBadge');
  if (badge2) badge2.textContent = String(count);
}

function jumpToLocalTemplates() {
  const btn = document.querySelector('.nav-btn[data-view="vBuilder"]');
  go('vBuilder', btn);
  setTimeout(() => {
    const grp = document.getElementById('builderTemplatesGroup');
    if (grp) grp.open = true;
    const card = document.getElementById('localTemplatesCard');
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, 80);
}

function saveActiveProjectAsTemplate() {
  if (!activeProject) return toast('افتح مشروعاً أولاً لحفظه كقالب');
  if (!hasTemplatesStore()) {
    return toast('قاعدة البيانات المحلية قيد التحديث — أعد تحميل الصفحة');
  }
  applyEditorToProject();
  const defaultName = (activeProject.name || 'قالب جديد') + ' (قالب)';
  openAppModal({
    title: '⭐ حفظ كقالب شخصي',
    desc: 'سيتم حفظ نسخة كاملة من ملفات هذا المشروع (' + Object.keys(ensureProjectFiles(activeProject)).length + ' ملفات) وملف SQL في مكتبتك المحلية داخل IndexedDB لإنشاء مشاريع جديدة منه لاحقاً بضغطة زر.',
    inputValue: defaultName,
    inputPlaceholder: 'اسم القالب (مثال: متجر إلكتروني فاخر)',
    confirmText: '⭐ حفظ القالب',
    confirmClass: 'btn-ok',
    onConfirm: async (val) => {
      const tplName = String(val || '').trim();
      if (!tplName) return toast('أدخل اسماً واضحاً للقالب');
      closeAppModal();
      const filesClone = {};
      const srcFiles = ensureProjectFiles(activeProject);
      Object.keys(srcFiles).forEach(k => { filesClone[k] = String(srcFiles[k] || ''); });

      const tpl = {
        id: 'tpl_' + Date.now(),
        name: tplName,
        sourceProjectName: activeProject.name || '',
        domain: activeProject.domain || 'offline',
        desc: activeProject.desc || 'قالب شخصي محفوظ من مشاريعك',
        engine: activeProject.engine || 'web',
        preset: activeProject.preset || 'web',
        useSupabase: !!activeProject.useSupabase,
        useAuth: !!activeProject.useAuth,
        useModernUi: activeProject.useModernUi !== false,
        files: filesClone,
        code: compileProjectBundle(Object.assign({}, activeProject, { files: filesClone })),
        sql: String(activeProject.sql || ''),
        plan: String(activeProject.plan || ''),
        fileCount: Object.keys(filesClone).length,
        savedAt: new Date().toLocaleString('ar-IQ'),
        savedAtMs: Date.now()
      };
      try {
        await idbPut('templates', tpl);
        await renderLocalTemplates();
        logDiag('[Templates] Saved personal template: ' + tpl.name + ' (' + tpl.fileCount + ' files)');
        toast('⭐ تم حفظ «' + tpl.name + '» في مكتبة القوالب الشخصية ✓');
      } catch (e) {
        logDiag('[Templates] Save error: ' + e.message);
        toast('فشل حفظ القالب: ' + e.message);
      }
    }
  });
}

async function renderLocalTemplates() {
  const list = await listLocalTemplates();
  updateLocalTemplateCounts(list.length);
  const box = document.getElementById('localTemplatesList');
  if (!box) return;
  if (!list.length) {
    box.innerHTML = '<div class="hint" style="text-align:center;padding:10px 4px;">لا توجد قوالب شخصية بعد — افتح أي مشروع داخل الاستوديو واضغط <strong>«⭐ حفظ كقالب»</strong>.</div>';
    return;
  }
  box.innerHTML = list.map(t => {
    const safeId = escapeHtml(t.id);
    const metaParts = [
      escapeHtml((t.engine || 'web').toUpperCase()),
      (t.fileCount || Object.keys(t.files || {}).length || 1) + ' ملفات',
      t.useSupabase ? 'Supabase' : 'محلي'
    ];
    return '<div class="local-tpl-item">'
      + '<div class="local-tpl-meta">'
      + '<strong>⭐ ' + escapeHtml(t.name) + '</strong>'
      + '<small>' + metaParts.join(' · ') + ' · ' + escapeHtml(t.savedAt || '') + '</small>'
      + (t.desc ? '<small style="color:#cbd5e1;">' + escapeHtml(String(t.desc).slice(0, 90)) + '</small>' : '')
      + '</div>'
      + '<div class="local-tpl-actions">'
      + '<button type="button" class="btn btn-primary btn-sm" style="width:auto;" onclick="createProjectFromLocalTemplate(\'' + safeId + '\')">🚀 استخدام</button>'
      + '<button type="button" class="btn btn-danger btn-sm" style="width:auto;" onclick="deleteLocalTemplate(\'' + safeId + '\')">🗑️</button>'
      + '</div>'
      + '</div>';
  }).join('');
}

async function createProjectFromLocalTemplate(tplId) {
  if (!hasTemplatesStore()) return;
  try {
    const tpl = await idbGet('templates', tplId);
    if (!tpl) return toast('لم يتم العثور على هذا القالب');
    const filesClone = {};
    if (tpl.files && typeof tpl.files === 'object') {
      Object.keys(tpl.files).forEach(k => { filesClone[k] = String(tpl.files[k] || ''); });
    }
    const baseName = String(tpl.name || 'مشروع جديد').replace(/\s*\(قالب\)\s*$/, '').trim() || 'مشروع جديد';
    const newProj = {
      id: 'p_' + Date.now(),
      name: baseName,
      domain: tpl.domain || 'offline',
      desc: tpl.desc || ('تم إنشاؤه من القالب الشخصي: ' + tpl.name),
      source: 'template',
      version: 1,
      useSupabase: !!tpl.useSupabase,
      useAuth: !!tpl.useAuth,
      useModernUi: tpl.useModernUi !== false,
      engine: tpl.engine || 'web',
      preset: tpl.preset || 'web',
      files: Object.keys(filesClone).length ? filesClone : splitHtmlIntoFiles(tpl.code || ''),
      code: '',
      sql: tpl.sql || '',
      plan: tpl.plan || '',
      assets: [],
      updatedAt: new Date().toLocaleString('ar-IQ')
    };
    newProj.code = compileProjectBundle(newProj);
    await idbPut('projects', newProj);
    await saveProjectSnapshot(newProj, 'نسخة البناء من القالب: ' + tpl.name);
    await renderProjects();
    openInStudio(newProj);
    logDiag('[Templates] Created project ' + newProj.name + ' from template ' + tpl.name);
    toast('🚀 تم إنشاء مشروع جديد من قالب «' + tpl.name + '» ✓');
  } catch (e) {
    logDiag('[Templates] Use template error: ' + e.message);
    toast('تعذّر إنشاء المشروع من القالب: ' + e.message);
  }
}

function deleteLocalTemplate(tplId) {
  openAppModal({
    title: '🗑️ حذف القالب الشخصي',
    desc: 'هل تريد حذف هذا القالب من مكتبتك المحلية؟ لن تتأثر المشاريع التي أُنشئت منه سابقاً.',
    confirmText: 'حذف القالب',
    confirmClass: 'btn-danger',
    onConfirm: async () => {
      closeAppModal();
      try {
        await idbDelete('templates', tplId);
        await renderLocalTemplates();
        logDiag('[Templates] Deleted template: ' + tplId);
        toast('تم حذف القالب من المكتبة المحلية');
      } catch (e) {
        toast('فشل حذف القالب: ' + e.message);
      }
    }
  });
}
