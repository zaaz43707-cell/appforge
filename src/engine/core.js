const DEFAULT_SB = {
  url: 'https://uuipdtwptdjgtoogysat.supabase.co',
  key: 'sb_publishable_WKg4bbnS40g0earUUyvuug_EeQFOBNr'
};
const DB_NAME = 'AppForgeV22DB';
const DB_VER = 2;
const DRAFT_KEY = 'af_builder_draft_v303';

let db = null;
let selectedEngine = 'web';
let selectedPreset = 'web';
let activeProject = null;
let activeCodeTab = 'index.html';
let settingsUnlocked = false;
let codeHistory = [];
let autoHealBusy = false;
let previewErrors = [];
let debugEntries = [];
let debugFilter = 'all';
let findCursor = 0;
let toastTimer = null;
let activeGenController = null;
let streamPreviewOpen = false;
let modalConfirmCb = null;

// === نافذة منبثقة داخلية بدل prompt/confirm/alert ===
function openAppModal({ title, desc = '', inputValue = null, inputPlaceholder = '', confirmText = 'تأكيد', confirmClass = 'btn-primary', onConfirm }) {
  const ov = document.getElementById('afModalOverlay');
  if (!ov) return;
  document.getElementById('afModalTitle').textContent = title || '';
  const descEl = document.getElementById('afModalDesc');
  if (desc) { descEl.textContent = desc; descEl.style.display = 'block'; }
  else descEl.style.display = 'none';
  const inp = document.getElementById('afModalInput');
  if (inputValue !== null) {
    inp.style.display = 'block';
    inp.value = inputValue;
    inp.placeholder = inputPlaceholder;
    setTimeout(() => { inp.focus(); inp.select(); }, 50);
  } else {
    inp.style.display = 'none';
  }
  const btn = document.getElementById('afModalConfirm');
  btn.textContent = confirmText;
  btn.className = 'btn ' + confirmClass;
  modalConfirmCb = onConfirm;
  btn.onclick = () => {
    const val = inputValue !== null ? inp.value.trim() : true;
    const cb = modalConfirmCb;
    closeAppModal();
    if (cb) cb(val);
  };
  ov.classList.add('show');
}
function closeAppModal() {
  const ov = document.getElementById('afModalOverlay');
  if (ov) ov.classList.remove('show');
  modalConfirmCb = null;
}

function logDiag(msg) {
  const box = document.getElementById('diagLog');
  if (!box) return;
  const t = new Date().toLocaleTimeString('en-GB', { hour12: false });
  box.innerHTML = '[' + t + '] ' + escapeHtml(msg) + '<br>' + box.innerHTML;
}

// === جسر الفحص والكونسول (يُحقن فقط داخل المعاينة ولا يُصدّر مع الكود النهائي) ===
function buildPreviewDebugBridge() {
  return '\n<script data-af-debug-bridge="1">(function(){if(window.__AF_DBG_BRIDGE__)return;window.__AF_DBG_BRIDGE__=true;function ser(v){if(v===null)return"null";if(v===undefined)return"undefined";if(typeof v==="string")return v;if(v instanceof Error)return v.name+": "+v.message;try{var seen=[];return JSON.stringify(v,function(k,val){if(val&&typeof val==="object"){if(seen.indexOf(val)!==-1)return"[Circular]";seen.push(val);}return val;});}catch(_){return String(v);}}function send(lvl,msg,line,col,source,stack){try{parent.postMessage({type:"AF_DEBUG",level:lvl,msg:String(msg||""),line:line||0,col:col||0,source:source||"",stack:stack||""},"*");if(lvl==="error"){parent.postMessage({type:"AF_ERROR",msg:String(msg||"Error"),line:line||0,col:col||0,stack:stack||""},"*");}}catch(_){}}window.addEventListener("error",function(e){if(e&&e.target&&e.target!==window&&e.target.tagName){send("error","Resource failed to load: <"+e.target.tagName.toLowerCase()+"> "+(e.target.src||e.target.href||""),0,0,"resource","");return;}send("error",(e&&e.message)||"Runtime Error",e&&e.lineno||0,e&&e.colno||0,e&&e.filename||"",e&&e.error&&e.error.stack||"");},true);window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;send("error","Unhandled Promise Rejection: "+ser(r),0,0,"promise",(r&&r.stack)||"");});["error","warn","log","info"].forEach(function(lvl){var orig=console[lvl];console[lvl]=function(){try{var args=Array.prototype.slice.call(arguments).map(ser).join(" ");send(lvl==="info"?"log":lvl,args,0,0,"console."+lvl,"");}catch(_){}if(orig)return orig.apply(console,arguments);};});})();<\/script>';
}

