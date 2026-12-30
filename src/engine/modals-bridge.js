const DEFAULT_SB = {
  url: 'https://uuipdtwptdjgtoogysat.supabase.co',
  key: 'sb_publishable_WKg4bbnS40g0earUUyvuug_EeQFOBNr'
};
const DB_NAME = 'AppForgeV22DB';
const DB_VER = 4;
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

document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  const appOv = document.getElementById('afModalOverlay');
  if (appOv && appOv.classList.contains('show')) { closeAppModal(); return; }
  const seOv = document.getElementById('afSelfEditOverlay');
  if (seOv && seOv.classList.contains('show') && typeof closeSelfEditModal === 'function') {
    closeSelfEditModal();
  }
});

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
