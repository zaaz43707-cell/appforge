// === القوالب الهندسية الثابتة (Golden Templates — Phase 10) ===
// 4 تطبيقات عربية متكاملة، متعددة الملفات، أوفلاين 100% (بدون أي CDN خارجي)،
// جاهزة للعمل فوراً بدون استدعاء ذكاء اصطناعي أو أخطاء، وجاهزة للتصدير كمشروع Git نظيف وAPK.

const GOLDEN_ICONS_SVG = {
  grid: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  bag: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  cart: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  chart: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  users: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  box: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/></svg>',
  flow: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="12" cy="18" r="3"/><path d="M9 6h6"/><path d="M6 9v3a6 6 0 0 0 6 6"/><path d="M18 9v3a6 6 0 0 1-6 6"/></svg>',
  key: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="15" r="4"/><path d="M10.85 12.15L19 4"/><path d="M18 5l2 2"/><path d="M15 8l2 2"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M16 12h2"/><path d="M2 10h20"/></svg>'
};

const GOLDEN_BASE_CSS = `:root{
  --bg:#070b14;--panel:#0f172a;--panel2:#152038;--line:#1e293b;
  --text:#f8fafc;--muted:#94a3b8;--accent:#06b6d4;--ok:#10b981;
  --warn:#f59e0b;--bad:#ef4444;--r:14px;
}
body.af-light{
  --bg:#f1f5f9;--panel:#ffffff;--panel2:#e2e8f0;--line:#cbd5e1;
  --text:#0f172a;--muted:#475569;
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
html,body{margin:0;padding:0;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;direction:rtl;}
.af-header{
  position:sticky;top:0;z-index:20;background:var(--panel);
  border-bottom:1px solid var(--line);
  padding:calc(10px + env(safe-area-inset-top)) calc(14px + env(safe-area-inset-right)) 10px calc(14px + env(safe-area-inset-left));
  display:flex;align-items:center;justify-content:space-between;gap:10px;
}
.af-brand{min-width:0;}
.af-brand h1{margin:0;font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.af-brand small{display:block;font-size:11px;color:var(--muted);}
.af-hacts{display:flex;gap:6px;flex-shrink:0;}
.af-icon-btn{
  background:var(--panel2);color:var(--text);border:1px solid var(--line);
  border-radius:10px;width:36px;height:36px;display:inline-flex;align-items:center;justify-content:center;
  cursor:pointer;font-size:16px;
}
.af-main{
  max-width:720px;margin:0 auto;
  padding:12px calc(12px + env(safe-area-inset-right)) calc(88px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));
}
.af-screen{display:none;}
.af-screen.active{display:block;}
.af-card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:14px;margin-bottom:12px;}
.af-card h2,.af-card h3{margin:0 0 8px;font-size:15px;}
.af-row{display:flex;gap:8px;align-items:center;}
.af-wrap{flex-wrap:wrap;}
.af-between{justify-content:space-between;}
.af-grid-2{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
@media(max-width:420px){.af-grid-2{grid-template-columns:1fr 1fr;gap:8px;}}
.af-kpi{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:12px;min-width:0;}
.af-kpi small{display:block;color:var(--muted);font-size:11px;margin-bottom:4px;}
.af-kpi strong{font-size:18px;font-weight:900;color:var(--accent);direction:ltr;display:inline-block;}
.af-muted{color:var(--muted);font-size:12px;}
.af-input,.af-select,.af-textarea{
  width:100%;background:var(--bg);color:var(--text);border:1px solid var(--line);
  border-radius:10px;padding:10px 12px;font-size:16px;font-family:inherit;outline:none;margin-top:6px;
}
.af-input:focus,.af-select:focus,.af-textarea:focus{border-color:var(--accent);}
.af-textarea{min-height:84px;resize:vertical;}
.af-label{display:block;font-size:12px;color:var(--muted);margin-top:8px;font-weight:600;}
.af-btn{
  border:0;border-radius:10px;padding:10px 14px;font-size:13.5px;font-weight:800;
  cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:6px;
  transition:.15s;
}
.af-btn:active{transform:scale(.98);}
.af-btn-primary{background:var(--accent);color:#04202b;}
.af-btn-ok{background:var(--ok);color:#042016;}
.af-btn-warn{background:var(--warn);color:#201402;}
.af-btn-bad{background:var(--bad);color:#fff;}
.af-btn-ghost{background:var(--panel2);color:var(--text);border:1px solid var(--line);}
.af-btn-sm{padding:6px 10px;font-size:12px;border-radius:8px;}
.af-btn-block{width:100%;margin-top:10px;}
.af-chips{display:flex;gap:6px;overflow-x:auto;padding:4px 0 6px;scrollbar-width:none;}
.af-chips::-webkit-scrollbar{display:none;}
.af-chip{
  flex:0 0 auto;background:var(--panel2);color:var(--text);border:1px solid var(--line);
  padding:6px 12px;border-radius:99px;font-size:12px;font-weight:700;cursor:pointer;
}
.af-chip.active{background:var(--accent);color:#04202b;border-color:var(--accent);}
.af-item{
  background:var(--panel2);border:1px solid var(--line);border-radius:12px;
  padding:11px;margin-top:8px;overflow-wrap:anywhere;
}
.af-badge{
  display:inline-flex;align-items:center;padding:3px 8px;border-radius:99px;
  font-size:11px;font-weight:800;background:rgba(6,182,212,.15);color:var(--accent);
  border:1px solid rgba(6,182,212,.35);white-space:nowrap;
}
.af-badge-ok{background:rgba(16,185,129,.15);color:#34d399;border-color:rgba(16,185,129,.35);}
.af-badge-warn{background:rgba(245,158,11,.15);color:#fbbf24;border-color:rgba(245,158,11,.35);}
.af-badge-bad{background:rgba(239,68,68,.15);color:#f87171;border-color:rgba(239,68,68,.35);}
.af-bar{height:8px;background:var(--bg);border:1px solid var(--line);border-radius:99px;overflow:hidden;margin-top:8px;}
.af-bar>i{display:block;height:100%;background:var(--ok);border-radius:99px;transition:width .25s ease;}
.af-empty{text-align:center;color:var(--muted);padding:20px 10px;font-size:13px;}
.af-code{
  background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px;
  font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;direction:ltr;text-align:left;
  white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto;color:var(--text);
}
.af-bottom-nav{
  position:fixed;bottom:0;left:0;right:0;z-index:25;background:var(--panel);
  border-top:1px solid var(--line);display:flex;
  padding:6px 4px calc(6px + env(safe-area-inset-bottom));
}
.af-nav-btn{
  flex:1;min-width:0;border:0;background:transparent;color:var(--muted);
  display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 2px;
  font-size:10.5px;font-weight:700;cursor:pointer;font-family:inherit;
}
.af-nav-btn.active{color:var(--accent);}
.af-toast{
  position:fixed;top:calc(62px + env(safe-area-inset-top));left:50%;transform:translateX(-50%) translateY(-16px);
  background:var(--panel2);color:var(--text);border:1px solid var(--accent);
  border-radius:99px;padding:8px 16px;font-size:12.5px;font-weight:700;
  opacity:0;pointer-events:none;transition:.2s;z-index:60;max-width:92vw;text-align:center;
}
.af-toast.show{opacity:1;transform:translateX(-50%) translateY(0);}
.af-modal-ov{
  position:fixed;inset:0;background:rgba(2,6,23,.72);z-index:50;display:none;
  align-items:flex-end;justify-content:center;padding:12px;
}
.af-modal-ov.show{display:flex;}
.af-modal{
  width:100%;max-width:520px;max-height:85dvh;overflow:auto;background:var(--panel);
  border:1px solid var(--line);border-radius:18px;padding:16px;
}
`;