function injectPreviewDebug(html) {
  const clean = String(html || '').replace(/<script\s+data-af-debug-bridge="1"[\s\S]*?<\/script>/gi, '');
  const bridge = buildPreviewDebugBridge();
  if (/<head[^>]*>/i.test(clean)) return clean.replace(/<head[^>]*>/i, (m) => m + bridge);
  if (/<html[^>]*>/i.test(clean)) return clean.replace(/<html[^>]*>/i, (m) => m + bridge);
  return bridge + clean;
}

// === جسر المحرر المرئي الحي (يُحقن فقط في المعاينة داخل الاستوديو ولا يُصدّر) ===
function buildVisualEditorBridge() {
  const scriptBody = `(function(){
if(window.__AF_VE_BRIDGE__)return;window.__AF_VE_BRIDGE__=true;
var mode=false,selEl=null,hoverEl=null;
function ensureStyle(){
  if(document.getElementById("afVeStyle"))return;
  var st=document.createElement("style");
  st.id="afVeStyle";st.setAttribute("data-af-ve-ui","1");
  st.textContent='[data-af-ve-hover="1"]{outline:2px dashed #06b6d4!important;outline-offset:2px!important;cursor:crosshair!important;}[data-af-ve-sel="1"]{outline:2.5px solid #22d3ee!important;outline-offset:2px!important;box-shadow:0 0 0 4px rgba(34,211,238,.22)!important;}';
  (document.head||document.documentElement).appendChild(st);
}
function isEditableTarget(el){
  if(!el||el.nodeType!==1)return false;
  var tag=(el.tagName||"").toLowerCase();
  if(tag==="html"||tag==="body"||tag==="script"||tag==="style"||tag==="head")return false;
  if(el.getAttribute("data-af-ve-ui")==="1")return false;
  if(el.id==="afOtaFab"||el.id==="afOtaModal")return false;
  return true;
}
function cssLabel(el){
  if(!el)return"";
  var t=el.tagName.toLowerCase();
  if(el.id)return t+"#"+el.id;
  var cls=(typeof el.className==="string"?el.className.trim().split(/\\s+/).filter(Boolean).slice(0,2).join("."):"");
  return cls?t+"."+cls:t;
}
function rgbToHex(val){
  if(!val)return"#ffffff";
  val=String(val).trim();
  if(/^#[0-9a-f]{3,8}$/i.test(val)){
    if(val.length===4)return"#"+val[1]+val[1]+val[2]+val[2]+val[3]+val[3];
    return val.slice(0,7).toLowerCase();
  }
  var m=val.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
  if(!m)return"";
  if(m[4]!==undefined&&parseFloat(m[4])===0)return"transparent";
  function h(n){var s=Math.max(0,Math.min(255,parseInt(n,10)||0)).toString(16);return s.length<2?"0"+s:s;}
  return"#"+h(m[1])+h(m[2])+h(m[3]);
}
function readTextInfo(el){
  var tag=(el.tagName||"").toLowerCase();
  if(tag==="input"||tag==="textarea"){
    if(el.value)return{editable:true,kind:"value",text:el.value,hint:"قيمة الحقل (value)"};
    return{editable:true,kind:"placeholder",text:el.getAttribute("placeholder")||"",hint:"نص تلميحي (placeholder)"};
  }
  if(el.children.length===0){
    return{editable:true,kind:"text",text:el.textContent||"",hint:"نص مباشر"};
  }
  for(var i=0;i<el.childNodes.length;i++){
    var n=el.childNodes[i];
    if(n.nodeType===3&&n.nodeValue.trim()){
      return{editable:true,kind:"node",text:n.nodeValue,hint:"النص المباشر داخل العنصر"};
    }
  }
  return{editable:false,kind:"none",text:"",hint:"عنصر حاوٍ — اضغط على النص بداخله"};
}
function sendSelected(el){
  if(!el)return;
  var cs=window.getComputedStyle(el);
  var info=readTextInfo(el);
  var bgHex=rgbToHex(cs.backgroundColor);
  var colHex=rgbToHex(cs.color);
  var ox=parseInt(el.getAttribute("data-af-ve-x")||el.style.left||"0",10)||0;
  var oy=parseInt(el.getAttribute("data-af-ve-y")||el.style.top||"0",10)||0;
  parent.postMessage({
    type:"AF_VE_SELECTED",
    label:cssLabel(el),
    tag:el.tagName.toLowerCase(),
    textEditable:info.editable,
    textKind:info.kind,
    text:info.text,
    textHint:info.hint,
    color:colHex===""?"#ffffff":(colHex==="transparent"?"#ffffff":colHex),
    bg:bgHex===""?"transparent":bgHex,
    fontSize:parseInt(cs.fontSize,10)||14,
    borderRadius:parseInt(cs.borderRadius,10)||0,
    ox:ox,oy:oy
  },"*");
}
function clearHover(){if(hoverEl){hoverEl.removeAttribute("data-af-ve-hover");hoverEl=null;}}
function clearSel(){if(selEl){selEl.removeAttribute("data-af-ve-sel");selEl=null;}}
document.addEventListener("mouseover",function(e){
  if(!mode)return;
  var t=e.target;
  if(!isEditableTarget(t)||t===selEl){clearHover();return;}
  if(hoverEl!==t){clearHover();hoverEl=t;hoverEl.setAttribute("data-af-ve-hover","1");}
},true);
document.addEventListener("mouseout",function(){if(mode)clearHover();},true);
document.addEventListener("click",function(e){
  if(!mode)return;
  var t=e.target;
  if(!isEditableTarget(t))return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  ensureStyle();clearHover();clearSel();
  selEl=t;selEl.setAttribute("data-af-ve-sel","1");
  sendSelected(selEl);
},true);
window.addEventListener("message",function(ev){
  var d=ev.data||{};
  if(d.type==="AF_VE_SET_MODE"){
    mode=!!d.enabled;ensureStyle();
    if(!mode){clearHover();clearSel();}
    return;
  }
  if(d.type==="AF_VE_CLEAR_SEL"){clearSel();return;}
  if(d.type==="AF_VE_APPLY"){
    if(!selEl)return;
    if(d.prop==="text"){
      var info=readTextInfo(selEl);
      if(info.kind==="value")selEl.value=d.value;
      else if(info.kind==="placeholder")selEl.setAttribute("placeholder",d.value);
      else if(info.kind==="text")selEl.textContent=d.value;
      else if(info.kind==="node"){
        for(var i=0;i<selEl.childNodes.length;i++){
          if(selEl.childNodes[i].nodeType===3&&selEl.childNodes[i].nodeValue.trim()){
            selEl.childNodes[i].nodeValue=d.value;break;
          }
        }
      }
    }else if(d.prop==="color"){
      selEl.style.color=d.value;
    }else if(d.prop==="backgroundColor"){
      selEl.style.backgroundColor=d.value;
    }else if(d.prop==="fontSize"){
      selEl.style.fontSize=d.value;
    }else if(d.prop==="borderRadius"){
      selEl.style.borderRadius=d.value;
    }else if(d.prop==="offset"){
      var nx=parseInt(d.ox,10)||0,ny=parseInt(d.oy,10)||0;
      selEl.setAttribute("data-af-ve-x",String(nx));
      selEl.setAttribute("data-af-ve-y",String(ny));
      if(nx===0&&ny===0){
        selEl.style.left="";selEl.style.top="";
        selEl.removeAttribute("data-af-ve-x");selEl.removeAttribute("data-af-ve-y");
      }else{
        if(window.getComputedStyle(selEl).position==="static")selEl.style.position="relative";
        selEl.style.left=nx+"px";selEl.style.top=ny+"px";
      }
    }
    return;
  }
  if(d.type==="AF_VE_REORDER"){
    if(!selEl||!selEl.parentNode)return;
    var p=selEl.parentNode;
    if(d.dir==="prev"){
      var prev=selEl.previousElementSibling;
      while(prev&&!isEditableTarget(prev))prev=prev.previousElementSibling;
      if(prev)p.insertBefore(selEl,prev);
    }else if(d.dir==="next"){
      var next=selEl.nextElementSibling;
      while(next&&!isEditableTarget(next))next=next.nextElementSibling;
      if(next)p.insertBefore(next,selEl);
    }
    sendSelected(selEl);
    return;
  }
  if(d.type==="AF_VE_DUPLICATE"){
    if(!selEl||!selEl.parentNode)return;
    var clone=selEl.cloneNode(true);
    clone.removeAttribute("id");
    clone.removeAttribute("data-af-ve-sel");
    clone.removeAttribute("data-af-ve-hover");
    selEl.parentNode.insertBefore(clone,selEl.nextSibling);
    clearSel();selEl=clone;selEl.setAttribute("data-af-ve-sel","1");
    sendSelected(selEl);
    return;
  }
  if(d.type==="AF_VE_DELETE"){
    if(!selEl||!selEl.parentNode)return;
    var rm=selEl;clearSel();rm.remove();
    parent.postMessage({type:"AF_VE_DELETED"},"*");
    return;
  }
  if(d.type==="AF_VE_EXPORT_BODY"){
    try{
      var c=document.body.cloneNode(true);
      c.querySelectorAll('[data-af-ve-ui="1"],script[data-af-debug-bridge],script[data-af-ve-bridge],script[data-file],style[data-file]').forEach(function(n){n.remove();});
      c.querySelectorAll('[data-af-ve-sel],[data-af-ve-hover],[data-af-ve-x],[data-af-ve-y]').forEach(function(n){
        n.removeAttribute("data-af-ve-sel");
        n.removeAttribute("data-af-ve-hover");
        n.removeAttribute("data-af-ve-x");
        n.removeAttribute("data-af-ve-y");
      });
      c.querySelectorAll('[style=""]').forEach(function(n){n.removeAttribute("style");});
      parent.postMessage({type:"AF_VE_BODY_HTML",reqId:d.reqId,html:c.innerHTML},"*");
    }catch(err){
      parent.postMessage({type:"AF_VE_BODY_HTML",reqId:d.reqId,error:String(err&&err.message||err)},"*");
    }
  }
});
})();`;
  return '\n<script data-af-ve-bridge="1">' + scriptBody.replace(/<\/script/gi, '<\\/script') + '<\/script>';
}

