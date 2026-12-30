// === محرك البناء شاشة بشاشة (Component-by-Component Engine — PR #29) ===
// يبني التطبيقات الكبيرة كملفات صغيرة معزولة (index.html + style.css + core.js + screen-*.js + app.js)
// حتى تعمل بسلاسة حتى مع النماذج المجانية ذات سقف التوكنات المحدود، وبدون خطأ 413 أو فقدان الميزات.

const COMP_SYS_BLUEPRINT = 'You are an app architect for Arabic RTL mobile-first apps. Return strict valid JSON only with no markdown or commentary.';
const COMP_SYS_CSS = 'You are a CSS engineer. Return ONLY clean CSS code for an Arabic RTL dark/light mobile-first app (no HTML/JS/markdown). Support dark-mode inputs (font-size:16px) and padding-bottom:88px for fixed bottom-nav.';
const COMP_SYS_SCREEN = 'You are a senior JS UI engineer. Write ONE self-contained screen module defining window.afRender_<id>() that renders rich interactive Arabic RTL UI inside #screen-<id> using the provided helpers (afState, afSave, escapeHtml, afToast, afModal, switchAfScreen). Return ONLY raw JavaScript with zero markdown, zero HTML script tags, no TODOs, no alert/prompt/confirm, and safe ?.classList.';

function sanitizeScreenId(raw, idx) {
  const clean = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 18);
  if (clean && /^[a-z]/.test(clean)) return clean;
  return 'screen' + (idx + 1);
}

function sanitizeStateKeyName(raw) {
  const clean = String(raw || '').trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24);
  if (!clean || !/^[a-zA-Z]/.test(clean)) return '';
  if (clean === 'settings' || clean === 'meta' || clean === '__proto__' || clean === 'constructor' || clean === 'prototype') return '';
  return clean;
}

function sanitizeStateKeys(rawModel, fallbackSummary) {
  const out = {};
  if (rawModel && typeof rawModel === 'object' && !Array.isArray(rawModel)) {
    const entries = Object.entries(rawModel).slice(0, 6);
    for (const [k, v] of entries) {
      const sk = sanitizeStateKeyName(k);
      if (!sk) continue;
      if (Array.isArray(v)) out[sk] = v.slice(0, 3);
      else if (v !== null && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) out[sk] = v;
      else if (v && typeof v === 'object') out[sk] = v;
    }
  }
  if (!Object.keys(out).length) {
    const low = String(fallbackSummary || '').toLowerCase();
    const nowIso = new Date().toISOString();
    if (/أتمتة|اتمتة|مسار|موصل|zapier|n8n|workflow|automation/.test(low)) {
      out.flows = [
        { id: 'fl_1', title: 'طلب متجر ← خصم ← تلغرام', status: 'نشط', steps: [{ type: 'trigger', label: 'استقبال طلب جديد' }, { type: 'if', label: 'السعر أكبر من 50' }, { type: 'action', label: 'إرسال إشعار تلغرام' }], createdAt: nowIso },
        { id: 'fl_2', title: 'تقييم عميل ← تحليل AI ← Discord', status: 'مسودة', steps: [{ type: 'trigger', label: 'استقبال تقييم' }, { type: 'ai', label: 'تلخيص ذكي' }], createdAt: nowIso }
      ];
      out.connectors = [
        { id: 'cn_1', name: 'Webhook / HTTP', type: 'action', desc: 'ربط أي تطبيق خارجي' },
        { id: 'cn_2', name: 'Telegram Bot', type: 'action', desc: 'إرسال رسائل فورية' },
        { id: 'cn_3', name: 'شرط ذكي IF', type: 'logic', desc: 'تصفية وتوجيه المسار' },
        { id: 'cn_4', name: 'ذكاء اصطناعي AI', type: 'ai', desc: 'تلخيص وتحليل تلقائي' }
      ];
      out.logs = [
        { id: 'lg_1', flowTitle: 'طلب متجر ← خصم ← تلغرام', status: 'ok', ms: 48, note: 'تم التنفيذ بنجاح (محاكاة)', createdAt: nowIso }
      ];
      out.activeFlowId = 'fl_1';
    } else if (/متجر|مبيعات|منتج|سلة|store|shop|ecommerce/.test(low)) {
      out.products = [
        { id: 'pr_1', name: 'منتج مميز 1', price: 120, stock: 15, category: 'عام', createdAt: nowIso },
        { id: 'pr_2', name: 'منتج مميز 2', price: 85, stock: 8, category: 'عروض', createdAt: nowIso }
      ];
      out.cart = [];
      out.orders = [];
    } else if (/مهام|مهمة|جدول|تذكير|todo|task/.test(low)) {
      out.tasks = [
        { id: 'tk_1', title: 'مراجعة الخطة الأسبوعية', done: false, priority: 'عالية', createdAt: nowIso },
        { id: 'tk_2', title: 'تنظيم أولويات المشروع', done: true, priority: 'متوسطة', createdAt: nowIso }
      ];
    } else {
      out.items = [
        { id: 'it_1', title: 'سجل تجريبي 1', category: 'عام', status: 'نشط', amount: 120, note: 'اضغط للتعديل أو أضف سجلات جديدة', createdAt: nowIso },
        { id: 'it_2', title: 'سجل تجريبي 2', category: 'مهم', status: 'مكتمل', amount: 250, note: 'محفوظ محلياً ويمكن تصديره', createdAt: nowIso }
      ];
    }
  }
  return out;
}

function getPrimaryListKey(bp) {
  const sk = bp && bp.stateKeys ? bp.stateKeys : {};
  const arrKey = Object.keys(sk).find(k => Array.isArray(sk[k]));
  return arrKey || Object.keys(sk)[0] || 'items';
}