function buildGoldenCoreJs(storageKey, seedState, screenIds, defaultScreen) {
  const seedJson = JSON.stringify(seedState, null, 2);
  const idsJson = JSON.stringify(screenIds);
  return `// === النواة المشتركة للتطبيق (حفظ محلي + حماية + أدوات UI) ===
const AF_STORAGE_KEY = ${JSON.stringify(storageKey)};
const AF_SCREEN_IDS = ${idsJson};
const AF_DEFAULT_SCREEN = ${JSON.stringify(defaultScreen)};
const AF_SEED_STATE = ${seedJson};

function afCloneSeed() {
  return JSON.parse(JSON.stringify(AF_SEED_STATE));
}

function afLoadState() {
  try {
    const raw = localStorage.getItem(AF_STORAGE_KEY);
    if (!raw) return afCloneSeed();
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return Object.assign(afCloneSeed(), parsed);
    }
  } catch (_) {}
  return afCloneSeed();
}

let afState = afLoadState();
let afCurrentScreen = AF_DEFAULT_SCREEN;
let afModalConfirmFn = null;

function afSave() {
  try {
    localStorage.setItem(AF_STORAGE_KEY, JSON.stringify(afState));
  } catch (e) {
    afToast("تعذّر الحفظ المحلي: " + (e && e.message || e));
  }
}

function afUid(prefix) {
  return (prefix || "id") + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function afEsc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function(c) {
    return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
  });
}

function afNum(n, fallback) {
  const v = Number(n);
  return Number.isFinite(v) ? v : (fallback || 0);
}

function afMoney(n) {
  return afNum(n, 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function afFormatDate(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  try { return d.toLocaleDateString("ar-IQ"); } catch (_) { return d.toISOString().slice(0, 10); }
}

function afToast(msg) {
  const el = document.getElementById("afToast");
  if (!el) return;
  el.textContent = String(msg || "");
  el.classList?.add("show");
  clearTimeout(window.__afToastTimer);
  window.__afToastTimer = setTimeout(function() { el.classList?.remove("show"); }, 2600);
}

function afModal(opts) {
  const ov = document.getElementById("afModalOverlay");
  const titleEl = document.getElementById("afModalTitle");
  const bodyEl = document.getElementById("afModalBody");
  const btnEl = document.getElementById("afModalConfirm");
  if (!ov || !titleEl || !bodyEl || !btnEl) return;
  titleEl.textContent = (opts && opts.title) || "نافذة";
  bodyEl.innerHTML = (opts && opts.bodyHtml) || "";
  btnEl.textContent = (opts && opts.confirmText) || "حفظ";
  afModalConfirmFn = (opts && typeof opts.onConfirm === "function") ? opts.onConfirm : null;
  btnEl.style.display = afModalConfirmFn ? "inline-flex" : "none";
  ov.classList?.add("show");
}

function afCloseModal() {
  const ov = document.getElementById("afModalOverlay");
  if (ov) ov.classList?.remove("show");
  afModalConfirmFn = null;
}

function afConfirmModalAction() {
  if (typeof afModalConfirmFn === "function") {
    const res = afModalConfirmFn();
    if (res !== false) afCloseModal();
  }
}

function afToggleTheme() {
  const isLight = document.body.classList?.toggle("af-light");
  try { localStorage.setItem(AF_STORAGE_KEY + "_theme", isLight ? "light" : "dark"); } catch (_) {}
  afToast(isLight ? "الوضع النهاري ☀️" : "الوضع الليلي 🌙");
}

function afDownloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(function() { a.remove(); URL.revokeObjectURL(url); }, 1500);
}

function afExportJson(filename, data) {
  afDownloadText(filename || "backup.json", JSON.stringify(data || afState, null, 2), "application/json;charset=utf-8");
  afToast("تم تصدير النسخة الاحتياطية ✓");
}

function afExportCsv(filename, rows) {
  if (!Array.isArray(rows) || !rows.length) return afToast("لا توجد بيانات للتصدير");
  const keys = Object.keys(rows[0]);
  const esc = function(v) {
    const s = String(v == null ? "" : v).replace(/"/g, '""');
    return '"' + s + '"';
  };
  const lines = [keys.map(esc).join(",")];
  rows.forEach(function(r) { lines.push(keys.map(function(k) { return esc(r[k]); }).join(",")); });
  afDownloadText(filename || "data.csv", "\\uFEFF" + lines.join("\\n"), "text/csv;charset=utf-8");
  afToast("تم تصدير ملف CSV ✓");
}

async function afCopyText(text) {
  try {
    await navigator.clipboard.writeText(String(text || ""));
    afToast("تم النسخ ✓");
  } catch (_) {
    afToast("تعذّر النسخ التلقائي");
  }
}

function afGetByPath(obj, pathStr) {
  const clean = String(pathStr || "").trim();
  if (!clean) return undefined;
  return clean.split(".").reduce(function(acc, k) {
    if (acc == null) return undefined;
    return acc[k];
  }, obj);
}

function afRenderTpl(str, ctx) {
  return String(str == null ? "" : str).replace(/\\{\\{\\s*([^}]+?)\\s*\\}\\}/g, function(_, expr) {
    const val = afGetByPath(ctx, expr);
    if (val === undefined || val === null) return "";
    return typeof val === "object" ? JSON.stringify(val) : String(val);
  });
}

function afScreenEl(id) {
  return document.getElementById("screen-" + id);
}

function afSwitchScreen(id) {
  if (!AF_SCREEN_IDS.includes(id)) id = AF_DEFAULT_SCREEN;
  afCurrentScreen = id;
  AF_SCREEN_IDS.forEach(function(sid) {
    const sec = document.getElementById("screen-" + sid);
    if (sec) sec.classList?.toggle("active", sid === id);
    const btn = document.getElementById("nav-" + sid);
    if (btn) btn.classList?.toggle("active", sid === id);
  });
  const fn = window["afRender_" + id];
  if (typeof fn === "function") fn();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
`;
}