function injectVisualEditor(html) {
  const clean = String(html || '').replace(/<script\s+data-af-ve-bridge="1"[\s\S]*?<\/script>/gi, '');
  const bridge = buildVisualEditorBridge();
  if (/<\/body>/i.test(clean)) return clean.replace(/<\/body>/i, () => bridge + '\n</body>');
  return clean + bridge;
}

function updateDebugCounters() {
  const errCount = debugEntries.filter(e => e.level === 'error').length;
  const warnCount = debugEntries.filter(e => e.level === 'warn').length;
  const logCount = debugEntries.filter(e => e.level === 'log' || e.level === 'info').length;
  const c1 = document.getElementById('errCount');
  if (c1) c1.textContent = String(errCount);
  const badge = document.getElementById('dbgTabBadge');
  if (badge) {
    badge.textContent = String(errCount);
    badge.classList.toggle('zero', errCount === 0);
  }
  const eEl = document.getElementById('dbgErrNum');
  const wEl = document.getElementById('dbgWarnNum');
  const lEl = document.getElementById('dbgLogNum');
  if (eEl) eEl.textContent = String(errCount);
  if (wEl) wEl.textContent = String(warnCount);
  if (lEl) lEl.textContent = String(logCount);
}

function setDebugFilter(lvl, btn) {
  debugFilter = lvl || 'all';
  document.querySelectorAll('.dbg-chip').forEach(b => b.classList.toggle('active', b === btn || b.dataset.lvl === debugFilter));
  renderDebugConsole();
}