function buildCompactStateContract(bp, discoveredFns = []) {
  const sk = bp && bp.stateKeys ? bp.stateKeys : {};
  const shapeLines = Object.entries(sk).map(([k, v]) => {
    if (Array.isArray(v)) {
      const sample = v[0] ? JSON.stringify(v[0]).slice(0, 150) : '{}';
      return 'afState.' + k + '[] مثال: ' + sample;
    }
    return 'afState.' + k + ' = ' + JSON.stringify(v);
  });
  const screensMap = (bp.screens || []).map(s => s.id + ':' + s.label).join(', ');
  const shared = Array.isArray(bp.sharedActions) && bp.sharedActions.length
    ? ('دوال متوقعة: ' + bp.sharedActions.slice(0, 6).join(' | ') + '\n')
    : '';
  const exported = discoveredFns.length
    ? ('دوال متاحة بالفعل من شاشات سابقة (أعد استخدامها عند الحاجة): ' + discoveredFns.slice(0, 12).join(', ') + '\n')
    : '';
  return 'هيكل البيانات المشترك (التزم بهذه الأسماء تماماً في كل الشاشات):\n'
    + shapeLines.join('\n') + '\n'
    + 'جميع الشاشات للتنقل via switchAfScreen(id): ' + screensMap + '\n'
    + shared + exported;
}

function extractExportedWindowFns(jsCode) {
  const names = new Set();
  for (const m of String(jsCode || '').matchAll(/window\.(af[A-Z][A-Za-z0-9_]{2,36})\s*=/g)) {
    if (!/^afRender_/.test(m[1])) names.add(m[1]);
  }
  return Array.from(names).slice(0, 10);
}

function buildFallbackBlueprint(name, desc, pid) {
  const summary = String(name || '') + ' ' + String(desc || '');
  const stateKeys = sanitizeStateKeys(null, summary);
  const low = summary.toLowerCase();
  if (/أتمتة|اتمتة|مسار|موصل|zapier|n8n|workflow|automation/.test(low)) {
    return {
      title: name || 'وصلة',
      accent: '#06b6d4',
      storageKey: 'app_' + pid + '_state',
      sql: '-- Local-first automation app',
      stateKeys,
      sharedActions: ['afRunFlow(id)', 'afAddFlowStep(flowId,type)'],
      screens: [
        { id: 'builder', label: 'المسارات', icon: 'git-branch', desc: 'تصميم خطوات المسار النشط (إضافة/ترتيب/نسخ/حذف/تشغيل محاكاة أو حي).', reads: ['flows', 'activeFlowId', 'connectors'], writes: ['flows', 'logs'] },
        { id: 'flows', label: 'مساراتي', icon: 'layers', desc: 'قائمة المسارات المحفوظة، إنشاء مسار جديد، فتح، حذف، وقوالب جاهزة.', reads: ['flows'], writes: ['flows', 'activeFlowId'] },
        { id: 'connectors', label: 'الموصلات', icon: 'plug', desc: 'مكتبة موصلات قابلة للبحث مع زر إضافة للمسار النشط.', reads: ['connectors', 'activeFlowId'], writes: ['flows'] },
        { id: 'logs', label: 'السجل', icon: 'list', desc: 'سجل التنفيذ مع فلترة (الكل/ناجح/خطأ) وزمن التنفيذ ومسح السجل.', reads: ['logs'], writes: ['logs'] },
        { id: 'export', label: 'التصدير', icon: 'download', desc: 'تصدير/استيراد JSON ونسخ كود Node.js وتبديل المظهر.', reads: ['flows'], writes: ['flows'] }
      ]
    };
  }
  return {
    title: name || 'تطبيق جديد',
    accent: '#06b6d4',
    storageKey: 'app_' + pid + '_state',
    sampleSummary: String(desc || '').slice(0, 160),
    sql: '-- Local-first modular app',
    stateKeys,
    sharedActions: [],
    screens: [
      { id: 'home', label: 'الرئيسية', icon: 'home', desc: 'لوحة ملخص وإحصائيات وإضافة سريعة: ' + String(desc || '').slice(0, 140) },
      { id: 'items', label: 'الإدارة', icon: 'layers', desc: 'عرض وبحث وتصفية وإضافة وتعديل وحذف العناصر الأساسية مع الحفظ المحلي.' },
      { id: 'analytics', label: 'التقارير', icon: 'bar-chart-3', desc: 'إحصائيات وتوزيع البيانات مع أزرار تصدير JSON/CSV.' },
      { id: 'settings', label: 'الإعدادات', icon: 'settings', desc: 'تبديل الوضع الليلي/النهاري، مسح أو نسخ البيانات الاحتياطي، ومعلومات التطبيق.' }
    ]
  };
}