function buildGoldenShellFiles(cfg) {
  const screenIds = cfg.screens.map(s => s.id);
  const closeScript = '<' + '/script>';
  const navHtml = cfg.screens.map((s, i) =>
    `    <button type="button" class="af-nav-btn${i === 0 ? ' active' : ''}" id="nav-${s.id}" onclick="afSwitchScreen('${s.id}')">${GOLDEN_ICONS_SVG[s.icon] || GOLDEN_ICONS_SVG.grid}<span>${escapeHtml(s.label)}</span></button>`
  ).join('\n');
  const sectionsHtml = cfg.screens.map((s, i) =>
    `    <section id="screen-${s.id}" class="af-screen${i === 0 ? ' active' : ''}"></section>`
  ).join('\n');
  const scriptTags = ['core.js']
    .concat(cfg.screens.map(s => 'screen-' + s.id + '.js'))
    .concat(['app.js'])
    .map(f => `  <script src="${f}">${closeScript}`)
    .join('\n');

  const indexHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>${escapeHtml(cfg.title)}</title>
  <link rel="manifest" href="manifest.json">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="af-header">
    <div class="af-brand">
      <h1>${escapeHtml(cfg.emoji + ' ' + cfg.title)}</h1>
      <small>${escapeHtml(cfg.subtitle)}</small>
    </div>
    <div class="af-hacts">
      <button type="button" class="af-icon-btn" onclick="afExportJson('${cfg.id}-backup.json', afState)" title="نسخة احتياطية">💾</button>
      <button type="button" class="af-icon-btn" onclick="afToggleTheme()" title="تبديل المظهر">🌓</button>
    </div>
  </header>
  <main class="af-main">
${sectionsHtml}
  </main>
  <nav class="af-bottom-nav">
${navHtml}
  </nav>
  <div id="afToast" class="af-toast"></div>
  <div id="afModalOverlay" class="af-modal-ov" onclick="if(event.target===this)afCloseModal()">
    <div class="af-modal">
      <div class="af-row af-between" style="margin-bottom:8px;">
        <h3 id="afModalTitle" style="margin:0;"></h3>
        <button type="button" class="af-icon-btn" onclick="afCloseModal()">✕</button>
      </div>
      <div id="afModalBody"></div>
      <div class="af-row" style="margin-top:12px;">
        <button type="button" class="af-btn af-btn-primary" id="afModalConfirm" style="flex:1;" onclick="afConfirmModalAction()">حفظ</button>
        <button type="button" class="af-btn af-btn-ghost" onclick="afCloseModal()">إغلاق</button>
      </div>
    </div>
  </div>
${scriptTags}
</body>
</html>`;

  const files = {
    'index.html': indexHtml,
    'style.css': GOLDEN_BASE_CSS + (cfg.accent ? `\n:root{--accent:${cfg.accent};}\n` : '') + (cfg.extraCss || ''),
    'core.js': buildGoldenCoreJs(cfg.storageKey, cfg.seedState, screenIds, screenIds[0])
  };
  cfg.screens.forEach(s => {
    files['screen-' + s.id + '.js'] = cfg.screenModules[s.id];
  });
  files['app.js'] = `// === نقطة تشغيل التطبيق ===
window.addEventListener("error", function(ev) {
  if (ev && ev.message) afToast("تنبيه: " + ev.message);
});
window.addEventListener("unhandledrejection", function(ev) {
  const m = ev && ev.reason && (ev.reason.message || String(ev.reason));
  if (m) afToast("خطأ غير متوقع: " + m);
});
(function boot() {
  try {
    if (localStorage.getItem(AF_STORAGE_KEY + "_theme") === "light") {
      document.body.classList?.add("af-light");
    }
  } catch (_) {}
  afSwitchScreen(AF_DEFAULT_SCREEN);
})();
`;
  return files;
}

function buildGoldenStoreFiles(pid) {
  const nowIso = new Date().toISOString();
  return buildGoldenShellFiles({
    id: 'store',
    emoji: '🛒',
    title: 'متجري الذكي',
    subtitle: 'كتالوج · سلة · كوبونات · طلبات',
    accent: '#10b981',
    storageKey: 'app_' + pid + '_store',
    seedState: {
      currency: 'د.ع',
      categoryFilter: 'الكل',
      searchQuery: '',
      couponCode: '',
      products: [
        { id: 'p1', name: 'سماعة لاسلكية Pro', price: 35000, stock: 12, category: 'إلكترونيات', emoji: '🎧', createdAt: nowIso },
        { id: 'p2', name: 'ساعة ذكية رياضية', price: 55000, stock: 7, category: 'إلكترونيات', emoji: '⌚', createdAt: nowIso },
        { id: 'p3', name: 'حقيبة ظهر عملية', price: 28000, stock: 18, category: 'إكسسوارات', emoji: '🎒', createdAt: nowIso },
        { id: 'p4', name: 'شاحن سريع 65W', price: 22000, stock: 4, category: 'إلكترونيات', emoji: '🔋', createdAt: nowIso }
      ],
      cart: [],
      orders: []
    },
    screens: [
      { id: 'catalog', label: 'المنتجات', icon: 'bag' },
      { id: 'cart', label: 'السلة', icon: 'cart' },
      { id: 'orders', label: 'الطلبات', icon: 'list' },
      { id: 'stats', label: 'التقارير', icon: 'chart' }
    ],
    screenModules: {
      catalog: `window.afAddToCart = function(productId) {
  const p = (afState.products || []).find(function(x) { return x.id === productId; });
  if (!p) return;
  if (afNum(p.stock) <= 0) return afToast("المنتج غير متوفر حالياً");
  const existing = afState.cart.find(function(c) { return c.id === productId; });
  if (existing) {
    if (existing.qty >= afNum(p.stock)) return afToast("وصلت للكمية المتاحة بالمخزون");
    existing.qty++;
  } else {
    afState.cart.push({ id: p.id, name: p.name, price: afNum(p.price), qty: 1, emoji: p.emoji || "📦" });
  }
  afSave();
  afToast("أُضيف إلى السلة ✓");
  afRender_catalog();
};

window.afOpenProductForm = function(productId) {
  const p = productId ? afState.products.find(function(x) { return x.id === productId; }) : null;
  afModal({
    title: p ? "تعديل منتج" : "إضافة منتج جديد",
    bodyHtml:
      '<label class="af-label">اسم المنتج</label><input id="pfName" class="af-input" value="' + afEsc(p ? p.name : "") + '">' +
      '<label class="af-label">القسم</label><input id="pfCat" class="af-input" value="' + afEsc(p ? p.category : "عام") + '">' +
      '<div class="af-grid-2">' +
      '<div><label class="af-label">السعر</label><input id="pfPrice" type="number" class="af-input" value="' + afEsc(p ? p.price : "") + '"></div>' +
      '<div><label class="af-label">المخزون</label><input id="pfStock" type="number" class="af-input" value="' + afEsc(p ? p.stock : 10) + '"></div>' +
      '</div>' +
      '<label class="af-label">رمز/إيموجي</label><input id="pfEmoji" class="af-input" value="' + afEsc(p ? p.emoji : "📦") + '">',
    confirmText: p ? "حفظ التعديل" : "إضافة المنتج",
    onConfirm: function() {
      const name = String(document.getElementById("pfName")?.value || "").trim();
      const price = afNum(document.getElementById("pfPrice")?.value, 0);
      const stock = Math.max(0, Math.floor(afNum(document.getElementById("pfStock")?.value, 0)));
      const cat = String(document.getElementById("pfCat")?.value || "عام").trim() || "عام";
      const emoji = String(document.getElementById("pfEmoji")?.value || "📦").trim() || "📦";
      if (!name || price <= 0) { afToast("أدخل الاسم وسعراً صحيحاً"); return false; }
      if (p) {
        Object.assign(p, { name: name, price: price, stock: stock, category: cat, emoji: emoji });
      } else {
        afState.products.unshift({ id: afUid("pr"), name: name, price: price, stock: stock, category: cat, emoji: emoji, createdAt: new Date().toISOString() });
      }
      afSave();
      afRender_catalog();
      afToast("تم حفظ المنتج ✓");
    }
  });
};

window.afDeleteProduct = function(id) {
  afModal({
    title: "حذف المنتج",
    bodyHtml: '<p class="af-muted">هل تريد حذف هذا المنتج من المتجر؟</p>',
    confirmText: "حذف",
    onConfirm: function() {
      afState.products = afState.products.filter(function(p) { return p.id !== id; });
      afState.cart = afState.cart.filter(function(c) { return c.id !== id; });
      afSave();
      afRender_catalog();
      afToast("تم الحذف");
    }
  });
};

window.afRender_catalog = function() {
  const el = afScreenEl("catalog");
  if (!el) return;
  const cats = ["الكل"].concat(Array.from(new Set(afState.products.map(function(p) { return p.category || "عام"; }))));
  const q = String(afState.searchQuery || "").trim().toLowerCase();
  const filtered = afState.products.filter(function(p) {
    const okCat = afState.categoryFilter === "الكل" || p.category === afState.categoryFilter;
    const okQ = !q || String(p.name || "").toLowerCase().includes(q) || String(p.category || "").toLowerCase().includes(q);
    return okCat && okQ;
  });
  const cartQty = afState.cart.reduce(function(s, c) { return s + afNum(c.qty); }, 0);
  el.innerHTML =
    '<div class="af-card">' +
      '<div class="af-row af-between">' +
        '<h2>المنتجات (' + filtered.length + ')</h2>' +
        '<div class="af-row">' +
          '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afSwitchScreen(\\'cart\\')">🛒 ' + cartQty + '</button>' +
          '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afOpenProductForm()">+ منتج</button>' +
        '</div>' +
      '</div>' +
      '<input class="af-input" placeholder="ابحث عن منتج..." value="' + afEsc(afState.searchQuery || "") + '" oninput="afState.searchQuery=this.value;afRender_catalog()">' +
      '<div class="af-chips">' + cats.map(function(c) {
        return '<button type="button" class="af-chip' + (c === afState.categoryFilter ? ' active' : '') + '" onclick="afState.categoryFilter=' + JSON.stringify(c).replace(/"/g, "&quot;") + ';afRender_catalog()">' + afEsc(c) + '</button>';
      }).join("") + '</div>' +
    '</div>' +
    (filtered.length ? '<div class="af-grid-2">' + filtered.map(function(p) {
      const low = afNum(p.stock) <= 5;
      return '<div class="af-card" style="margin-bottom:0;text-align:center;">' +
        '<div style="font-size:36px;padding:6px 0;">' + afEsc(p.emoji || "📦") + '</div>' +
        '<strong style="display:block;font-size:13.5px;">' + afEsc(p.name) + '</strong>' +
        '<div class="af-muted" style="margin:3px 0;">' + afEsc(p.category) + '</div>' +
        '<div style="font-weight:900;color:var(--accent);margin:4px 0;">' + afMoney(p.price) + ' ' + afEsc(afState.currency) + '</div>' +
        '<span class="af-badge ' + (low ? 'af-badge-warn' : 'af-badge-ok') + '">مخزون: ' + afNum(p.stock) + '</span>' +
        '<button type="button" class="af-btn af-btn-ok af-btn-sm af-btn-block" onclick="afAddToCart(\\'' + p.id + '\\')">أضف للسلة</button>' +
        '<div class="af-row af-between" style="margin-top:6px;">' +
          '<button type="button" class="af-btn af-btn-ghost af-btn-sm" style="flex:1;" onclick="afOpenProductForm(\\'' + p.id + '\\')">تعديل</button>' +
          '<button type="button" class="af-btn af-btn-bad af-btn-sm" onclick="afDeleteProduct(\\'' + p.id + '\\')">🗑️</button>' +
        '</div>' +
      '</div>';
    }).join("") + '</div>' : '<div class="af-card af-empty">لا توجد منتجات مطابقة.</div>');
};`,
      cart: `window.afChangeCartQty = function(id, delta) {
  const idx = afState.cart.findIndex(function(c) { return c.id === id; });
  if (idx === -1) return;
  const item = afState.cart[idx];
  const prod = afState.products.find(function(p) { return p.id === id; });
  const next = afNum(item.qty) + delta;
  if (next <= 0) afState.cart.splice(idx, 1);
  else if (prod && next > afNum(prod.stock)) return afToast("لا يتوفر مخزون كافٍ");
  else item.qty = next;
  afSave();
  afRender_cart();
};

window.afCheckout = function() {
  if (!afState.cart.length) return afToast("السلة فارغة");
  const name = String(document.getElementById("coName")?.value || "").trim();
  const phone = String(document.getElementById("coPhone")?.value || "").trim();
  const addr = String(document.getElementById("coAddr")?.value || "").trim();
  if (!name || !phone) return afToast("أدخل اسم الزبون ورقم الهاتف");
  const sub = afState.cart.reduce(function(s, c) { return s + afNum(c.price) * afNum(c.qty); }, 0);
  const disc = String(afState.couponCode || "").trim().toUpperCase() === "SAVE10" ? Math.round(sub * 0.1) : 0;
  const total = Math.max(0, sub - disc);
  afState.cart.forEach(function(c) {
    const p = afState.products.find(function(x) { return x.id === c.id; });
    if (p) p.stock = Math.max(0, afNum(p.stock) - afNum(c.qty));
  });
  afState.orders.unshift({
    id: afUid("ord"),
    customer: name,
    phone: phone,
    address: addr,
    items: JSON.parse(JSON.stringify(afState.cart)),
    subtotal: sub,
    discount: disc,
    total: total,
    status: "جديد",
    createdAt: new Date().toISOString()
  });
  afState.cart = [];
  afState.couponCode = "";
  afSave();
  afToast("تم تأكيد الطلب بنجاح ✓");
  afSwitchScreen("orders");
};

window.afRender_cart = function() {
  const el = afScreenEl("cart");
  if (!el) return;
  const sub = afState.cart.reduce(function(s, c) { return s + afNum(c.price) * afNum(c.qty); }, 0);
  const hasCoupon = String(afState.couponCode || "").trim().toUpperCase() === "SAVE10";
  const disc = hasCoupon ? Math.round(sub * 0.1) : 0;
  const total = Math.max(0, sub - disc);
  el.innerHTML =
    '<div class="af-card"><h2>🛒 سلة المشتريات</h2>' +
      (afState.cart.length ? afState.cart.map(function(c) {
        return '<div class="af-item af-row af-between">' +
          '<div style="min-width:0;"><strong>' + afEsc(c.emoji || "📦") + ' ' + afEsc(c.name) + '</strong><div class="af-muted">' + afMoney(c.price) + ' × ' + afNum(c.qty) + ' = ' + afMoney(afNum(c.price) * afNum(c.qty)) + ' ' + afEsc(afState.currency) + '</div></div>' +
          '<div class="af-row">' +
            '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afChangeCartQty(\\'' + c.id + '\\',-1)">−</button>' +
            '<strong>' + afNum(c.qty) + '</strong>' +
            '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afChangeCartQty(\\'' + c.id + '\\',1)">+</button>' +
          '</div>' +
        '</div>';
      }).join("") : '<div class="af-empty">السلة فارغة — أضف منتجات من التبويب الأول.</div>') +
    '</div>' +
    (afState.cart.length ? '<div class="af-card">' +
      '<label class="af-label">كوبون خصم (جرّب SAVE10 لخصم 10%)</label>' +
      '<input class="af-input" dir="ltr" value="' + afEsc(afState.couponCode || "") + '" placeholder="SAVE10" oninput="afState.couponCode=this.value;afSave();afRender_cart()">' +
      '<div class="af-item">' +
        '<div class="af-row af-between"><span class="af-muted">المجموع</span><strong>' + afMoney(sub) + '</strong></div>' +
        (disc ? '<div class="af-row af-between"><span class="af-muted">الخصم</span><strong style="color:var(--ok);">−' + afMoney(disc) + '</strong></div>' : '') +
        '<div class="af-row af-between" style="margin-top:6px;font-size:16px;"><strong>الإجمالي</strong><strong style="color:var(--accent);">' + afMoney(total) + ' ' + afEsc(afState.currency) + '</strong></div>' +
      '</div>' +
      '<label class="af-label">اسم الزبون</label><input id="coName" class="af-input" placeholder="مثال: أحمد علي">' +
      '<label class="af-label">رقم الهاتف</label><input id="coPhone" class="af-input" dir="ltr" placeholder="0770...">' +
      '<label class="af-label">العنوان</label><input id="coAddr" class="af-input" placeholder="المدينة / المنطقة">' +
      '<button type="button" class="af-btn af-btn-ok af-btn-block" onclick="afCheckout()">✅ تأكيد الطلب وحفظه</button>' +
    '</div>' : '');
};`,
      orders: `window.afCycleOrderStatus = function(id) {
  const o = afState.orders.find(function(x) { return x.id === id; });
  if (!o) return;
  const seq = ["جديد", "قيد التجهيز", "تم التسليم"];
  o.status = seq[(seq.indexOf(o.status) + 1) % seq.length];
  afSave();
  afRender_orders();
};

window.afDeleteOrder = function(id) {
  afState.orders = afState.orders.filter(function(x) { return x.id !== id; });
  afSave();
  afRender_orders();
  afToast("تم حذف الطلب");
};

window.afRender_orders = function() {
  const el = afScreenEl("orders");
  if (!el) return;
  el.innerHTML = '<div class="af-card"><div class="af-row af-between"><h2>📦 الطلبات (' + afState.orders.length + ')</h2>' +
    '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afExportCsv(\\'orders.csv\\', afState.orders)">CSV</button></div>' +
    (afState.orders.length ? afState.orders.map(function(o) {
      const cls = o.status === "تم التسليم" ? "af-badge-ok" : (o.status === "قيد التجهيز" ? "af-badge-warn" : "");
      return '<div class="af-item">' +
        '<div class="af-row af-between"><strong>' + afEsc(o.customer) + '</strong><span class="af-badge ' + cls + '">' + afEsc(o.status) + '</span></div>' +
        '<div class="af-muted" style="margin:4px 0;">📞 ' + afEsc(o.phone) + ' · ' + afFormatDate(o.createdAt) + '</div>' +
        '<div class="af-muted">' + (o.items || []).map(function(i) { return afEsc(i.name) + ' ×' + afNum(i.qty); }).join("، ") + '</div>' +
        '<div class="af-row af-between" style="margin-top:8px;">' +
          '<strong style="color:var(--accent);">' + afMoney(o.total) + ' ' + afEsc(afState.currency) + '</strong>' +
          '<div class="af-row">' +
            '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afCycleOrderStatus(\\'' + o.id + '\\')">تحديث الحالة</button>' +
            '<button type="button" class="af-btn af-btn-bad af-btn-sm" onclick="afDeleteOrder(\\'' + o.id + '\\')">🗑️</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join("") : '<div class="af-empty">لا توجد طلبات مسجّلة بعد.</div>') +
  '</div>';
};`,
      stats: `window.afRender_stats = function() {
  const el = afScreenEl("stats");
  if (!el) return;
  const rev = afState.orders.reduce(function(s, o) { return s + afNum(o.total); }, 0);
  const done = afState.orders.filter(function(o) { return o.status === "تم التسليم"; }).length;
  const low = afState.products.filter(function(p) { return afNum(p.stock) <= 5; });
  el.innerHTML =
    '<div class="af-grid-2" style="margin-bottom:12px;">' +
      '<div class="af-kpi"><small>إجمالي المبيعات</small><strong>' + afMoney(rev) + '</strong></div>' +
      '<div class="af-kpi"><small>عدد الطلبات</small><strong>' + afState.orders.length + '</strong></div>' +
      '<div class="af-kpi"><small>طلبات مكتملة</small><strong>' + done + '</strong></div>' +
      '<div class="af-kpi"><small>تنبيه مخزون منخفض</small><strong style="color:var(--warn);">' + low.length + '</strong></div>' +
    '</div>' +
    '<div class="af-card"><h3>⚠️ منتجات قريبة من النفاد</h3>' +
      (low.length ? low.map(function(p) {
        return '<div class="af-item af-row af-between"><span>' + afEsc(p.name) + '</span><span class="af-badge af-badge-warn">متبقٍ: ' + afNum(p.stock) + '</span></div>';
      }).join("") : '<div class="af-muted">المخزون ممتاز ✓</div>') +
    '</div>' +
    '<div class="af-card"><h3>⚙️ الإعدادات والنسخ الاحتياطي</h3>' +
      '<label class="af-label">العملة</label>' +
      '<input class="af-input" value="' + afEsc(afState.currency) + '" oninput="afState.currency=this.value||\\'د.ع\\';afSave()">' +
      '<div class="af-row af-wrap" style="margin-top:10px;">' +
        '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afExportJson(\\'store-backup.json\\', afState)">💾 تصدير JSON</button>' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afExportCsv(\\'products.csv\\', afState.products)">📊 تصدير المنتجات CSV</button>' +
      '</div>' +
    '</div>';
};`
    }
  });
}

function buildGoldenAdminFiles(pid) {
  const nowIso = new Date().toISOString();
  return buildGoldenShellFiles({
    id: 'admin',
    emoji: '📊',
    title: 'إدارة المبيعات والمخزون',
    subtitle: 'لوحة تحكم · عملاء · مخزون · فواتير',
    accent: '#06b6d4',
    storageKey: 'app_' + pid + '_admin',
    seedState: {
      currency: 'د.ع',
      clients: [
        { id: 'c1', name: 'شركة النور للتجارة', phone: '07701234567', city: 'بغداد', createdAt: nowIso },
        { id: 'c2', name: 'مكتب الرافدين', phone: '07807654321', city: 'البصرة', createdAt: nowIso }
      ],
      inventory: [
        { id: 'i1', name: 'طابعة فواتير حرارية', buy: 60000, sell: 85000, stock: 9, createdAt: nowIso },
        { id: 'i2', name: 'قارئ باركود USB', buy: 25000, sell: 40000, stock: 3, createdAt: nowIso }
      ],
      invoices: [
        { id: 'inv1', clientName: 'شركة النور للتجارة', itemName: 'طابعة فواتير حرارية', qty: 1, total: 85000, cost: 60000, status: 'مدفوعة', createdAt: nowIso }
      ],
      expenses: [
        { id: 'ex1', title: 'إيجار وشحن', amount: 15000, createdAt: nowIso }
      ]
    },
    screens: [
      { id: 'dash', label: 'الرئيسية', icon: 'chart' },
      { id: 'clients', label: 'العملاء', icon: 'users' },
      { id: 'inventory', label: 'المخزون', icon: 'box' },
      { id: 'invoices', label: 'الفواتير', icon: 'receipt' }
    ],
    screenModules: {
      dash: `window.afRender_dash = function() {
  const el = afScreenEl("dash");
  if (!el) return;
  const sales = afState.invoices.reduce(function(s, v) { return s + afNum(v.total); }, 0);
  const cost = afState.invoices.reduce(function(s, v) { return s + afNum(v.cost); }, 0);
  const exp = afState.expenses.reduce(function(s, e) { return s + afNum(e.amount); }, 0);
  const profit = sales - cost - exp;
  const low = afState.inventory.filter(function(i) { return afNum(i.stock) <= 5; }).length;
  el.innerHTML =
    '<div class="af-grid-2" style="margin-bottom:12px;">' +
      '<div class="af-kpi"><small>إجمالي المبيعات</small><strong>' + afMoney(sales) + '</strong></div>' +
      '<div class="af-kpi"><small>صافي الربح</small><strong style="color:' + (profit >= 0 ? 'var(--ok)' : 'var(--bad)') + ';">' + afMoney(profit) + '</strong></div>' +
      '<div class="af-kpi"><small>العملاء</small><strong>' + afState.clients.length + '</strong></div>' +
      '<div class="af-kpi"><small>مخزون منخفض</small><strong style="color:var(--warn);">' + low + '</strong></div>' +
    '</div>' +
    '<div class="af-card"><h3>⚡ إجراءات سريعة</h3>' +
      '<div class="af-row af-wrap">' +
        '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afSwitchScreen(\\'invoices\\')">+ فاتورة جديدة</button>' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afSwitchScreen(\\'clients\\')">+ عميل</button>' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afSwitchScreen(\\'inventory\\')">📦 المخزون</button>' +
        '<button type="button" class="af-btn af-btn-ok af-btn-sm" onclick="afExportJson(\\'admin-backup.json\\', afState)">💾 نسخ احتياطي</button>' +
      '</div>' +
    '</div>' +
    '<div class="af-card"><h3>آخر الفواتير</h3>' +
      (afState.invoices.slice(0, 4).map(function(v) {
        return '<div class="af-item af-row af-between"><div><strong>' + afEsc(v.clientName) + '</strong><div class="af-muted">' + afEsc(v.itemName) + ' ×' + afNum(v.qty) + '</div></div><span class="af-badge ' + (v.status === 'مدفوعة' ? 'af-badge-ok' : 'af-badge-warn') + '">' + afMoney(v.total) + '</span></div>';
      }).join("") || '<div class="af-empty">لا توجد فواتير بعد.</div>') +
    '</div>';
};`,
      clients: `window.afAddClient = function() {
  afModal({
    title: "إضافة عميل جديد",
    bodyHtml:
      '<label class="af-label">الاسم</label><input id="clName" class="af-input">' +
      '<label class="af-label">الهاتف</label><input id="clPhone" class="af-input" dir="ltr">' +
      '<label class="af-label">المدينة</label><input id="clCity" class="af-input">',
    confirmText: "حفظ العميل",
    onConfirm: function() {
      const name = String(document.getElementById("clName")?.value || "").trim();
      const phone = String(document.getElementById("clPhone")?.value || "").trim();
      const city = String(document.getElementById("clCity")?.value || "").trim();
      if (!name) { afToast("أدخل اسم العميل"); return false; }
      afState.clients.unshift({ id: afUid("cl"), name: name, phone: phone, city: city, createdAt: new Date().toISOString() });
      afSave();
      afRender_clients();
      afToast("تمت إضافة العميل ✓");
    }
  });
};

window.afDeleteClient = function(id) {
  afState.clients = afState.clients.filter(function(c) { return c.id !== id; });
  afSave();
  afRender_clients();
};

window.afRender_clients = function() {
  const el = afScreenEl("clients");
  if (!el) return;
  el.innerHTML = '<div class="af-card"><div class="af-row af-between"><h2>👥 العملاء (' + afState.clients.length + ')</h2>' +
    '<div class="af-row"><button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afExportCsv(\\'clients.csv\\', afState.clients)">CSV</button>' +
    '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afAddClient()">+ عميل</button></div></div>' +
    (afState.clients.length ? afState.clients.map(function(c) {
      const cleanTel = String(c.phone || "").replace(/[^0-9+]/g, "");
      return '<div class="af-item">' +
        '<div class="af-row af-between"><strong>' + afEsc(c.name) + '</strong><span class="af-badge">' + afEsc(c.city || "—") + '</span></div>' +
        '<div class="af-muted" style="margin:4px 0;">📞 ' + afEsc(c.phone || "—") + '</div>' +
        '<div class="af-row" style="margin-top:6px;">' +
          (cleanTel ? '<a class="af-btn af-btn-ghost af-btn-sm" style="text-decoration:none;" href="tel:' + cleanTel + '">اتصال</a>' : '') +
          (cleanTel ? '<a class="af-btn af-btn-ok af-btn-sm" style="text-decoration:none;" href="https://wa.me/' + cleanTel.replace(/^\\+/, "") + '" target="_blank" rel="noopener">واتساب</a>' : '') +
          '<button type="button" class="af-btn af-btn-bad af-btn-sm" onclick="afDeleteClient(\\'' + c.id + '\\')">🗑️</button>' +
        '</div>' +
      '</div>';
    }).join("") : '<div class="af-empty">لا يوجد عملاء بعد.</div>') +
  '</div>';
};`,
      inventory: `window.afAddStockItem = function() {
  afModal({
    title: "إضافة صنف للمخزون",
    bodyHtml:
      '<label class="af-label">اسم الصنف</label><input id="ivName" class="af-input">' +
      '<div class="af-grid-2">' +
      '<div><label class="af-label">سعر الشراء</label><input id="ivBuy" type="number" class="af-input"></div>' +
      '<div><label class="af-label">سعر البيع</label><input id="ivSell" type="number" class="af-input"></div>' +
      '</div>' +
      '<label class="af-label">الكمية</label><input id="ivStock" type="number" class="af-input" value="10">',
    confirmText: "حفظ الصنف",
    onConfirm: function() {
      const name = String(document.getElementById("ivName")?.value || "").trim();
      const buy = afNum(document.getElementById("ivBuy")?.value, 0);
      const sell = afNum(document.getElementById("ivSell")?.value, 0);
      const stock = Math.max(0, Math.floor(afNum(document.getElementById("ivStock")?.value, 0)));
      if (!name || sell <= 0) { afToast("أدخل الاسم وسعر البيع"); return false; }
      afState.inventory.unshift({ id: afUid("iv"), name: name, buy: buy, sell: sell, stock: stock, createdAt: new Date().toISOString() });
      afSave();
      afRender_inventory();
      afToast("تم حفظ الصنف ✓");
    }
  });
};

window.afAdjStock = function(id, delta) {
  const it = afState.inventory.find(function(x) { return x.id === id; });
  if (!it) return;
  it.stock = Math.max(0, afNum(it.stock) + delta);
  afSave();
  afRender_inventory();
};

window.afRender_inventory = function() {
  const el = afScreenEl("inventory");
  if (!el) return;
  el.innerHTML = '<div class="af-card"><div class="af-row af-between"><h2>📦 المخزون (' + afState.inventory.length + ')</h2>' +
    '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afAddStockItem()">+ صنف</button></div>' +
    (afState.inventory.length ? afState.inventory.map(function(i) {
      const low = afNum(i.stock) <= 5;
      return '<div class="af-item">' +
        '<div class="af-row af-between"><strong>' + afEsc(i.name) + '</strong><span class="af-badge ' + (low ? 'af-badge-bad' : 'af-badge-ok') + '">الكمية: ' + afNum(i.stock) + '</span></div>' +
        '<div class="af-muted" style="margin:4px 0;">شراء: ' + afMoney(i.buy) + ' · بيع: ' + afMoney(i.sell) + ' · ربح القطعة: ' + afMoney(afNum(i.sell) - afNum(i.buy)) + '</div>' +
        '<div class="af-row" style="margin-top:6px;">' +
          '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afAdjStock(\\'' + i.id + '\\',-1)">−1</button>' +
          '<button type="button" class="af-btn af-btn-ok af-btn-sm" onclick="afAdjStock(\\'' + i.id + '\\',1)">+1</button>' +
          '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afAdjStock(\\'' + i.id + '\\',5)">+5</button>' +
        '</div>' +
      '</div>';
    }).join("") : '<div class="af-empty">المخزون فارغ.</div>') +
  '</div>';
};`,
      invoices: `window.afCreateInvoice = function() {
  if (!afState.inventory.length) return afToast("أضف صنفاً للمخزون أولاً");
  const clId = document.getElementById("invClient")?.value || "";
  const ivId = document.getElementById("invItem")?.value || "";
  const qty = Math.max(1, Math.floor(afNum(document.getElementById("invQty")?.value, 1)));
  const status = document.getElementById("invStatus")?.value || "مدفوعة";
  const cl = afState.clients.find(function(c) { return c.id === clId; }) || { name: "عميل نقدي" };
  const iv = afState.inventory.find(function(i) { return i.id === ivId; });
  if (!iv) return;
  if (qty > afNum(iv.stock)) return afToast("الكمية المطلوبة أكبر من المخزون");
  iv.stock = afNum(iv.stock) - qty;
  afState.invoices.unshift({
    id: afUid("inv"),
    clientName: cl.name,
    itemName: iv.name,
    qty: qty,
    total: afNum(iv.sell) * qty,
    cost: afNum(iv.buy) * qty,
    status: status,
    createdAt: new Date().toISOString()
  });
  afSave();
  afRender_invoices();
  afToast("تم إصدار الفاتورة وخصم المخزون ✓");
};

window.afToggleInvStatus = function(id) {
  const v = afState.invoices.find(function(x) { return x.id === id; });
  if (!v) return;
  v.status = v.status === "مدفوعة" ? "آجلة" : "مدفوعة";
  afSave();
  afRender_invoices();
};

window.afAddExpense = function() {
  const title = String(document.getElementById("exTitle")?.value || "").trim();
  const amount = afNum(document.getElementById("exAmount")?.value, 0);
  if (!title || amount <= 0) return afToast("أدخل اسم المصروف والمبلغ");
  afState.expenses.unshift({ id: afUid("ex"), title: title, amount: amount, createdAt: new Date().toISOString() });
  afSave();
  afRender_invoices();
  afToast("تم تسجيل المصروف ✓");
};

window.afRender_invoices = function() {
  const el = afScreenEl("invoices");
  if (!el) return;
  el.innerHTML =
    '<div class="af-card"><h2>🧾 إصدار فاتورة جديدة</h2>' +
      '<label class="af-label">العميل</label><select id="invClient" class="af-select"><option value="">عميل نقدي</option>' +
      afState.clients.map(function(c) { return '<option value="' + c.id + '">' + afEsc(c.name) + '</option>'; }).join("") + '</select>' +
      '<label class="af-label">الصنف</label><select id="invItem" class="af-select">' +
      afState.inventory.map(function(i) { return '<option value="' + i.id + '">' + afEsc(i.name) + ' (' + afMoney(i.sell) + ' · متاح ' + afNum(i.stock) + ')</option>'; }).join("") + '</select>' +
      '<div class="af-grid-2">' +
      '<div><label class="af-label">الكمية</label><input id="invQty" type="number" class="af-input" value="1"></div>' +
      '<div><label class="af-label">الحالة</label><select id="invStatus" class="af-select"><option value="مدفوعة">مدفوعة</option><option value="آجلة">آجلة</option></select></div>' +
      '</div>' +
      '<button type="button" class="af-btn af-btn-ok af-btn-block" onclick="afCreateInvoice()">إصدار فاتورة (مع خصم المخزون)</button>' +
    '</div>' +
    '<div class="af-card"><div class="af-row af-between"><h3>سجل الفواتير</h3><button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afExportCsv(\\'invoices.csv\\', afState.invoices)">CSV</button></div>' +
      (afState.invoices.map(function(v) {
        return '<div class="af-item"><div class="af-row af-between"><strong>' + afEsc(v.clientName) + '</strong><span class="af-badge ' + (v.status === 'مدفوعة' ? 'af-badge-ok' : 'af-badge-warn') + '">' + afEsc(v.status) + '</span></div>' +
          '<div class="af-muted">' + afEsc(v.itemName) + ' ×' + afNum(v.qty) + ' · ' + afFormatDate(v.createdAt) + '</div>' +
          '<div class="af-row af-between" style="margin-top:6px;"><strong>' + afMoney(v.total) + ' ' + afEsc(afState.currency) + '</strong><button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afToggleInvStatus(\\'' + v.id + '\\')">تبديل الحالة</button></div></div>';
      }).join("") || '<div class="af-empty">لا توجد فواتير بعد.</div>') +
    '</div>' +
    '<div class="af-card"><h3>💸 المصاريف</h3>' +
      '<div class="af-row"><input id="exTitle" class="af-input" placeholder="بيان المصروف"><input id="exAmount" type="number" class="af-input" style="max-width:120px;" placeholder="المبلغ"></div>' +
      '<button type="button" class="af-btn af-btn-warn af-btn-sm af-btn-block" onclick="afAddExpense()">تسجيل مصروف</button>' +
      afState.expenses.slice(0, 6).map(function(e) {
        return '<div class="af-item af-row af-between"><span>' + afEsc(e.title) + '</span><strong>' + afMoney(e.amount) + '</strong></div>';
      }).join("") +
    '</div>';
};`
    }
  });
}

function buildGoldenAutomationFiles(pid) {
  const nowIso = new Date().toISOString();
  return buildGoldenShellFiles({
    id: 'automation',
    emoji: '⚡',
    title: 'وصلة — استوديو الأتمتة',
    subtitle: 'سلاسل حقيقية · HTTP · تلغرام · Discord',
    accent: '#8b5cf6',
    storageKey: 'app_' + pid + '_wasla',
    seedState: {
      liveMode: false,
      activeFlowId: 'fl_1',
      vault: {
        telegramToken: '',
        telegramChatId: '',
        discordWebhook: '',
        customApiUrl: ''
      },
      flows: [
        {
          id: 'fl_1',
          name: 'طلب متجر ← شرط مبلغ ← تلغرام + Discord',
          payloadJson: '{"orderId":1042,"customer":"أحمد","amount":75000}',
          steps: [
            { id: 'st1', type: 'if', label: 'التحقق من المبلغ', key: 'trigger.amount', op: '>', val: '50000' },
            { id: 'st2', type: 'transform', label: 'صياغة رسالة', template: '🛒 طلب جديد #{{trigger.orderId}} من {{trigger.customer}} بقيمة {{trigger.amount}}' },
            { id: 'st3', type: 'telegram', label: 'إرسال إلى تلغرام', text: '{{step2.text}}' },
            { id: 'st4', type: 'discord', label: 'إشعار Discord', text: '{{step2.text}}' }
          ],
          createdAt: nowIso
        }
      ],
      logs: []
    },
    screens: [
      { id: 'builder', label: 'البناء', icon: 'flow' },
      { id: 'flows', label: 'المسارات', icon: 'list' },
      { id: 'vault', label: 'الخزينة', icon: 'key' },
      { id: 'logs', label: 'السجل', icon: 'chart' }
    ],
    screenModules: {
      builder: `window.afGetActiveFlow = function() {
  return afState.flows.find(function(f) { return f.id === afState.activeFlowId; }) || afState.flows[0] || null;
};

window.afAddStep = function(type) {
  const f = afGetActiveFlow();
  if (!f) return;
  const presets = {
    if: { type: "if", label: "شرط IF", key: "trigger.amount", op: ">", val: "1000" },
    transform: { type: "transform", label: "تجهيز نص", template: "الحدث: {{trigger.customer}}" },
    http: { type: "http", label: "طلب HTTP/Webhook", url: afState.vault.customApiUrl || "https://httpbin.org/post", method: "POST", body: '{"text":"{{step1.text}}"}' },
    telegram: { type: "telegram", label: "رسالة تلغرام", text: "تنبيه: {{trigger.customer}}" },
    discord: { type: "discord", label: "إشعار Discord", text: "تنبيه: {{trigger.customer}}" }
  };
  f.steps.push(Object.assign({ id: afUid("st") }, presets[type] || presets.transform));
  afSave();
  afRender_builder();
  afToast("أُضيفت الخطوة ✓");
};

window.afMoveStep = function(idx, delta) {
  const f = afGetActiveFlow();
  if (!f) return;
  const j = idx + delta;
  if (j < 0 || j >= f.steps.length) return;
  const tmp = f.steps[idx];
  f.steps[idx] = f.steps[j];
  f.steps[j] = tmp;
  afSave();
  afRender_builder();
};

window.afDeleteStep = function(idx) {
  const f = afGetActiveFlow();
  if (!f) return;
  f.steps.splice(idx, 1);
  afSave();
  afRender_builder();
};

window.afEditStep = function(idx) {
  const f = afGetActiveFlow();
  const s = f && f.steps[idx];
  if (!s) return;
  let fields = '<label class="af-label">عنوان الخطوة</label><input id="edLabel" class="af-input" value="' + afEsc(s.label) + '">';
  if (s.type === "if") {
    fields += '<label class="af-label">المتغير (مثل trigger.amount)</label><input id="edKey" class="af-input" dir="ltr" value="' + afEsc(s.key) + '">';
    fields += '<div class="af-grid-2"><div><label class="af-label">المقارنة</label><select id="edOp" class="af-select"><option value=">"' + (s.op === ">" ? " selected" : "") + '>&gt;</option><option value="<"' + (s.op === "<" ? " selected" : "") + '>&lt;</option><option value="=="' + (s.op === "==" ? " selected" : "") + '>==</option><option value="contains"' + (s.op === "contains" ? " selected" : "") + '>contains</option></select></div><div><label class="af-label">القيمة</label><input id="edVal" class="af-input" dir="ltr" value="' + afEsc(s.val) + '"></div></div>';
  } else if (s.type === "transform") {
    fields += '<label class="af-label">القالب (استخدم {{trigger.field}})</label><textarea id="edTpl" class="af-textarea">' + afEsc(s.template) + '</textarea>';
  } else if (s.type === "http") {
    fields += '<label class="af-label">الرابط (URL)</label><input id="edUrl" class="af-input" dir="ltr" value="' + afEsc(s.url) + '">';
    fields += '<label class="af-label">الطريقة</label><select id="edMethod" class="af-select"><option value="POST"' + (s.method === "POST" ? " selected" : "") + '>POST</option><option value="GET"' + (s.method === "GET" ? " selected" : "") + '>GET</option></select>';
    fields += '<label class="af-label">محتوى JSON</label><textarea id="edBody" class="af-textarea" dir="ltr">' + afEsc(s.body) + '</textarea>';
  } else {
    fields += '<label class="af-label">نص الرسالة (يدعم {{step2.text}})</label><textarea id="edText" class="af-textarea">' + afEsc(s.text) + '</textarea>';
  }
  afModal({
    title: "تعديل خطوة: " + s.label,
    bodyHtml: fields,
    confirmText: "حفظ",
    onConfirm: function() {
      s.label = String(document.getElementById("edLabel")?.value || s.label).trim();
      if (s.type === "if") {
        s.key = document.getElementById("edKey")?.value || "";
        s.op = document.getElementById("edOp")?.value || ">";
        s.val = document.getElementById("edVal")?.value || "";
      } else if (s.type === "transform") {
        s.template = document.getElementById("edTpl")?.value || "";
      } else if (s.type === "http") {
        s.url = document.getElementById("edUrl")?.value || "";
        s.method = document.getElementById("edMethod")?.value || "POST";
        s.body = document.getElementById("edBody")?.value || "";
      } else {
        s.text = document.getElementById("edText")?.value || "";
      }
      afSave();
      afRender_builder();
      afToast("تم تحديث الخطوة ✓");
    }
  });
};

window.afRunActiveFlow = async function() {
  const f = afGetActiveFlow();
  if (!f) return;
  let trigger = {};
  try { trigger = JSON.parse(f.payloadJson || "{}"); } catch (_) { return afToast("صيغة JSON لبيانات البدء غير صحيحة"); }
  const ctx = { trigger: trigger };
  const t0 = Date.now();
  const trace = [];
  let ok = true;
  for (let i = 0; i < f.steps.length; i++) {
    const s = f.steps[i];
    const stepKey = "step" + (i + 1);
    try {
      if (s.type === "if") {
        const left = afGetByPath(ctx, s.key);
        let pass = false;
        if (s.op === ">") pass = afNum(left) > afNum(s.val);
        else if (s.op === "<") pass = afNum(left) < afNum(s.val);
        else if (s.op === "contains") pass = String(left || "").includes(String(s.val || ""));
        else pass = String(left) === String(s.val);
        ctx[stepKey] = { passed: pass };
        trace.push(s.label + ": " + (pass ? "✓ تحقق الشرط" : "⏹️ توقف (لم يتحقق الشرط)"));
        if (!pass) break;
      } else if (s.type === "transform") {
        const text = afRenderTpl(s.template, ctx);
        ctx[stepKey] = { text: text };
        trace.push(s.label + ": " + text);
      } else if (s.type === "http") {
        const url = afRenderTpl(s.url, ctx);
        const body = afRenderTpl(s.body, ctx);
        if (afState.liveMode) {
          const res = await fetch(url, { method: s.method || "POST", headers: { "Content-Type": "application/json" }, body: s.method === "GET" ? undefined : body });
          const txt = await res.text();
          ctx[stepKey] = { status: res.status, text: txt.slice(0, 200) };
          trace.push(s.label + ": HTTP " + res.status);
          if (!res.ok) throw new Error("HTTP " + res.status);
        } else {
          ctx[stepKey] = { status: 200, text: "[محاكاة] " + url };
          trace.push(s.label + ": [محاكاة] " + (s.method || "POST") + " " + url);
        }
      } else if (s.type === "telegram") {
        const msg = afRenderTpl(s.text, ctx);
        if (afState.liveMode) {
          const tk = afState.vault.telegramToken;
          const cid = afState.vault.telegramChatId;
          if (!tk || !cid) throw new Error("أضف توكن وChat ID تلغرام في الخزينة");
          const res = await fetch("https://api.telegram.org/bot" + encodeURIComponent(tk) + "/sendMessage", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: cid, text: msg })
          });
          if (!res.ok) throw new Error("Telegram HTTP " + res.status);
          trace.push(s.label + ": أُرسلت حقيقياً ✓");
        } else {
          trace.push(s.label + ": [محاكاة] " + msg);
        }
        ctx[stepKey] = { text: msg };
      } else if (s.type === "discord") {
        const msg = afRenderTpl(s.text, ctx);
        if (afState.liveMode) {
          const wh = afState.vault.discordWebhook;
          if (!wh) throw new Error("أضف رابط Discord Webhook في الخزينة");
          const res = await fetch(wh, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: msg }) });
          if (!res.ok) throw new Error("Discord HTTP " + res.status);
          trace.push(s.label + ": أُرسلت حقيقياً ✓");
        } else {
          trace.push(s.label + ": [محاكاة] " + msg);
        }
        ctx[stepKey] = { text: msg };
      }
    } catch (e) {
      ok = false;
      trace.push(s.label + ": ✗ " + (e.message || e));
      break;
    }
  }
  afState.logs.unshift({
    id: afUid("lg"),
    flowName: f.name,
    ok: ok,
    live: !!afState.liveMode,
    ms: Date.now() - t0,
    trace: trace,
    createdAt: new Date().toISOString()
  });
  afState.logs = afState.logs.slice(0, 60);
  afSave();
  afToast(ok ? "✓ اكتمل تشغيل المسار" : "✗ حدث خطأ أثناء التشغيل (راجع السجل)");
  afSwitchScreen("logs");
};