function renderDebugConsole() {
  updateDebugCounters();
  const listEl = document.getElementById('dbgList');
  if (!listEl) return;
  const filtered = debugEntries.map((item, idx) => ({ item, idx })).filter(({ item }) => {
    if (debugFilter === 'all') return true;
    if (debugFilter === 'log') return item.level === 'log' || item.level === 'info';
    return item.level === debugFilter;
  });
  if (!filtered.length) {
    listEl.innerHTML = '<div class="dbg-empty">' + (debugEntries.length ? 'لا توجد عناصر ضمن هذا الفلتر.' : 'لا توجد أخطاء أو سجلات بعد. شغّل المعاينة أو تفاعل مع التطبيق لرصد أي خطأ فوراً.') + '</div>';
    return;
  }
  listEl.innerHTML = filtered.map(({ item, idx }) => {
    const lvl = item.level === 'error' ? 'error' : (item.level === 'warn' ? 'warn' : 'log');
    const icon = lvl === 'error' ? '❌' : (lvl === 'warn' ? '⚠️' : '📝');
    const loc = item.line ? ('L' + item.line + (item.col ? ':' + item.col : '')) : (item.source || 'runtime');
    const fixBtn = (lvl === 'error' || lvl === 'warn')
      ? '<button type="button" class="btn btn-primary btn-sm" style="width:auto;min-height:28px;padding:3px 9px;margin-top:6px;" onclick="fixErrorsWithAI(' + idx + ')">🪄 إصلاح هذا الخطأ بالذكاء</button>'
      : '';
    const stackHtml = item.stack ? '<details style="margin-top:5px;"><summary style="font-size:10px;color:var(--muted);cursor:pointer;">تفاصيل Stack Trace</summary><div class="dbg-stack">' + escapeHtml(item.stack) + '</div></details>' : '';
    return '<div class="dbg-item lvl-' + lvl + '"><div class="dbg-head"><span>' + icon + ' ' + escapeHtml(loc) + '</span><span>' + escapeHtml(item.time) + '</span></div><div class="dbg-msg">' + escapeHtml(item.msg) + '</div>' + stackHtml + fixBtn + '</div>';
  }).join('');
}