function parseComponentBlueprint(rawText, name, desc, pid) {
  try {
    let parsed = null;
    if (typeof extractJsonObject === 'function') {
      parsed = extractJsonObject(rawText);
    } else {
      let s = String(rawText || '')
        .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
        .replace(/```(?:json)?/gi, '')
        .replace(/```/g, '')
        .trim();
      const a = s.indexOf('{');
      const b = s.lastIndexOf('}');
      if (a === -1 || b <= a) return buildFallbackBlueprint(name, desc, pid);
      parsed = JSON.parse(s.slice(a, b + 1));
    }
    const rawScreens = Array.isArray(parsed.screens) ? parsed.screens : [];
    const seen = new Set();
    const screens = [];
    for (let i = 0; i < rawScreens.length && screens.length < 6; i++) {
      const item = rawScreens[i] || {};
      let id = sanitizeScreenId(item.id, i);
      while (seen.has(id)) id = id + '_' + (screens.length + 1);
      seen.add(id);
      screens.push({
        id,
        label: String(item.label || ('شاشة ' + (i + 1))).trim().slice(0, 18),
        icon: String(item.icon || 'layout-grid').replace(/[^a-z0-9-]/gi, '') || 'layout-grid',
        desc: String(item.desc || '').trim().slice(0, 260),
        reads: Array.isArray(item.reads) ? item.reads.map(sanitizeStateKeyName).filter(Boolean).slice(0, 4) : [],
        writes: Array.isArray(item.writes) ? item.writes.map(sanitizeStateKeyName).filter(Boolean).slice(0, 4) : []
      });
    }
    if (screens.length < 2) return buildFallbackBlueprint(name, desc, pid);
    const stateKeys = sanitizeStateKeys(parsed.stateKeys || parsed.dataModel, String(name || '') + ' ' + String(desc || ''));
    const sharedActions = Array.isArray(parsed.sharedActions)
      ? parsed.sharedActions.map(a => String(a || '').trim().slice(0, 80)).filter(Boolean).slice(0, 8)
      : [];
    return {
      title: String(parsed.title || name || 'تطبيق جديد').trim().slice(0, 60),
      accent: /^#[0-9a-f]{3,6}$/i.test(String(parsed.accent || '')) ? parsed.accent : '#06b6d4',
      storageKey: 'app_' + pid + '_state',
      sql: typeof parsed.sql === 'string' && parsed.sql.trim() ? parsed.sql.trim() : '-- Local-first modular app',
      stateKeys,
      sharedActions,
      screens
    };
  } catch (_) {
    return buildFallbackBlueprint(name, desc, pid);
  }
}

function buildComponentShellHtml(bp, useModernUi = true) {
  const safeTitle = escapeHtml(bp.title || 'تطبيق AppForge');
  const navButtons = bp.screens.map((sc, i) =>
    '      <button type="button" class="af-nav-btn' + (i === 0 ? ' active' : '') + '" data-af-screen="' + escapeHtml(sc.id) + '" onclick="switchAfScreen(\'' + escapeHtml(sc.id) + '\')">'
    + (useModernUi ? '<i data-lucide="' + escapeHtml(sc.icon || 'layout-grid') + '" class="w-4 h-4"></i>' : '<span>•</span>')
    + '<span>' + escapeHtml(sc.label) + '</span></button>'
  ).join('\n');

  const sections = bp.screens.map((sc, i) =>
    '    <section id="screen-' + escapeHtml(sc.id) + '" class="af-screen' + (i === 0 ? ' active' : '') + '" data-screen-title="' + escapeHtml(sc.label) + '"></section>'
  ).join('\n');

  const libs = useModernUi
    ? '  <script src="https://cdn.tailwindcss.com"><\/script>\n  <script src="https://unpkg.com/lucide@latest"><\/script>\n'
    : '';
  const font = '  <link rel="preconnect" href="https://fonts.googleapis.com">\n  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap">\n';
  const scriptTags = ['core.js']
    .concat(bp.screens.map(sc => 'screen-' + sc.id + '.js'))
    .concat(['app.js'])
    .map(f => '  <script src="' + escapeHtml(f) + '"><\/script>')
    .join('\n');

  return '<!DOCTYPE html>\n'
    + '<html lang="ar" dir="rtl">\n'
    + '<head>\n'
    + '  <meta charset="UTF-8">\n'
    + '  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
    + '  <meta name="theme-color" content="#070b14">\n'
    + '  <link rel="manifest" href="manifest.json">\n'
    + '  <title>' + safeTitle + '</title>\n'
    + font + libs
    + '  <link rel="stylesheet" href="style.css">\n'
    + '</head>\n'
    + '<body class="af-dark">\n'
    + '  <div class="af-shell">\n'
    + '    <header class="af-header">\n'
    + '      <div class="af-brand">\n'
    + '        <div class="af-logo">' + escapeHtml((bp.title || 'ت').trim().slice(0, 1)) + '</div>\n'
    + '        <div class="af-brand-txt"><h1>' + safeTitle + '</h1><span id="afActiveScreenLabel">' + escapeHtml(bp.screens[0].label) + '</span></div>\n'
    + '      </div>\n'
    + '      <div class="af-head-actions">\n'
    + '        <button type="button" class="af-icon-btn" id="afThemeBtn" onclick="toggleAfTheme()" title="تبديل المظهر">' + (useModernUi ? '<i data-lucide="moon" class="w-4 h-4"></i>' : '🌓') + '</button>\n'
    + '      </div>\n'
    + '    </header>\n'
    + '    <main class="af-main">\n'
    + sections + '\n'
    + '    </main>\n'
    + '    <nav class="af-bottom-nav" aria-label="التنقل الرئيسي">\n'
    + navButtons + '\n'
    + '    </nav>\n'
    + '  </div>\n'
    + '  <div id="afToast" class="af-toast" role="status" aria-live="polite"></div>\n'
    + '  <div id="afModalOverlay" class="af-modal-overlay" onclick="if(event.target===this)afCloseModal()">\n'
    + '    <div class="af-modal-box" role="dialog" aria-modal="true">\n'
    + '      <h3 id="afModalTitle"></h3>\n'
    + '      <div id="afModalBody"></div>\n'
    + '      <div class="af-modal-actions">\n'
    + '        <button type="button" class="af-btn af-btn-ghost" onclick="afCloseModal()">إلغاء</button>\n'
    + '        <button type="button" class="af-btn af-btn-primary" id="afModalConfirmBtn">تأكيد</button>\n'
    + '      </div>\n'
    + '    </div>\n'
    + '  </div>\n'
    + scriptTags + '\n'
    + '</body>\n'
    + '</html>\n';
}