window.afRender_builder = function() {
  const el = afScreenEl("builder");
  if (!el) return;
  const f = afGetActiveFlow();
  if (!f) { el.innerHTML = '<div class="af-card af-empty">أنشئ مساراً جديداً من تبويب المسارات.</div>'; return; }
  el.innerHTML =
    '<div class="af-card">' +
      '<div class="af-row af-between">' +
        '<h2>' + afEsc(f.name) + '</h2>' +
        '<button type="button" class="af-btn ' + (afState.liveMode ? 'af-btn-bad' : 'af-btn-ghost') + ' af-btn-sm" onclick="afState.liveMode=!afState.liveMode;afSave();afRender_builder()">' + (afState.liveMode ? '🔴 وضع حي' : '🧪 محاكاة') + '</button>' +
      '</div>' +
      '<label class="af-label">بيانات البدء (Trigger JSON)</label>' +
      '<textarea class="af-textarea" dir="ltr" onchange="afGetActiveFlow().payloadJson=this.value;afSave()">' + afEsc(f.payloadJson || "{}") + '</textarea>' +
      '<button type="button" class="af-btn af-btn-ok af-btn-block" onclick="afRunActiveFlow()">▶️ تشغيل المسار الآن</button>' +
    '</div>' +
    '<div class="af-card"><h3>خطوات السلسلة (' + f.steps.length + ')</h3>' +
      f.steps.map(function(s, idx) {
        return '<div class="af-item">' +
          '<div class="af-row af-between"><strong>' + (idx + 1) + '. ' + afEsc(s.label) + '</strong><span class="af-badge">' + afEsc(s.type) + '</span></div>' +
          '<div class="af-row" style="margin-top:8px;">' +
            '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afEditStep(' + idx + ')">تعديل</button>' +
            '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afMoveStep(' + idx + ',-1)">↑</button>' +
            '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afMoveStep(' + idx + ',1)">↓</button>' +
            '<button type="button" class="af-btn af-btn-bad af-btn-sm" onclick="afDeleteStep(' + idx + ')">🗑️</button>' +
          '</div>' +
        '</div>';
      }).join("") +
      '<div class="af-row af-wrap" style="margin-top:10px;">' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afAddStep(\\'if\\')">+ شرط IF</button>' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afAddStep(\\'transform\\')">+ نص</button>' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afAddStep(\\'http\\')">+ HTTP</button>' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afAddStep(\\'telegram\\')">+ تلغرام</button>' +
        '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afAddStep(\\'discord\\')">+ Discord</button>' +
      '</div>' +
    '</div>';
};`,
      flows: `window.afNewFlow = function() {
  const name = "مسار جديد #" + (afState.flows.length + 1);
  const f = {
    id: afUid("fl"),
    name: name,
    payloadJson: '{"customer":"علي","amount":120}',
    steps: [{ id: afUid("st"), type: "transform", label: "صياغة إشعار", template: "عميل جديد: {{trigger.customer}}" }],
    createdAt: new Date().toISOString()
  };
  afState.flows.unshift(f);
  afState.activeFlowId = f.id;
  afSave();
  afSwitchScreen("builder");
};