function addDebugEntry({ level = 'log', msg = '', line = 0, col = 0, source = '', stack = '' }) {
  const t = new Date().toLocaleTimeString('en-GB', { hour12: false });
  const entry = { level, msg: String(msg || ''), line: Number(line || 0), col: Number(col || 0), source: String(source || ''), stack: String(stack || ''), time: t };
  debugEntries.unshift(entry);
  if (debugEntries.length > 100) debugEntries.pop();
  if (level === 'error') {
    previewErrors.unshift('[' + t + '] Line ' + (line || '?') + ': ' + entry.msg);
    if (previewErrors.length > 30) previewErrors.pop();
    const box = document.getElementById('consoleBox');
    if (box) box.innerHTML = previewErrors.map(e => '<div>' + escapeHtml(e) + '</div>').join('');
  }
  renderDebugConsole();
}

function addConsoleError(msg, line, col, stack) {
  addDebugEntry({ level: 'error', msg, line, col, source: 'runtime', stack });
}

function resetConsole() {
  previewErrors = [];
  debugEntries = [];
  const box = document.getElementById('consoleBox');
  if (box) box.textContent = 'Console ready (no errors).';
  renderDebugConsole();
}

function clearDebugConsole() {
  resetConsole();
  toast('تم مسح سجل الأخطاء والكونسول 🧹');
}

function reloadPreviewAndDebug() {
  reloadPreview();
  switchSub('debug');
}

async function copyDebugReport() {
  if (!debugEntries.length) return toast('لا توجد سجلات لنسخها');
  const report = debugEntries.map(e => '[' + e.time + '] [' + e.level.toUpperCase() + ']' + (e.line ? ' L' + e.line : '') + ' ' + e.msg + (e.stack ? '\n' + e.stack : '')).join('\n\n');
  try { await navigator.clipboard.writeText(report); toast('تم نسخ تقرير الأخطاء ✓'); }
  catch { toast('تعذّر النسخ التلقائي'); }
}

function setDbgStatus(msg, show = true) {
  const el = document.getElementById('dbgStatusBar');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('show', !!show && !!msg);
}

function toggleConsole() {
  const box = document.getElementById('consoleBox');
  if (box) box.classList.toggle('show');
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
    };
    req.onsuccess = e => { db = e.target.result; resolve(db); };
    req.onerror = e => reject(e.target.error);
  });
}
function idbPut(store, val) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(val);
    tx.oncomplete = () => res(true);
    tx.onerror = e => rej(e.target.error);
  });
}
function idbGetAll(store) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => res(req.result || []);
    req.onerror = e => rej(e.target.error);
  });
}
function idbGet(store, key) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => res(req.result);
    req.onerror = e => rej(e.target.error);
  });
}
function idbDelete(store, key) {
  return new Promise((res, rej) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => res(true);
    tx.onerror = e => rej(e.target.error);
  });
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
  if (viewId === 'vProjects') renderProjects();
}