function buildComponentBaseCss(bp) {
  const accent = bp.accent || '#06b6d4';
  return [
    ':root{--af-bg:#070b14;--af-card:#0f172a;--af-card2:#131d33;--af-line:#1e293b;--af-text:#f1f5f9;--af-muted:#94a3b8;--af-accent:' + accent + ';--af-ok:#10b981;--af-warn:#f59e0b;--af-err:#ef4444;}',
    'body.af-light{--af-bg:#f8fafc;--af-card:#ffffff;--af-card2:#f1f5f9;--af-line:#cbd5e1;--af-text:#0f172a;--af-muted:#475569;}',
    '*{box-sizing:border-box;}',
    'html,body{margin:0;padding:0;min-height:100dvh;background:var(--af-bg);color:var(--af-text);font-family:"Cairo",system-ui,sans-serif;overflow-x:hidden;}',
    '.af-shell{min-height:100dvh;display:flex;flex-direction:column;}',
    '.af-header{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 14px 10px;background:color-mix(in srgb,var(--af-card) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--af-line);}',
    '.af-brand{display:flex;align-items:center;gap:10px;min-width:0;}',
    '.af-logo{width:36px;height:36px;border-radius:12px;background:var(--af-accent);color:#041019;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;}',
    '.af-brand-txt{min-width:0;}.af-brand-txt h1{margin:0;font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.af-brand-txt span{display:block;font-size:11px;color:var(--af-muted);}',
    '.af-icon-btn{width:36px;height:36px;border-radius:10px;border:1px solid var(--af-line);background:var(--af-card2);color:var(--af-text);display:flex;align-items:center;justify-content:center;cursor:pointer;}',
    '.af-main{flex:1 1 auto;width:100%;max-width:960px;margin:0 auto;padding:12px 12px calc(88px + env(safe-area-inset-bottom));min-width:0;}',
    '.af-screen{display:none;}.af-screen.active{display:block;}',
    '.af-card{background:var(--af-card);border:1px solid var(--af-line);border-radius:16px;padding:14px;margin-bottom:12px;}',
    '.af-card h2{margin:0 0 8px;font-size:15px;font-weight:800;}.af-muted{color:var(--af-muted);font-size:12px;}',
    '.af-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}@media(min-width:640px){.af-grid{grid-template-columns:repeat(4,minmax(0,1fr));}}',
    '.af-stat{background:var(--af-card2);border:1px solid var(--af-line);border-radius:12px;padding:10px;min-width:0;}.af-stat small{display:block;color:var(--af-muted);font-size:11px;}.af-stat strong{font-size:18px;font-weight:800;unicode-bidi:isolate;direction:ltr;display:inline-block;}',
    'input,select,textarea{width:100%;max-width:100%;box-sizing:border-box;background:var(--af-card2);color:var(--af-text);border:1px solid var(--af-line);border-radius:12px;padding:10px 12px;font-size:16px;font-family:inherit;outline:none;}',
    'input:focus,select:focus,textarea:focus{border-color:var(--af-accent);}',
    '.af-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--af-line);border-radius:12px;padding:9px 14px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;}',
    '.af-btn-primary{background:var(--af-accent);color:#041019;border-color:transparent;}.af-btn-ghost{background:var(--af-card2);color:var(--af-text);}.af-btn-danger{background:rgba(239,68,68,.15);color:var(--af-err);border-color:rgba(239,68,68,.4);}',
    '.af-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
    '.af-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:var(--af-card2);border:1px solid var(--af-line);margin-top:8px;flex-wrap:wrap;}',
    '.af-badge{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid var(--af-line);color:var(--af-accent);}',
    '.af-bottom-nav{position:fixed;bottom:0;left:0;right:0;z-index:25;display:flex;align-items:stretch;gap:2px;padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:color-mix(in srgb,var(--af-card) 96%,transparent);backdrop-filter:blur(10px);border-top:1px solid var(--af-line);overflow-x:auto;}',
    '.af-nav-btn{flex:1 0 64px;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:0;background:transparent;color:var(--af-muted);font-family:inherit;font-size:11px;font-weight:700;padding:6px 4px;border-radius:10px;cursor:pointer;white-space:nowrap;}',
    '.af-nav-btn.active{color:var(--af-accent);background:color-mix(in srgb,var(--af-accent) 14%,transparent);}',
    '.af-toast{position:fixed;bottom:calc(78px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:60;display:none;max-width:90vw;padding:9px 14px;border-radius:12px;background:var(--af-card);border:1px solid var(--af-accent);color:var(--af-text);font-size:12px;font-weight:700;box-shadow:0 8px 28px rgba(0,0,0,.35);}',
    '.af-toast.show{display:block;}',
    '.af-modal-overlay{position:fixed;inset:0;z-index:55;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.55);}',
    '.af-modal-overlay.show{display:flex;}',
    '.af-modal-box{width:100%;max-width:440px;max-height:86dvh;overflow-y:auto;background:var(--af-card);border:1px solid var(--af-line);border-radius:16px;padding:16px;}',
    '.af-modal-box h3{margin:0 0 8px;font-size:15px;}.af-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:12px;}'
  ].join('\n');
}