window.afExportNodeFlow = function() {
  const f = afGetActiveFlow();
  if (!f) return;
  const code = [
    "// تشغيل مستقل لـ: " + f.name,
    "const trigger = " + (f.payloadJson || "{}") + ";",
    "const steps = " + JSON.stringify(f.steps, null, 2) + ";",
    "console.log('Loaded', steps.length, 'steps for', trigger);"
  ].join("\\n");
  afCopyText(code);
};

window.afRender_flows = function() {
  const el = afScreenEl("flows");
  if (!el) return;
  el.innerHTML = '<div class="af-card"><div class="af-row af-between"><h2>📚 مساراتي (' + afState.flows.length + ')</h2>' +
    '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afNewFlow()">+ مسار جديد</button></div>' +
    afState.flows.map(function(f) {
      const act = f.id === afState.activeFlowId;
      return '<div class="af-item">' +
        '<div class="af-row af-between"><strong>' + afEsc(f.name) + '</strong><span class="af-badge ' + (act ? 'af-badge-ok' : '') + '">' + f.steps.length + ' خطوات</span></div>' +
        '<div class="af-row" style="margin-top:8px;">' +
          '<button type="button" class="af-btn af-btn-primary af-btn-sm" onclick="afState.activeFlowId=\\'' + f.id + '\\';afSave();afSwitchScreen(\\'builder\\')">فتح</button>' +
          '<button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afExportNodeFlow()">نسخ Node.js</button>' +
        '</div>' +
      '</div>';
    }).join("") +
  '</div>';
};`,
      vault: `window.afSaveVault = function() {
  afState.vault = {
    telegramToken: String(document.getElementById("vTgTok")?.value || "").trim(),
    telegramChatId: String(document.getElementById("vTgChat")?.value || "").trim(),
    discordWebhook: String(document.getElementById("vDiscord")?.value || "").trim(),
    customApiUrl: String(document.getElementById("vCustom")?.value || "").trim()
  };
  afSave();
  afToast("تم حفظ بيانات الربط محلياً ✓");
};