function switchSub(tab) {
  document.querySelectorAll('.subtab').forEach(t => t.classList.toggle('active', t.dataset.sub === tab));
  document.getElementById('subPreview').style.display = tab === 'preview' ? 'block' : 'none';
  document.getElementById('subFiles').style.display = tab === 'files' ? 'block' : 'none';
  document.getElementById('subDebug').style.display = tab === 'debug' ? 'block' : 'none';
  document.getElementById('subCode').style.display = tab === 'code' ? 'block' : 'none';
  document.getElementById('subAssets').style.display = tab === 'assets' ? 'block' : 'none';
  document.getElementById('subSql').style.display = tab === 'sql' ? 'block' : 'none';
  if (tab !== 'preview' && visualEditMode) toggleVisualEditMode(false, true);
  if (tab === 'files') renderFilesExplorer();
  if (tab === 'debug') renderDebugConsole();
  if (tab === 'sql') renderDatabaseTab();
}

function setPreviewWidth(w) { document.getElementById('previewFrame').style.width = w; }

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

// === مهلة زمنية للاتصال (Timeout) ===
async function fetchWithTimeout(url, options = {}, timeoutMs = 28000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('انتهت مهلة الاتصال (بطء الإنترنت)');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// === تجريد التعليقات والنصوص قبل فحص الكود ===
function stripStringsAndComments(js) {
  return (js || '').replace(/`(?:\\[\s\S]|[^`])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (tok) => {
    if (tok.startsWith('/*') || tok.startsWith('//')) return '';
    return '""';
  });
}

// === برومبت نظام صارم ضد الاختصار والكسل (Strict Anti-Laziness System Prompt) ===
const STRICT_SYSTEM_PROMPT = [
  'أنت مهندس برمجيات خبير ومطور Full-Stack محترف لبناء تطبيقات وألعاب عربية كاملة بمستوى إنتاجي (Production-Ready).',
  'قواعد نظام إلزامية لا يجوز مخالفتها تحت أي ظرف:',
  '1. يُمنع منعاً باتاً كتابة أي تعليقات اختصار أو تخطٍ مثل: // TODO أو // FIXME أو // ... أو /* ... */ أو // rest of code أو // add more here أو "بقية الكود" أو "اختصاراً".',
  '2. يُمنع تقليص أو حذف أي تبويب أو قسم أو بطاقة أو نموذج أو قالب أو ميزة طلبها المستخدم — نفّذ كل تفصيل بالكامل.',
  '3. يُمنع إرجاع واجهة شكلية أو أزرار بدون دوال تفاعلية شغالة 100% — كل زر وأيقونة وتبويب وإعداد يجب أن يؤدي وظيفة حقيقية داخل التطبيق.',
  '4. يُمنع تماماً استخدام alert() أو prompt() أو confirm() أو كلمة "قريباً" — استبدلها دائماً بنوافذ منبثقة (Modal) وتنبيهات (Toast) داخلية.',
  '5. التزم بالتجاوب الكامل مع Android وiOS والكمبيوتر (viewport-fit=cover، box-sizing:border-box، min-height:100dvh، env(safe-area-inset-*)، وحقول font-size:16px لمنع تكبير iOS).',
  '6. عند تفعيل التصميم الحديث استخدم Tailwind CSS (`<script src="https://cdn.tailwindcss.com"><\/script>`) مع أيقونات Lucide (`<script src="https://unpkg.com/lucide@latest"><\/script>` و`lucide.createIcons()`) لبناء واجهة عصرية فاخرة بتدرجات وظلال وتناسق احترافي.',
  '7. عند الحاجة للصوت استخدم Web Audio API (AudioContext واحد singleton مع resume) وwindow.speechSynthesis بأمان بدون روابط خارجية هشة.',
  '8. عند عرض أي بيانات نصية من المستخدم داخل HTML استخدم دالة escapeHtml لمنع XSS.',
  '9. أعد الكود الكامل المطلوب فقط بالصيغة المحددة بدون مقدمات أو اعتذارات أو شروحات خارجية.'
].join('\n');

