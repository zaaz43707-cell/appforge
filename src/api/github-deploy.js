// === رفع الملفات إلى GitHub بترميز آمن ===
async function ghPutFile(repo, token, path, contentStr, message, branch) {
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo || '')) {
    throw new Error('صيغة اسم المستودع غير صحيحة (المطلوب: owner/repo)');
  }
  const safePath = String(path || '').split('/').map(seg => encodeURIComponent(seg)).join('/');
  const baseApi = 'https://api.github.com/repos/' + repo + '/contents/' + safePath;
  const getApi = branch ? (baseApi + '?ref=' + encodeURIComponent(branch)) : baseApi;
  let sha = undefined;
  const g = await fetchWithTimeout(getApi, { headers: { Authorization: 'token ' + token } }, 20000);
  if (g.ok) {
    sha = (await g.json()).sha;
  } else if (g.status !== 404) {
    throw new Error('تعذّر قراءة المستودع (HTTP ' + g.status + ') — تحقق من الصلاحيات والتوكن');
  }
  const b64 = utf8ToBase64(contentStr);
  const payload = { message, content: b64 };
  if (sha) payload.sha = sha;
  if (branch) payload.branch = branch;
  const p = await fetchWithTimeout(baseApi, {
    method: 'PUT',
    headers: { Authorization: 'token ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, 25000);
  if (!p.ok) throw new Error('HTTP ' + p.status);
}

// === تنزيل آمن على iOS و Android مع تحرير الذاكرة ===
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { a.remove(); } catch (_) {}
    URL.revokeObjectURL(url);
  }, 2000);
}

async function publishOTA() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const repo = document.getElementById('ghRepo').value.trim();
  const token = document.getElementById('ghToken').value.trim();
  if (!repo || !token) { go('vSettings'); return toast('أضف اسم المستودع وGitHub Token أولاً'); }
  const nextVer = (activeProject.version || 1) + 1;
  activeProject.version = nextVer;
  const finalHtml = injectRuntime(compileProjectBundle(activeProject), activeProject);
  toast('جارٍ نشر التحديث v' + nextVer + ' عن بُعد...');
  try {
    const codePath = 'ota/' + activeProject.id + '/index.html';
    const verPath = 'ota/' + activeProject.id + '/version.json';
    const rawCodeUrl = 'https://raw.githubusercontent.com/' + repo + '/main/' + codePath;
    await ghPutFile(repo, token, codePath, finalHtml, 'OTA ' + activeProject.name + ' v' + nextVer);
    const manifest = JSON.stringify({ version: nextVer, notes: 'تحديث عبر AppForge V30.3', codeUrl: rawCodeUrl, updatedAt: new Date().toISOString() }, null, 2);
    await ghPutFile(repo, token, verPath, manifest, 'OTA manifest ' + activeProject.name + ' v' + nextVer);
    await idbPut('projects', activeProject);
    document.getElementById('studioVer').textContent = 'v' + nextVer;
    logDiag('OTA published: ' + activeProject.name + ' v' + nextVer);
    toast('تم نشر التحديث v' + nextVer + ' عن بُعد بنجاح ✓');
  } catch (e) {
    activeProject.version = nextVer - 1;
    logDiag('OTA publish ERROR: ' + e.message);
    toast('فشل نشر التحديث: ' + e.message);
  }
}