window.afRender_vault = function() {
  const el = afScreenEl("vault");
  if (!el) return;
  const v = afState.vault || {};
  el.innerHTML = '<div class="af-card"><h2>🔐 خزينة الربط الحقيقي</h2>' +
    '<p class="af-muted">تُحفظ التوكنات محلياً على جهازك فقط وتُستخدم في جميع المسارات عند تفعيل «وضع حي».</p>' +
    '<label class="af-label">Telegram Bot Token</label><input id="vTgTok" type="password" class="af-input" dir="ltr" value="' + afEsc(v.telegramToken || "") + '">' +
    '<label class="af-label">Telegram Chat ID</label><input id="vTgChat" class="af-input" dir="ltr" value="' + afEsc(v.telegramChatId || "") + '">' +
    '<label class="af-label">Discord Webhook URL</label><input id="vDiscord" type="url" class="af-input" dir="ltr" value="' + afEsc(v.discordWebhook || "") + '">' +
    '<label class="af-label">رابط Webhook / API افتراضي</label><input id="vCustom" type="url" class="af-input" dir="ltr" value="' + afEsc(v.customApiUrl || "") + '">' +
    '<button type="button" class="af-btn af-btn-ok af-btn-block" onclick="afSaveVault()">💾 حفظ الخزينة</button>' +
  '</div>';
};`,
      logs: `window.afRender_logs = function() {
  const el = afScreenEl("logs");
  if (!el) return;
  el.innerHTML = '<div class="af-card"><div class="af-row af-between"><h2>📜 سجل التنفيذ (' + afState.logs.length + ')</h2>' +
    '<button type="button" class="af-btn af-btn-bad af-btn-sm" onclick="afState.logs=[];afSave();afRender_logs()">مسح</button></div>' +
    (afState.logs.length ? afState.logs.map(function(lg) {
      return '<div class="af-item">' +
        '<div class="af-row af-between"><strong>' + afEsc(lg.flowName) + '</strong><span class="af-badge ' + (lg.ok ? 'af-badge-ok' : 'af-badge-bad') + '">' + (lg.ok ? 'ناجح' : 'خطأ') + ' · ' + afNum(lg.ms) + 'ms</span></div>' +
        '<div class="af-muted" style="margin:4px 0;">' + (lg.live ? '🔴 حي' : '🧪 محاكاة') + ' · ' + afFormatDate(lg.createdAt) + '</div>' +
        '<div class="af-code">' + afEsc((lg.trace || []).join("\\n")) + '</div>' +
      '</div>';
    }).join("") : '<div class="af-empty">لم يتم تشغيل أي مسار بعد.</div>') +
  '</div>';
};`
    }
  });
}

function buildGoldenPersonalFiles(pid) {
  const nowIso = new Date().toISOString();
  return buildGoldenShellFiles({
    id: 'personal',
    emoji: '✅',
    title: 'مهامي ومصاريفي',
    subtitle: 'مهام · عادات · ميزانية شهرية',
    accent: '#f59e0b',
    storageKey: 'app_' + pid + '_personal',
    seedState: {
      currency: 'د.ع',
      monthlyBudget: 500000,
      taskFilter: 'الكل',
      tasks: [
        { id: 't1', title: 'تنظيم خطة الأسبوع', priority: 'عالية', done: false, createdAt: nowIso },
        { id: 't2', title: 'مراجعة المصاريف اليومية', priority: 'متوسطة', done: true, createdAt: nowIso }
      ],
      expenses: [
        { id: 'e1', title: 'غداء عمل', category: 'طعام', amount: 12000, createdAt: nowIso },
        { id: 'e2', title: 'مواصلات', category: 'مواصلات', amount: 8000, createdAt: nowIso }
      ]
    },
    screens: [
      { id: 'tasks', label: 'المهام', icon: 'check' },
      { id: 'expenses', label: 'المصاريف', icon: 'wallet' },
      { id: 'summary', label: 'الملخص', icon: 'chart' }
    ],
    screenModules: {
      tasks: `window.afAddTask = function() {
  const title = String(document.getElementById("tkTitle")?.value || "").trim();
  const priority = document.getElementById("tkPrio")?.value || "متوسطة";
  if (!title) return afToast("اكتب المهمة أولاً");
  afState.tasks.unshift({ id: afUid("tk"), title: title, priority: priority, done: false, createdAt: new Date().toISOString() });
  afSave();
  afRender_tasks();
};