// === تضمين Tailwind CSS و Lucide Icons تلقائياً (Phase 5A) ===
function ensureModernUiLibs(html, enabled = true) {
  let out = String(html || '');
  if (!enabled) return out;
  const toAdd = [];
  if (!/cdn\.tailwindcss\.com/i.test(out)) {
    toAdd.push('<script src="https://cdn.tailwindcss.com"><\/script>');
  }
  if (!/unpkg\.com\/lucide|lucide@latest|lucide\.min\.js/i.test(out)) {
    toAdd.push('<script src="https://unpkg.com/lucide@latest"><\/script>');
  }
  if (!toAdd.length) return out;
  const block = toAdd.join('\n');
  if (/<\/head>/i.test(out)) return out.replace(/<\/head>/i, () => block + '\n</head>');
  if (/<head[^>]*>/i.test(out)) return out.replace(/<head[^>]*>/i, m => m + '\n' + block);
  return block + '\n' + out;
}

// === الذاكرة البرمجية للمشروع (Project Context Summary - Phase 5A) ===
function extractJsFunctions(jsCode) {
  const src = String(jsCode || '');
  const found = [];
  const seen = new Set();
  const re1 = /(?:async\s+)?function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g;
  const re2 = /(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[a-zA-Z_$][a-zA-Z0-9_$]*)\s*=>/g;
  let m;
  while ((m = re1.exec(src)) !== null) {
    if (!seen.has(m[1])) { seen.add(m[1]); found.push(m[1] + '()'); }
  }
  while ((m = re2.exec(src)) !== null) {
    if (!seen.has(m[1])) { seen.add(m[1]); found.push(m[1] + '()'); }
  }
  return found.slice(0, 60);
}

function extractSqlTablesSummary(sqlText) {
  const src = String(sqlText || '');
  const tables = [];
  const re = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:public\.)?([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([\s\S]*?)\);/gi;
  let m;
  while ((m = re.exec(src)) !== null) {
    const cols = m[2].split(',').map(c => c.trim().split(/\s+/)[0]).filter(c => c && !/^(PRIMARY|FOREIGN|UNIQUE|CHECK|CONSTRAINT)$/i.test(c));
    tables.push(m[1] + '(' + cols.slice(0, 12).join(', ') + ')');
  }
  return tables;
}

function buildProjectContextSummary(project) {
  if (!project) return '';
  const files = ensureProjectFiles(project);
  const fileEntries = Object.keys(files).map(name => name + ' (' + String(files[name] || '').length + ' chars)');
  const tables = extractSqlTablesSummary(project.sql || '');
  const jsFuncs = extractJsFunctions(files['app.js'] || '');
  const domC = typeof extractDomContract === 'function' ? extractDomContract(files['index.html'] || '') : { ids: [], handlers: [] };
  const planSnippet = String(project.plan || files['PLAN.md'] || '').trim().slice(0, 600);
  const lines = [
    '=== الذاكرة البرمجية للمشروع (لا تحذف أو تكسر هذه المكونات!) ===',
    '- المشروع: ' + (project.name || 'بدون اسم') + ' | النوع: ' + (project.domain || 'auto') + ' | المحرك: ' + (project.engine || 'web') + ' | Supabase: ' + (project.useSupabase ? 'مفعّل' : 'غير مفعّل'),
    '- الملفات الحالية: ' + fileEntries.join(', '),
    tables.length ? ('- جداول schema.sql: ' + tables.join(' | ')) : '- جداول schema.sql: لا توجد (حفظ محلي localStorage)',
    jsFuncs.length ? ('- أهم الدوال الموجودة في app.js: ' + jsFuncs.join(', ')) : '',
    domC.ids.length ? ('- أبرز معرّفات DOM (IDs): ' + domC.ids.slice(0, 40).join(', ')) : '',
    domC.handlers.length ? ('- معالجات الأحداث المستخدمة: ' + domC.handlers.slice(0, 30).join(', ')) : '',
    planSnippet ? ('- ملخص الخطة:\n' + planSnippet) : ''
  ].filter(Boolean);
  return lines.join('\n');
}

const LITE_MODEL_WARN_MSG = 'تم استخدام نموذج خفيف (قد تكون النتيجة مبسطة) — أضف مفتاحاً ثانياً أو بدّل المزوّد لنتائج احترافية';