function buildComponentCoreJs(bp, primaryTable, useSupabase) {
  const keyLit = JSON.stringify(bp.storageKey);
  const tableLit = JSON.stringify(primaryTable || 'items');
  const titleLit = JSON.stringify(bp.title || 'تطبيق');
  const seedObj = Object.assign({}, bp.stateKeys || {}, { settings: { theme: 'dark' }, meta: { updatedAt: '' } });
  const seedLit = JSON.stringify(seedObj);
  const primaryListKeyLit = JSON.stringify(getPrimaryListKey(bp));
  return [
    '// Core runtime generated deterministically by AppForge Component Engine (Domain Contract Edition)',
    'var AF_STORAGE_KEY = ' + keyLit + ';',
    'var AF_PRIMARY_TABLE = ' + tableLit + ';',
    'var AF_PRIMARY_LIST = ' + primaryListKeyLit + ';',
    'var AF_APP_TITLE = ' + titleLit + ';',
    'var AF_SEED_STATE = ' + seedLit + ';',
    'window.afState = JSON.parse(JSON.stringify(AF_SEED_STATE));',
    'function escapeHtml(s){return String(s==null?"":s).replace(/[&<>"\x27]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","\x27":"&#39;"}[c];});}',
    'function afUid(p){return (p||"id")+"_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,6);}',
    'function afGetList(key){var k=key||AF_PRIMARY_LIST;if(!window.afState||typeof window.afState!=="object")window.afState=JSON.parse(JSON.stringify(AF_SEED_STATE));if(!Array.isArray(window.afState[k]))window.afState[k]=[];return window.afState[k];}',
    'function afToast(msg){var el=document.getElementById("afToast");if(!el)return;el.textContent=String(msg||"");el.classList.add("show");clearTimeout(afToast._t);afToast._t=setTimeout(function(){el.classList.remove("show");},2600);}',
    'var _afModalCb=null;',
    'function afModal(opts){opts=opts||{};var ov=document.getElementById("afModalOverlay");if(!ov)return;var t=document.getElementById("afModalTitle");var b=document.getElementById("afModalBody");var btn=document.getElementById("afModalConfirmBtn");if(t)t.textContent=opts.title||"تنبيه";if(b)b.innerHTML=opts.html||("<p class=\\"af-muted\\">"+escapeHtml(opts.desc||"")+"</p>");if(btn){btn.textContent=opts.confirmText||"تأكيد";btn.onclick=function(){if(typeof _afModalCb==="function")_afModalCb();};}_afModalCb=opts.onConfirm||afCloseModal;ov.classList.add("show");}',
    'function afCloseModal(){var ov=document.getElementById("afModalOverlay");ov?.classList.remove("show");_afModalCb=null;}',
    'function afApplyTheme(theme){var isLight=theme==="light";document.body?.classList.toggle("af-light",isLight);document.body?.classList.toggle("af-dark",!isLight);if(window.afState&&window.afState.settings)window.afState.settings.theme=isLight?"light":"dark";}',
    'function toggleAfTheme(){var next=(window.afState&&window.afState.settings&&window.afState.settings.theme==="light")?"dark":"light";afApplyTheme(next);afSave();afToast(next==="light"?"تم تفعيل الوضع النهاري":"تم تفعيل الوضع الليلي");}',
    'function afSave(){try{window.afState.meta=window.afState.meta||{};window.afState.meta.updatedAt=new Date().toISOString();localStorage.setItem(AF_STORAGE_KEY,JSON.stringify(window.afState));' + (useSupabase ? 'var _lst=afGetList();if(window.afDB&&window.afDB.table&&_lst[0]){window.afDB.table(AF_PRIMARY_TABLE).add(_lst[0]).catch(function(){});}' : '') + '}catch(_){}}',
    'function afFormatDate(v){try{if(!v)return "";var d=new Date(v);if(isNaN(d.getTime()))return String(v);return d.toLocaleDateString("ar-IQ",{year:"numeric",month:"short",day:"numeric"});}catch(_){return String(v||"");}}',
    'function afLoad(){try{var raw=localStorage.getItem(AF_STORAGE_KEY);if(raw){var p=JSON.parse(raw);if(p&&typeof p==="object")window.afState=Object.assign(JSON.parse(JSON.stringify(AF_SEED_STATE)),p);}}catch(_){}if(!window.afState.settings)window.afState.settings={theme:"dark"};afApplyTheme(window.afState.settings.theme);}',
    'function afRefreshIcons(){try{if(window.lucide&&typeof window.lucide.createIcons==="function")window.lucide.createIcons();}catch(_){}}',
    'function switchAfScreen(id){var secs=document.querySelectorAll(".af-screen");secs.forEach(function(s){s.classList.toggle("active",s.id==="screen-"+id);});document.querySelectorAll(".af-nav-btn").forEach(function(b){b.classList.toggle("active",b.getAttribute("data-af-screen")===id);});var activeSec=document.getElementById("screen-"+id);var lbl=document.getElementById("afActiveScreenLabel");if(lbl&&activeSec)lbl.textContent=activeSec.getAttribute("data-screen-title")||id;var fn=window["afRender_"+id];if(typeof fn==="function"){try{fn();}catch(e){afToast("خطأ بالشاشة: "+e.message);}}afRefreshIcons();}',
    'function afExportJson(){try{var blob=new Blob([JSON.stringify(window.afState,null,2)],{type:"application/json"});var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=AF_STORAGE_KEY+".json";a.click();URL.revokeObjectURL(a.href);afToast("تم تصدير البيانات كـ JSON ✓");}catch(_){afToast("تعذّر التصدير");}}'
  ].join('\n');
}