window.afToggleTask = function(id) {
  const t = afState.tasks.find(function(x) { return x.id === id; });
  if (!t) return;
  t.done = !t.done;
  afSave();
  afRender_tasks();
};

window.afDeleteTask = function(id) {
  afState.tasks = afState.tasks.filter(function(x) { return x.id !== id; });
  afSave();
  afRender_tasks();
};

window.afRender_tasks = function() {
  const el = afScreenEl("tasks");
  if (!el) return;
  const total = afState.tasks.length;
  const done = afState.tasks.filter(function(t) { return t.done; }).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const filtered = afState.tasks.filter(function(t) {
    if (afState.taskFilter === "نشطة") return !t.done;
    if (afState.taskFilter === "مكتملة") return t.done;
    return true;
  });
  el.innerHTML =
    '<div class="af-card">' +
      '<div class="af-row af-between"><h2>✅ المهام اليومية</h2><span class="af-badge af-badge-ok">' + pct + '% مكتمل</span></div>' +
      '<div class="af-bar"><i style="width:' + pct + '%;"></i></div>' +
      '<div class="af-row" style="margin-top:8px;">' +
        '<input id="tkTitle" class="af-input" style="margin-top:0;" placeholder="أضف مهمة جديدة...">' +
        '<select id="tkPrio" class="af-select" style="margin-top:0;max-width:110px;"><option value="عالية">عالية</option><option value="متوسطة" selected>متوسطة</option><option value="منخفضة">منخفضة</option></select>' +
      '</div>' +
      '<button type="button" class="af-btn af-btn-primary af-btn-block" onclick="afAddTask()">إضافة مهمة</button>' +
      '<div class="af-chips" style="margin-top:8px;">' + ["الكل", "نشطة", "مكتملة"].map(function(f) {
        return '<button type="button" class="af-chip' + (afState.taskFilter === f ? ' active' : '') + '" onclick="afState.taskFilter=\\'' + f + '\\';afRender_tasks()">' + f + '</button>';
      }).join("") + '</div>' +
    '</div>' +
    '<div class="af-card">' +
      (filtered.length ? filtered.map(function(t) {
        const cls = t.priority === "عالية" ? "af-badge-bad" : (t.priority === "منخفضة" ? "af-badge-ok" : "af-badge-warn");
        return '<div class="af-item af-row af-between">' +
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;min-width:0;flex:1;">' +
          '<input type="checkbox"' + (t.done ? " checked" : "") + ' onchange="afToggleTask(\\'' + t.id + '\\')">' +
          '<span style="' + (t.done ? "text-decoration:line-through;opacity:.6;" : "") + '">' + afEsc(t.title) + '</span></label>' +
          '<div class="af-row"><span class="af-badge ' + cls + '">' + afEsc(t.priority) + '</span>' +
          '<button type="button" class="af-btn af-btn-bad af-btn-sm" onclick="afDeleteTask(\\'' + t.id + '\\')">🗑️</button></div>' +
        '</div>';
      }).join("") : '<div class="af-empty">لا توجد مهام في هذا القسم.</div>') +
    '</div>';
};`,
      expenses: `window.afAddPersonalExp = function() {
  const title = String(document.getElementById("peTitle")?.value || "").trim();
  const amount = afNum(document.getElementById("peAmount")?.value, 0);
  const category = document.getElementById("peCat")?.value || "أخرى";
  if (!title || amount <= 0) return afToast("أدخل الوصف ومبلغاً صحيحاً");
  afState.expenses.unshift({ id: afUid("ex"), title: title, category: category, amount: amount, createdAt: new Date().toISOString() });
  afSave();
  afRender_expenses();
};