// === تصدير/استيراد مشروع واحد أو كل المشاريع ===
async function exportSingleProject(id) {
  const p = await idbGet('projects', id);
  if (!p) return;
  downloadBlob(new Blob([JSON.stringify([p], null, 2)], { type: 'application/json' }), (p.name || 'project') + '.json');
  toast('تم تصدير "' + p.name + '" ✓');
}
async function backupAllProjects() {
  const list = await idbGetAll('projects');
  downloadBlob(new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' }), 'appforge-backup.json');
  toast('تم تصدير نسخة احتياطية (' + list.length + ' مشروع) ✓');
}
async function restoreAllProjects(e) {
  const f = (e.target.files || [])[0];
  if (!f) return;
  try {
    const parsed = JSON.parse(await f.text());
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    let saved = 0;
    for (const p of arr) {
      if (p && p.id && p.code) {
        await idbPut('projects', p);
        saved++;
      }
    }
    renderProjects();
    toast('تمت استعادة ' + saved + ' مشروع ✓');
  } catch (err) {
    toast('فشل الاستعادة: ' + err.message);
  } finally {
    e.target.value = '';
  }
}

// === ضغط الصور المرفوعة تلقائياً (Canvas) ===
function compressImageFile(file, maxDim = 960, quality = 0.78) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
          else { w = Math.round(w * maxDim / h); h = maxDim; }
        }
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(ev.target.result);
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}
async function addAssets(e) {
  if (!activeProject) {
    e.target.value = '';
    return toast('افتح مشروعاً أولاً');
  }
  try {
    if (!Array.isArray(activeProject.assets)) activeProject.assets = [];
    for (const f of Array.from(e.target.files || [])) {
      const dataUrl = await compressImageFile(f);
      activeProject.assets.push({ name: f.name, dataUrl });
    }
    await idbPut('projects', activeProject);
    renderAssets();
    toast('تم ضغط وحفظ الصور ✓');
  } finally {
    e.target.value = '';
  }
}
function renderAssets() {
  const g = document.getElementById('assetsGrid');
  if (!activeProject || !activeProject.assets || !activeProject.assets.length) {
    g.innerHTML = '<div class="hint" style="grid-column:1/-1;margin-top:8px;">لا توجد صور مرفوعة بعد.</div>';
    return;
  }
  g.innerHTML = activeProject.assets.map((a, i) => '<div class="asset-card"><img src="' + a.dataUrl + '" alt="' + escapeHtml(a.name) + '"><small>' + escapeHtml(a.name) + '</small><button class="btn btn-danger btn-sm" style="margin-top:4px;" onclick="delAsset(' + i + ')">حذف</button></div>').join('');
}
async function delAsset(i) {
  if (!activeProject || !Array.isArray(activeProject.assets)) return;
  activeProject.assets.splice(i, 1);
  await idbPut('projects', activeProject);
  renderAssets();
}

function exportHtml() {
  if (!activeProject) return toast('اختر مشروعاً أولاً');
  downloadBlob(new Blob([injectRuntime(compileProjectBundle(activeProject), activeProject)], { type: 'text/html;charset=utf-8' }), (activeProject.name || 'app') + '.html');
  toast('تم تحميل ملف HTML واحد مع نظام Safe OTA ✓');
}
function sanitizeExportSlug(name, fallback = 'app') {
  const s = String(name || '').toLowerCase().trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return s || String(fallback || 'app').toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'app';
}

function buildProjectManifest(project) {
  const nm = String((project && project.name) || 'AppForge App').trim();
  return JSON.stringify({
    name: nm,
    short_name: nm.slice(0, 12),
    start_url: './index.html',
    display: 'standalone',
    dir: 'rtl',
    lang: 'ar',
    background_color: '#070b14',
    theme_color: '#06b6d4'
  }, null, 2);
}

function buildProjectPackageJson(project, fileList) {
  const slug = sanitizeExportSlug(project && project.name, (project && project.id) || 'app');
  const checkCmd = "node -e \"const fs=require('fs');const files=fs.readdirSync('.').filter(f=>f.endsWith('.js'));for(const f of files)new Function(fs.readFileSync(f,'utf8'));console.log('JS syntax OK:',files.length);\"";
  return JSON.stringify({
    name: slug,
    version: '1.0.' + Math.max(0, (Number(project && project.version) || 1) - 1),
    private: true,
    description: String((project && project.desc) || (project && project.name) || 'AppForge exported project').slice(0, 140),
    scripts: {
      dev: 'npx --yes serve .',
      check: checkCmd
    }
  }, null, 2) + '\n';
}

function buildProjectGitignore() {
  return [
    'node_modules/',
    'android/',
    'ios/',
    'dist/',
    '.env',
    '.env.*',
    '.DS_Store',
    '*.log'
  ].join('\n') + '\n';
}