function isLiteModel(modelLabel) {
  return /(?:^|[/:_\-\s])(lite|flash-lite|nano|mini|tiny|flash-8b|1\.7b|3b|7b|8b)(?:[/:_\-\s()]|$)/i.test(String(modelLabel || ''));
}

function setLiteModelWarning(show, modelLabel) {
  const txt = '⚠️ ' + LITE_MODEL_WARN_MSG + (modelLabel ? (' · النموذج: ' + modelLabel) : '');
  const gEl = document.getElementById('genLiteWarn');
  if (gEl) {
    gEl.classList.toggle('show', !!show);
    const sp = gEl.querySelector('span');
    if (sp) sp.textContent = txt;
  }
  const sEl = document.getElementById('liteModelWarn');
  const sTxt = document.getElementById('liteModelWarnText');
  if (sEl) sEl.classList.toggle('show', !!show);
  if (sTxt) sTxt.textContent = txt;
}

function setGenStageUI(activeStage, doneStages = []) {
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById('genStage' + i);
    if (!el) continue;
    el.classList.toggle('done', doneStages.includes(i));
    el.classList.toggle('active', activeStage === i && !doneStages.includes(i));
  }
}

function findLazinessIssues(code) {
  const src = String(code || '');
  const issues = [];
  if (/\/\/\s*(?:todo|fixme|\.\.\.|rest\s+of|add\s+more|implement\s+here|your\s+code|باقي\s+الكود|بقية\s+الكود|أكمل\s+هنا|اختصار)/i.test(src)) {
    issues.push('يحتوي على تعليقات اختصار/كسل ممنوعة (مثل // TODO أو // ...)');
  }
  if (/\/\*\s*(?:\.\.\.|todo|fixme|rest\s+of|same\s+as|باقي\s+الكود|بقية\s+الكود|اختصار)/i.test(src)) {
    issues.push('يحتوي على تعليق كتلة اختصار ممنوع (مثل /* ... */)');
  }
  if (/>\s*(?:قريباً|coming\s+soon)\s*</i.test(src)) {
    issues.push('يحتوي على عناصر غير مكتملة تحمل نص "قريباً"');
  }
  return issues;
}

// === فلتر الجودة الذكي + فحص صيغة JS + منع الكسل ===
function validateGeneratedCode(txt, finishReason) {
  const issues = [];
  const lower = (txt || '').toLowerCase();
  if (!lower.includes('<html')) issues.push('الملف لا يحتوي على وسم <html>');
  if (!lower.includes('</html>') || finishReason === 'MAX_TOKENS') {
    issues.push('الكود انقطع قبل نهايته </html> بسبب حجمه');
  }
  if (/[\u0400-\u04FF]/.test(txt || "")) issues.push('يحتوي على حروف غريبة/روسية غير مسموحة في الكود');
  if (lower.includes('particlespeeds')) issues.push('استخدام خاصية particleSpeeds غير الموجودة في Phaser 3.60');
  if (/\]\(https?:\/\//i.test(txt || '') || lower.includes('[https://')) issues.push('يحتوي على روابط Markdown مكسورة داخل الكود');

  findLazinessIssues(txt).forEach(msg => issues.push(msg));

  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, hasAlert = false, hasPrompt = false, hasConfirm = false;
  while ((m = re.exec(txt || '')) !== null) {
    const rawJs = m[1] || '';
    const cleaned = stripStringsAndComments(rawJs);
    if (/\balert\s*\(/i.test(cleaned)) hasAlert = true;
    if (/\bprompt\s*\(/i.test(cleaned)) hasPrompt = true;
    if (/\bconfirm\s*\(/i.test(cleaned)) hasConfirm = true;
    try {
      new Function(rawJs);
    } catch (synErr) {
      issues.push('خطأ في صيغة JavaScript (Syntax): ' + synErr.message);
    }
  }
  if (hasAlert) issues.push('استخدام alert() الممنوعة — استبدلها بنافذة منبثقة (Modal)');
  if (hasPrompt) issues.push('استخدام prompt() الممنوعة — استبدلها بحقل إدخال داخل Modal');
  if (hasConfirm) issues.push('استخدام confirm() الممنوعة — استبدلها بنافذة تأكيد Modal');
  return issues;
}