window.afDeletePersonalExp = function(id) {
  afState.expenses = afState.expenses.filter(function(x) { return x.id !== id; });
  afSave();
  afRender_expenses();
};

window.afRender_expenses = function() {
  const el = afScreenEl("expenses");
  if (!el) return;
  const total = afState.expenses.reduce(function(s, e) { return s + afNum(e.amount); }, 0);
  el.innerHTML =
    '<div class="af-card"><h2>💸 تسجيل مصروف جديد</h2>' +
      '<input id="peTitle" class="af-input" placeholder="مثال: تسوق، إنترنت، فطور...">' +
      '<div class="af-grid-2">' +
      '<input id="peAmount" type="number" class="af-input" placeholder="المبلغ">' +
      '<select id="peCat" class="af-select"><option value="طعام">طعام</option><option value="مواصلات">مواصلات</option><option value="فواتير">فواتير</option><option value="تسوق">تسوق</option><option value="أخرى">أخرى</option></select>' +
      '</div>' +
      '<button type="button" class="af-btn af-btn-warn af-btn-block" onclick="afAddPersonalExp()">حفظ المصروف</button>' +
    '</div>' +
    '<div class="af-card"><div class="af-row af-between"><h3>المصاريف (' + afMoney(total) + ')</h3><button type="button" class="af-btn af-btn-ghost af-btn-sm" onclick="afExportCsv(\\'expenses.csv\\', afState.expenses)">CSV</button></div>' +
      (afState.expenses.length ? afState.expenses.map(function(e) {
        return '<div class="af-item af-row af-between"><div><strong>' + afEsc(e.title) + '</strong><div class="af-muted">' + afEsc(e.category) + ' · ' + afFormatDate(e.createdAt) + '</div></div>' +
          '<div class="af-row"><strong>' + afMoney(e.amount) + '</strong><button type="button" class="af-btn af-btn-bad af-btn-sm" onclick="afDeletePersonalExp(\\'' + e.id + '\\')">🗑️</button></div></div>';
      }).join("") : '<div class="af-empty">لا توجد مصاريف مسجلة.</div>') +
    '</div>';
};`,
      summary: `window.afRender_summary = function() {
  const el = afScreenEl("summary");
  if (!el) return;
  const spent = afState.expenses.reduce(function(s, e) { return s + afNum(e.amount); }, 0);
  const budget = Math.max(1, afNum(afState.monthlyBudget, 500000));
  const rem = budget - spent;
  const pct = Math.min(100, Math.round((spent / budget) * 100));
  const byCat = {};
  afState.expenses.forEach(function(e) { byCat[e.category || "أخرى"] = (byCat[e.category || "أخرى"] || 0) + afNum(e.amount); });
  el.innerHTML =
    '<div class="af-grid-2" style="margin-bottom:12px;">' +
      '<div class="af-kpi"><small>المصروف الكلي</small><strong style="color:var(--warn);">' + afMoney(spent) + '</strong></div>' +
      '<div class="af-kpi"><small>المتبقي من الميزانية</small><strong style="color:' + (rem >= 0 ? 'var(--ok)' : 'var(--bad)') + ';">' + afMoney(rem) + '</strong></div>' +
    '</div>' +
    '<div class="af-card"><h3>🎯 الميزانية الشهرية (' + pct + '%)</h3>' +
      '<div class="af-bar"><i style="width:' + pct + '%;background:' + (pct > 90 ? 'var(--bad)' : (pct > 70 ? 'var(--warn)' : 'var(--ok)')) + ';"></i></div>' +
      '<label class="af-label">الحد الشهري</label><input type="number" class="af-input" value="' + afNum(afState.monthlyBudget) + '" onchange="afState.monthlyBudget=afNum(this.value,500000);afSave();afRender_summary()">' +
    '</div>' +
    '<div class="af-card"><h3>التوزيع حسب الفئة</h3>' +
      (Object.keys(byCat).length ? Object.keys(byCat).map(function(k) {
        return '<div class="af-item af-row af-between"><span>' + afEsc(k) + '</span><strong>' + afMoney(byCat[k]) + ' ' + afEsc(afState.currency) + '</strong></div>';
      }).join("") : '<div class="af-empty">لا توجد بيانات بعد.</div>') +
    '</div>';
};`
    }
  });
}

const GOLDEN_TEMPLATE_META = {
  store: { name: 'متجري الذكي', domain: 'store', builder: buildGoldenStoreFiles, desc: 'قالب هندسي متكامل: منتجات، بحث، سلة، كوبون SAVE10، طلبات وتقارير (أوفلاين 100%).' },
  admin: { name: 'إدارة المبيعات والمخزون', domain: 'admin', builder: buildGoldenAdminFiles, desc: 'قالب هندسي متكامل: لوحة أرباح، عملاء، مخزون بخصم تلقائي، فواتير ومصاريف.' },
  automation: { name: 'وصلة — استوديو الأتمتة', domain: 'automation', builder: buildGoldenAutomationFiles, desc: 'قالب أتمتة حقيقي: سلاسل بشرط IF، تمرير متغيرات، HTTP/تلغرام/Discord وخزينة ربط.' },
  personal: { name: 'مهامي ومصاريفي', domain: 'personal', builder: buildGoldenPersonalFiles, desc: 'قالب إنتاجية يومي: مهام بأولوية وشريط إنجاز، مصاريف، وميزانية شهرية.' }
};

function buildGoldenTemplateFiles(kind, pid) {
  const meta = GOLDEN_TEMPLATE_META[kind];
  if (!meta) return null;
  return meta.builder(pid || ('g_' + Date.now()));
}

async function useGoldenTemplate(kind) {
  const meta = GOLDEN_TEMPLATE_META[kind];
  if (!meta) return toast('القالب غير معروف');
  const pid = 'p_' + Date.now();
  const files = meta.builder(pid);
  const project = {
    id: pid,
    name: meta.name,
    domain: meta.domain,
    desc: meta.desc,
    source: 'golden',
    version: 1,
    useSupabase: false,
    useAuth: false,
    engine: 'web',
    preset: 'web',
    files,
    code: '',
    sql: '-- Local-first app (ready to extend with Supabase)\n',
    assets: [],
    updatedAt: new Date().toLocaleString('ar-IQ')
  };
  project.code = compileProjectBundle(project);
  await idbPut('projects', project);
  if (typeof saveProjectSnapshot === 'function') await saveProjectSnapshot(project, 'إنشاء من قالب هندسي ثابت');
  if (typeof renderProjects === 'function') await renderProjects();
  if (typeof refreshIdbCounterUI === 'function') await refreshIdbCounterUI();
  openInStudio(project);
  toast('🏆 تم إنشاء «' + meta.name + '» (' + Object.keys(files).length + ' ملفات نظيفة) بدون أخطاء ✓');
}