function buildProjectCapacitorConfig(project) {
  const slug = sanitizeExportSlug(project && project.name, 'app').replace(/-/g, '');
  const safeId = ('com.appforge.' + (slug || 'app')).slice(0, 48);
  const appName = String((project && project.name) || 'AppForge App').trim().slice(0, 40);
  return JSON.stringify({
    appId: safeId,
    appName: appName,
    webDir: 'www',
    backgroundColor: '#070b14',
    server: {
      androidScheme: 'https',
      hostname: 'localhost'
    }
  }, null, 2) + '\n';
}

function buildProjectApkWorkflow() {
  return [
    'name: Build Android APK',
    '',
    'on:',
    '  workflow_dispatch:',
    '  push:',
    '    branches: [main]',
    '    paths:',
    '      - "*.html"',
    '      - "*.css"',
    '      - "*.js"',
    '      - "manifest.json"',
    '      - "capacitor.config.json"',
    '      - "assets/**"',
    '',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    '          node-version: 22',
    '      - uses: actions/setup-java@v4',
    '        with:',
    '          distribution: temurin',
    '          java-version: 21',
    '      - name: Check JS Syntax',
    '        run: npm run check || true',
    '      - name: Prepare www and Capacitor',
    '        run: |',
    '          rm -rf www android',
    '          mkdir -p www',
    '          cp -f *.html *.css *.js www/ 2>/dev/null || true',
    '          [ -f manifest.json ] && cp -f manifest.json www/ || true',
    '          [ -d assets ] && cp -rf assets www/ || true',
    '          npm install --no-save @capacitor/core@6 @capacitor/cli@6 @capacitor/android@6',
    '          npx cap add android',
    '          npx cap sync android',
    '      - name: Build Debug APK',
    '        run: |',
    '          chmod +x android/gradlew',
    '          (cd android && ./gradlew assembleDebug)',
    '      - name: Upload APK Artifact',
    '        uses: actions/upload-artifact@v4',
    '        with:',
    '          name: app-debug-apk',
    '          path: android/app/build/outputs/apk/debug/app-debug.apk',
    '          retention-days: 14'
  ].join('\n') + '\n';
}

function buildProjectReadme(project, fileList) {
  const nm = String((project && project.name) || 'مشروع جديد');
  const presetMap = { web: 'تطبيق ويب عادي', db: 'تطبيق مع قاعدة بيانات (Supabase)', game2d: 'لعبة 2D (Canvas)' };
  const pLabel = presetMap[(project && project.preset) || (project && project.engine === 'phaser' ? 'game2d' : (project && project.useSupabase ? 'db' : 'web'))] || 'تطبيق ويب';
  const lines = [
    '# ' + nm,
    '',
    'تم تصدير هذا المشروع النظيف عبر **AppForge** بحيث تقدر تشغّله أو تكمل تطويره في أي محرر محترف (`VS Code` / `Cursor` / غيره).',
    '',
    '- **نوع المشروع:** ' + pLabel,
    '- **المحرك:** `' + ((project && project.engine) || 'web') + '`',
    '- **ربط Supabase:** ' + (project && project.useSupabase ? 'مفعّل (`window.afDB`' + (project.useAuth ? ' + `window.afAuth`' : '') + ')' : 'غير مفعّل (حفظ محلي `localStorage`)'),
    '',
    '## الملفات المضمّنة',
    ...fileList.map(f => '- `' + f + '`'),
    '',
    '## التشغيل المحلي وفحص الكود',
    '1. افتح `index.html` مباشرة في المتصفح أو شغّل `npm run dev`.',
    '2. لفحص سلامة جميع ملفات JavaScript شغّل: `npm run check`.',
    project && project.useSupabase ? '3. انسخ محتوى `schema.sql` وشغّله داخل **Supabase → SQL Editor** لتفعيل الجداول وسياسات الأمان (RLS).' : '3. جميع البيانات تُحفظ محلياً داخل `localStorage` بدون الحاجة لمفاتيح API.',
    '',
    '## بناء ملف Android APK تلقائياً عبر GitHub Actions',
    '1. ارفع هذا المجلد كمستودع جديد على GitHub.',
    '2. افتح تبويب **Actions → Build Android APK → Run workflow**.',
    '3. بعد انتهاء البناء حمّل الملف `app-debug-apk` وثبّته مباشرة على هاتفك.'
  ];
  return lines.join('\n') + '\n';
}