function buildFallbackScreenJs(sc, bp) {
  const fnName = 'afRender_' + sc.id;
  const listKey = (sc && Array.isArray(sc.reads) && bp && bp.stateKeys && Array.isArray(bp.stateKeys[sc.reads[0]]))
    ? sc.reads[0]
    : getPrimaryListKey(bp);
  const keyLit = JSON.stringify(listKey);
  return [
    'window.' + fnName + ' = function(){',
    '  var root = document.getElementById("screen-' + sc.id + '");',
    '  if (!root) return;',
    '  var list = afGetList(' + keyLit + ');',
    '  root.innerHTML = "<div class=\\"af-card\\"><h2>' + escapeHtml(sc.label).replace(/"/g, '\\"') + '</h2><p class=\\"af-muted\\">' + escapeHtml(sc.desc || 'شاشة جاهزة للتطوير').replace(/"/g, '\\"') + '</p>"',
    '    + "<div class=\\"af-grid\\" style=\\"margin-top:10px;\\"><div class=\\"af-stat\\"><small>' + escapeHtml(listKey) + '</small><strong>" + list.length + "</strong></div></div></div>"',
    '    + "<div class=\\"af-card\\"><div class=\\"af-row\\"><input id=\\"inp_' + sc.id + '\\" placeholder=\\"أضف سجلاً جديداً...\\" style=\\"flex:1 1 160px;\\"><button type=\\"button\\" class=\\"af-btn af-btn-primary\\" onclick=\\"afQuickAdd_' + sc.id + '()\\">إضافة</button></div>"',
    '    + list.slice(0,12).map(function(x){ var lbl = x.title || x.name || x.flowTitle || x.id || "سجل"; var meta = x.note || x.desc || (x.createdAt ? afFormatDate(x.createdAt) : ""); return "<div class=\\"af-item\\"><div><strong>" + escapeHtml(lbl) + "</strong><div class=\\"af-muted\\">" + escapeHtml(meta) + "</div></div><span class=\\"af-badge\\">" + escapeHtml(x.status || x.type || "نشط") + "</span></div>"; }).join("")',
    '    + "</div>";',
    '};',
    'window.afQuickAdd_' + sc.id + ' = function(){',
    '  var inp = document.getElementById("inp_' + sc.id + '");',
    '  var val = inp ? inp.value.trim() : "";',
    '  if (!val) return afToast("أدخل اسماً أولاً");',
    '  afGetList(' + keyLit + ').unshift({ id: afUid("rec"), title: val, name: val, status: "نشط", note: "أُضيف من شاشة ' + escapeHtml(sc.label).replace(/"/g, '\\"') + '", createdAt: new Date().toISOString() });',
    '  afSave(); afToast("تمت الإضافة ✓"); window.' + fnName + '();',
    '};'
  ].join('\n');
}

function buildComponentBootstrapJs(bp) {
  const firstId = JSON.stringify(bp.screens[0].id);
  return [
    'document.addEventListener("DOMContentLoaded", function(){',
    '  afLoad();',
    '  switchAfScreen(' + firstId + ');',
    '  afRefreshIcons();',
    '});'
  ].join('\n');
}

function cleanModuleJsOutput(rawText) {
  let code = String(rawText || '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:js|javascript)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/^<script[^>]*>/i, '')
    .replace(/<\/script>\s*$/i, '')
    .trim();
  // Remove closing script tag leaks safely if model wrote them
  if (/<\/script\s*>/i.test(code)) {
    code = code.replace(/<\/script\s*>/gi, '<\\/script>');
  }
  return code;
}

function validateComponentModuleJs(code) {
  const txt = String(code || '').trim();
  if (!txt || txt.length < 40) return 'الملف قصير جداً أو فارغ';
  if (/\b(?:alert|prompt|confirm)\s*\(/.test(txt)) return 'يحتوي على alert/prompt/confirm ممنوعة';
  try {
    new Function(txt);
    return '';
  } catch (e) {
    return 'خطأ صيغة JS: ' + e.message;
  }
}

async function runComponentByComponentBuild(gemKey, ctx, cb = {}) {
  const signal = ctx.signal || null;
  const lowCap = typeof isLowCapacityProxyActive === 'function' && isLowCapacityProxyActive();
  const trackModel = (m, isLite) => { if (cb.onModelUsed) cb.onModelUsed(m, isLite); };
  const progress = (pct, msg) => { if (cb.onProgress) cb.onProgress(pct, msg); };

  // 1) المخطط الصغير + هيكل البيانات المخصّص (Domain Blueprint JSON)
  progress(10, '🧱 1/4 تخطيط الشاشات وهيكل البيانات المخصّص (Blueprint)...');
  const bpPrompt = 'المشروع: ' + ctx.name + '\nالوصف: ' + (typeof compactLargePrompt === 'function' ? compactLargePrompt(ctx.desc, lowCap ? 1800 : 3500) : ctx.desc) + '\n'
    + 'صمّم هيكل بيانات مخصّص يناسب فكرة التطبيق (مثل flows/connectors/logs للأتمتة، أو products/cart/orders للمتجر — لا تضع items عامة إلا عند الضرورة) وقسّم التطبيق إلى 4 أو 5 شاشات.\n'
    + 'أعد JSON صرف فقط:\n'
    + '{"title":"اسم التطبيق","accent":"#06b6d4","sql":"-- SQL","stateKeys":{"key1":[{"id":"a1","title":"...","createdAt":"2026-12-30T12:00:00Z"}]},"sharedActions":["afDoThing()"],"screens":[{"id":"home","label":"الرئيسية","icon":"home","desc":"وظائف الشاشة","reads":["key1"],"writes":["key1"]}]}';

  let bp = buildFallbackBlueprint(ctx.name, ctx.desc, ctx.pid);
  try {
    const rBp = await callAiWithAutoContinue(gemKey, bpPrompt, {
      signal,
      temperature: 0.2,
      maxOutputTokens: 2048,
      maxContinuations: 0,
      queueGapMs: 1200,
      systemPrompt: COMP_SYS_BLUEPRINT,
      onUsedModel: trackModel
    });
    bp = parseComponentBlueprint(rBp.text, ctx.name, ctx.desc, ctx.pid);
  } catch (bpErr) {
    if (bpErr && bpErr.name === 'AbortError') throw bpErr;
    logDiag('[ComponentEngine] Blueprint fallback used: ' + bpErr.message);
  }
  if (ctx.useEcosystem && typeof ensureEcosystemPrefixInSql === 'function') {
    bp.sql = ensureEcosystemPrefixInSql(bp.sql, ctx.ecoPrefix || 'eco_');
  }
  const primaryTable = (typeof extractPrimaryTableName === 'function' ? extractPrimaryTableName(bp.sql) : '') || getPrimaryListKey(bp);

  // 2) الهيكل والأساس الحتمي (0 أخطاء!)
  progress(24, '🎨 2/4 تجهيز القالب الرئيسي (index.html + style.css + core.js)...');
  const files = {
    'index.html': buildComponentShellHtml(bp, ctx.useModernUi !== false),
    'style.css': buildComponentBaseCss(bp),
    'core.js': buildComponentCoreJs(bp, primaryTable, ctx.useSupabase),
    'schema.sql': bp.sql || '-- Local-first app'
  };

  // تحسين اختياري خفيف للألوان فقط إن كان المستخدم حدّد ستايل خاص
  if (ctx.style) {
    try {
      const cssRes = await callAiWithAutoContinue(gemKey, 'أضف تنسيقات تحسين لستايل: ' + ctx.style + '\nفوق متغيرات :root (--af-bg, --af-card, --af-card2, --af-line, --af-text, --af-accent). أعد CSS إضافي قصير فقط (أقل من 45 سطراً).', {
        signal,
        temperature: 0.3,
        maxOutputTokens: 1024,
        maxContinuations: 0,
        queueGapMs: 1200,
        systemPrompt: COMP_SYS_CSS,
        onUsedModel: trackModel
      });
      const extraCss = String(cssRes.text || '').replace(/```(?:css)?/gi, '').replace(/```/g, '').trim();
      if (extraCss && !/<html|<script/i.test(extraCss)) {
        files['style.css'] += '\n/* Theme enhancement */\n' + extraCss;
      }
    } catch (_) {}
  }

  // 3) بناء كل شاشة كملف منفصل screen-<id>.js مع تمرير العقد المشترك بين الشاشات!
  const screenCount = bp.screens.length;
  const builtScreens = [];
  const discoveredFns = [];
  for (let i = 0; i < screenCount; i++) {
    if (signal && signal.aborted) {
      const ae = new Error('تم إيقاف التوليد');
      ae.name = 'AbortError';
      throw ae;
    }
    const sc = bp.screens[i];
    const pct = 30 + Math.round(((i + 1) / screenCount) * 58);
    progress(pct, '🧩 3/4 بناء شاشة «' + sc.label + '» (' + (i + 1) + '/' + screenCount + ') — screen-' + sc.id + '.js...');

    const contractText = buildCompactStateContract(bp, discoveredFns);
    const scPrompt = 'التطبيق: ' + bp.title + ' | الفكرة: ' + String(ctx.desc || '').slice(0, 320) + '\n'
      + 'المطلوب بناء ملف screen-' + sc.id + '.js لشاشة «' + sc.label + '» فقط:\n'
      + sc.desc + '\n'
      + (sc.reads && sc.reads.length ? ('تقرأ من: ' + sc.reads.join(', ') + ' | ') : '')
      + (sc.writes && sc.writes.length ? ('تكتب في: ' + sc.writes.join(', ') + '\n') : '\n')
      + contractText
      + 'الأدوات الجاهزة: afGetList(key)، afSave()، afFormatDate(v)، escapeHtml(s)، afUid()، afToast(msg)، afModal({title,html,confirmText,onConfirm})، toggleAfTheme()، afExportJson()، switchAfScreen(id).\n'
      + 'عرّف window.afRender_' + sc.id + ' = function() { var root = document.getElementById("screen-' + sc.id + '"); ... }.\n'
      + 'استخدم كلاسات .af-card, .af-grid, .af-stat, .af-item, .af-btn, .af-btn-primary, .af-btn-ghost, .af-btn-danger, .af-row, .af-badge, .af-muted.\n'
      + 'لا تستخدم alert/prompt/confirm. كل زر ونموذج يجب أن يعمل فعلياً ويحفظ في afSave().';

    let finalScreenJs = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await callAiWithAutoContinue(gemKey, scPrompt, {
          signal,
          heavy: true,
          temperature: attempt === 1 ? 0.25 : 0.1,
          maxOutputTokens: 8192,
          maxContinuations: 1,
          queueGapMs: 1400,
          systemPrompt: COMP_SYS_SCREEN,
          onUsedModel: trackModel
        });
        const candidate = cleanModuleJsOutput(res.text);
        const err = validateComponentModuleJs(candidate);
        if (!err && new RegExp('afRender_' + sc.id).test(candidate)) {
          finalScreenJs = candidate;
          break;
        }
        logDiag('[ComponentEngine] Screen ' + sc.id + ' attempt ' + attempt + ' issue: ' + (err || 'missing afRender_' + sc.id));
      } catch (scErr) {
        if (scErr && scErr.name === 'AbortError') throw scErr;
        logDiag('[ComponentEngine] Screen ' + sc.id + ' error: ' + scErr.message);
      }
    }
    const chosenCode = finalScreenJs || buildFallbackScreenJs(sc, bp);
    files['screen-' + sc.id + '.js'] = chosenCode;
    extractExportedWindowFns(chosenCode).forEach(fn => {
      if (!discoveredFns.includes(fn)) discoveredFns.push(fn);
    });
    builtScreens.push(sc.id + (finalScreenJs ? '✓' : '(قالب)'));
  }

  // 4) التجميع النهائي (app.js)
  progress(92, '🔗 4/4 تجميع الملفات وربط ' + screenCount + ' شاشات...');
  files['app.js'] = buildComponentBootstrapJs(bp);
  const planSummary = 'معمارية مقسّمة بعقد بيانات مشترك (' + Object.keys(bp.stateKeys || {}).join(', ') + '):\n'
    + bp.screens.map(s => '- screen-' + s.id + '.js (' + s.label + '): ' + s.desc).join('\n');

  logDiag('[ComponentEngine] Built ' + Object.keys(files).length + ' files (keys=' + Object.keys(bp.stateKeys || {}).join(',') + ') -> ' + builtScreens.join(', '));
  return {
    files,
    sql: files['schema.sql'],
    plan: planSummary,
    blueprint: bp
  };
}

async function generateComponentProject() {
  if (typeof hasAnyAiKey === 'function' && !hasAnyAiKey()) {
    go('vSettings');
    return toast('فعّل البروكسي السحابي أو أضف مفتاح AI في الإعدادات أولاً');
  }
  const name = document.getElementById('pName')?.value.trim() || 'تطبيق جديد';
  const desc = document.getElementById('pDesc')?.value.trim() || '';
  if (!desc) return toast('اكتب وصف فكرة التطبيق أولاً');
  const domain = document.getElementById('pDomain')?.value || 'عام';
  const style = document.getElementById('pStyle')?.value || '';
  const useSupabase = !!document.getElementById('optSupabase')?.checked;
  const useAuth = !!document.getElementById('optAuth')?.checked;
  const useModernUi = document.getElementById('optTailwind') ? !!document.getElementById('optTailwind').checked : true;
  const useEcosystem = !!document.getElementById('optEcosystem')?.checked;
  const ecoPrefix = String(document.getElementById('ecoPrefix')?.value || 'eco_').trim() || 'eco_';
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  const pid = 'p_' + Date.now();

  if (generateComponentProject._ctrl) {
    try { generateComponentProject._ctrl.abort(); } catch (_) {}
  }
  const ctrl = new AbortController();
  generateComponentProject._ctrl = ctrl;

  let usedLite = false;
  let lastModel = '';
  const trackModel = (m, isLite) => {
    if (m) lastModel = m;
    if (isLite || (typeof isLiteModel === 'function' && isLiteModel(m))) usedLite = true;
  };

  setLiteModelWarning(false, '');
  setGenProgress(true, 5, '🧱 تشغيل محرك البناء شاشة بشاشة...');
  try {
    const out = await runComponentByComponentBuild(gemKey, {
      pid, name, desc, domain, style, useSupabase, useAuth, useModernUi, useEcosystem, ecoPrefix,
      signal: ctrl.signal
    }, {
      onModelUsed: trackModel,
      onProgress: (pct, msg) => setGenProgress(true, pct, msg)
    });

    const project = {
      id: pid,
      name,
      domain,
      desc,
      source: 'component-engine',
      version: 1,
      usedModel: lastModel,
      usedLiteModel: usedLite,
      useSupabase,
      useAuth,
      useModernUi,
      useEcosystem,
      ecoPrefix,
      engine: selectedEngine || 'vanilla',
      preset: selectedPreset || 'webapp',
      files: out.files,
      sql: out.sql,
      plan: out.plan,
      assets: [],
      updatedAt: new Date().toLocaleString('ar-IQ')
    };
    if (typeof ensureGoldStandardProjectFiles === 'function') ensureGoldStandardProjectFiles(project);
    project.code = compileProjectBundle(project);

    if (typeof ensureDbReady === 'function') await ensureDbReady();
    await idbPut('projects', project);
    const savedBack = await idbGet('projects', project.id);
    if (!savedBack || savedBack.id !== project.id) {
      throw new Error('لم يتم التحقق من حفظ المشروع داخل IndexedDB');
    }
    if (typeof saveProjectSnapshot === 'function') await saveProjectSnapshot(project, 'بناء شاشة بشاشة (' + Object.keys(out.files).length + ' ملفات)');
    if (useEcosystem && typeof registerProjectInEcosystem === 'function') await registerProjectInEcosystem(project);
    if (typeof renderProjects === 'function') await renderProjects();
    if (typeof refreshIdbCounterUI === 'function') await refreshIdbCounterUI();

    setLiteModelWarning(usedLite, lastModel);
    setGenProgress(true, 100, '🎉 تم بناء ' + Object.keys(out.files).length + ' ملفات بنجاح! جارٍ فتح الاستوديو...');
    logDiag('[ComponentEngine] Saved & verified "' + name + '" (' + Object.keys(out.files).length + ' files, model=' + lastModel + ').');
    toast('🧱 تم بناء «' + name + '» (' + Object.keys(out.files).length + ' ملفات منظمة) بنجاح!');
    setTimeout(() => { setGenProgress(false, 0, ''); openInStudio(project); }, 350);
  } catch (e) {
    setGenProgress(false, 0, '');
    if (e && e.name === 'AbortError') return toast('تم إيقاف البناء');
    logDiag('[ComponentEngine] ERROR: ' + e.message);
    toast('تعذّر البناء شاشة بشاشة: ' + e.message);
  } finally {
    if (generateComponentProject._ctrl === ctrl) generateComponentProject._ctrl = null;
  }
}