function collectExportFiles(project, cfg) {
  const opts = cfg || getExportSettings();
  const files = ensureProjectFiles(project);
  const out = {};
  Object.keys(files).forEach(fname => {
    if (fname === 'index.html') {
      out['index.html'] = opts.includeOta ? injectRuntime(files['index.html'], project) : String(files['index.html'] || '');
    } else {
      out[fname] = String(files[fname] || '');
    }
  });
  if (opts.includeSql && project.sql) out['schema.sql'] = String(project.sql);
  if (opts.includeManifest) out['manifest.json'] = buildProjectManifest(project);
  if (opts.includeGitReady !== false) {
    out['package.json'] = buildProjectPackageJson(project, Object.keys(out));
    out['.gitignore'] = buildProjectGitignore();
    out['capacitor.config.json'] = buildProjectCapacitorConfig(project);
    out['.github/workflows/build-apk.yml'] = buildProjectApkWorkflow();
  }
  if (opts.includeReadme) {
    const listed = Object.keys(out).concat(['README.md']);
    out['README.md'] = buildProjectReadme(project, listed);
  }
  return out;
}

async function exportZip() {
  if (!activeProject) return toast('اختر مشروعاً أولاً');
  if (typeof JSZip === 'undefined') return toast('تعذّر تحميل JSZip — استخدم تحميل HTML');
  applyEditorToProject();
  const cfg = getExportSettings();
  const outFiles = collectExportFiles(activeProject, cfg);
  const zip = new JSZip();
  const names = Object.keys(outFiles);
  names.forEach(fname => zip.file(fname, outFiles[fname]));
  if (activeProject.assets && activeProject.assets.length) {
    const folder = zip.folder('assets');
    activeProject.assets.forEach((a, idx) => {
      if (a && typeof a.dataUrl === 'string' && a.dataUrl.includes(',')) {
        folder.file(a.name || ('asset_' + idx + '.jpg'), a.dataUrl.split(',')[1], { base64: true });
      }
    });
  }
  const zipBase = (activeProject.name || sanitizeExportSlug(activeProject.id, 'app')).trim();
  downloadBlob(await zip.generateAsync({ type: 'blob' }), zipBase + '.zip');
  logDiag('ZIP exported: ' + zipBase + '.zip (' + names.length + ' files, OTA=' + cfg.includeOta + ')');
  toast('تم تصدير المشروع (' + names.length + ' ملفات) داخل ZIP ✓');
}

function buildGeneratedAppMeta(project) {
  const appName = String((project && project.name) || 'AppForge App').trim().slice(0, 40) || 'AppForge App';
  const rawToken = sanitizeExportSlug((project && project.id) || (project && project.domain) || 'app', 'app').replace(/[^a-z0-9]/g, '');
  const seg = /^[a-z]/.test(rawToken) ? rawToken.slice(0, 24) : ('a' + rawToken.slice(0, 23));
  return {
    appId: 'com.appforge.app.' + (seg || 'project'),
    appName
  };
}

async function pushToGitHub() {
  if (!activeProject) return toast('اختر مشروعاً أولاً');
  const repo = document.getElementById('ghRepo').value.trim();
  const token = document.getElementById('ghToken').value.trim();
  if (!repo || !token) { go('vSettings'); return toast('أضف اسم المستودع وGitHub Token أولاً'); }
  const cfg = getExportSettings();
  toast('جارٍ رفع الكود إلى فرع ' + cfg.branch + ' لبناء APK مستقل...');
  try {
    const meta = buildGeneratedAppMeta(activeProject);
    await ghPutFile(repo, token, 'www/app-meta.json', JSON.stringify(meta, null, 2) + '\n', 'AppForge APK meta: ' + meta.appName, cfg.branch);
    const bundle = compileProjectBundle(activeProject);
    const payload = cfg.includeOta ? injectRuntime(bundle, activeProject) : bundle;
    await ghPutFile(repo, token, 'www/index.html', payload, 'AppForge APK: ' + activeProject.name, cfg.branch);
    logDiag('GitHub APK push OK (' + cfg.branch + '): ' + meta.appName + ' [' + meta.appId + ']');
    toast('تم الرفع على ' + cfg.branch + '! بدأ بناء APK مستقل باسم «' + meta.appName + '» ✓');
  } catch (e) {
    logDiag('GitHub APK push ERROR: ' + e.message);
    toast('فشل الرفع: ' + e.message);
  }
}

function pushProjectFilesToGitHub() {
  if (!activeProject) return toast('اختر مشروعاً أولاً');
  const repo = document.getElementById('ghRepo').value.trim();
  const token = document.getElementById('ghToken').value.trim();
  if (!repo || !token) { go('vSettings'); return toast('أضف اسم المستودع وGitHub Token أولاً'); }
  applyEditorToProject();
  const cfg = getExportSettings();
  const slug = sanitizeExportSlug(activeProject.name, activeProject.id || 'app');
  const basePath = cfg.ghFolder + '/' + slug;
  const outFiles = collectExportFiles(activeProject, cfg);
  const fileNames = Object.keys(outFiles);

  openAppModal({
    title: '🐙 رفع المشروع متعدد الملفات إلى GitHub',
    desc: 'سيتم رفع ' + fileNames.length + ' ملفاً إلى المستودع ' + repo + ' (الفرع: ' + cfg.branch + ') داخل المسار: ' + basePath + '/\nالملفات: ' + fileNames.join(', '),
    confirmText: '🚀 بدء الرفع',
    onConfirm: async () => {
      closeAppModal();
      let done = 0;
      try {
        for (const fname of fileNames) {
          const fullPath = basePath + '/' + fname;
          await ghPutFile(repo, token, fullPath, outFiles[fname], 'AppForge Export (' + activeProject.name + '): ' + fname, cfg.branch);
          done++;
          toast('تم رفع ' + done + '/' + fileNames.length + ': ' + fname);
        }
        logDiag('GitHub multi-file export OK: ' + repo + '/' + basePath + ' (' + done + ' files)');
        toast('✓ اكتمل رفع المشروع (' + done + ' ملفات) إلى GitHub');
      } catch (e) {
        logDiag('GitHub multi-file export ERROR: ' + e.message);
        toast('فشل الرفع عند الملف ' + (done + 1) + ': ' + e.message);
      }
    }
  });
}
// === Phase 5B: النشر المباشر على GitHub Pages (One-Click Deploy) ===
let lastDeployedUrl = '';

function computeGitHubPagesTarget(repo, defaultBranch, pagesInfo, slug) {
  const parts = String(repo || '').split('/');
  const owner = (parts[0] || '').trim();
  const repoName = (parts[1] || '').trim();
  const fallbackBase = 'https://' + owner.toLowerCase() + '.github.io/' + repoName + '/';
  const srcBranch = (pagesInfo && pagesInfo.source && pagesInfo.source.branch) || defaultBranch || 'main';
  const srcPath = (pagesInfo && pagesInfo.source && pagesInfo.source.path) || '/';
  const cleanHtmlUrl = String((pagesInfo && pagesInfo.html_url) || fallbackBase).replace(/\/+$/, '') + '/';
  // ننشر داخل مجلد apps/<slug>/ (أو docs/<slug>/) حتى لا نمس ملف index.html الرئيسي لمستودع AppForge
  const folderPrefix = srcPath === '/docs' ? ('docs/' + slug) : ('apps/' + slug);
  const liveUrl = srcPath === '/docs'
    ? (cleanHtmlUrl + slug + '/')
    : (cleanHtmlUrl + 'apps/' + slug + '/');
  return { branch: srcBranch, folderPrefix, liveUrl };
}

async function ensureGitHubPagesEnabled(repo, token, preferredBranch) {
  const api = 'https://api.github.com/repos/' + repo + '/pages';
  const headers = { Authorization: 'token ' + token, Accept: 'application/vnd.github+json' };
  const g = await fetchWithTimeout(api, { headers }, 15000);
  if (g.ok) {
    return await g.json();
  }
  if (g.status === 404) {
    const p = await fetchWithTimeout(api, {
      method: 'POST',
      headers: Object.assign({}, headers, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ source: { branch: preferredBranch || 'main', path: '/' } })
    }, 20000);
    if (p.ok || p.status === 201) {
      return await p.json();
    }
    if (p.status === 409) {
      // Pages may already exist on another branch; re-fetch once
      const g2 = await fetchWithTimeout(api, { headers }, 15000);
      if (g2.ok) return await g2.json();
    }
  }
  return null;
}

function showDeployModal(url, statusText) {
  lastDeployedUrl = url;
  const ov = document.getElementById('afDeployOverlay');
  const box = document.getElementById('deployUrlBox');
  const link = document.getElementById('deployOpenLink');
  const st = document.getElementById('deployStatusText');
  if (box) box.textContent = url;
  if (link) link.href = url;
  if (st && statusText) st.textContent = statusText;
  if (ov) ov.classList.add('show');
}

function closeDeployModal() {
  const ov = document.getElementById('afDeployOverlay');
  if (ov) ov.classList.remove('show');
}

async function copyDeployedUrl() {
  if (!lastDeployedUrl) return;
  try { await navigator.clipboard.writeText(lastDeployedUrl); toast('✓ تم نسخ الرابط المباشر'); }
  catch { toast('الرابط: ' + lastDeployedUrl); }
}

function deployToGitHubPages() {
  if (!activeProject) return toast('اختر مشروعاً أولاً');
  const repo = document.getElementById('ghRepo').value.trim();
  const token = document.getElementById('ghToken').value.trim();
  if (!repo || !token) { go('vSettings'); return toast('أضف اسم المستودع وGitHub Token أولاً'); }
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo)) return toast('صيغة اسم المستودع غير صحيحة (owner/repo)');

  applyEditorToProject();
  const cfg = getExportSettings();
  const slug = sanitizeExportSlug(activeProject.name, activeProject.id || 'app');
  const cleanCfg = Object.assign({}, cfg, { includeOta: false, includeManifest: true, includeReadme: true, includeGitReady: false });
  const outFiles = collectExportFiles(activeProject, cleanCfg);
  const fileNames = Object.keys(outFiles);

  openAppModal({
    title: '🌐 النشر المباشر على GitHub Pages',
    desc: 'سيتم فحص/تفعيل GitHub Pages تلقائياً للمستودع ' + repo + ' ثم نشر ' + fileNames.length + ' ملفات لمشروع «' + (activeProject.name || slug) + '» داخل مجلد منفصل (' + slug + ') دون المساس بملف AppForge الرئيسي.',
    confirmText: '🌐 نشر الآن',
    onConfirm: async () => {
      closeAppModal();
      toast('🌐 جارٍ التحقق من GitHub Pages وتجهيز النشر...');
      try {
        const pagesInfo = await ensureGitHubPagesEnabled(repo, token, cfg.branch);
        const target = computeGitHubPagesTarget(repo, cfg.branch, pagesInfo, slug);
        let done = 0;
        for (const fname of fileNames) {
          const fullPath = target.folderPrefix + '/' + fname;
          await ghPutFile(repo, token, fullPath, outFiles[fname], 'Deploy to Pages (' + activeProject.name + '): ' + fname, target.branch);
          done++;
          toast('جاري النشر (' + done + '/' + fileNames.length + '): ' + fname);
        }
        logDiag('GitHub Pages deploy OK: ' + target.liveUrl + ' (' + done + ' files on ' + target.branch + ')');
        showDeployModal(
          target.liveUrl,
          'تم رفع ' + done + ' ملفات إلى الفرع ' + target.branch + ' داخل ' + target.folderPrefix + '/ بنجاح.'
        );
        toast('✓ تم النشر على GitHub Pages!');
      } catch (e) {
        logDiag('GitHub Pages deploy ERROR: ' + e.message);
        toast('فشل النشر على GitHub Pages: ' + e.message);
      }
    }
  });
}
