// === قفل وفحص الإعدادات ===
function setFieldsDisabled(disabled) {
  ['aiProxyEnabled', 'aiProxyUrl', 'geminiKey', 'geminiKeysExtra', 'aiFallbackOrder', 'aiStrictStrongMode', 'openrouterKey', 'openrouterModel', 'groqKey', 'groqModel', 'customAiUrl', 'customAiKey', 'customAiModel', 'ghRepo', 'ghToken', 'sbUrl', 'sbKey', 'expTargetBranch', 'expGhFolder', 'expIncludeReadme', 'expIncludeManifest', 'expIncludeSql', 'expIncludeOta', 'expIncludeGitReady', 'tgChatId'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = disabled;
  });
  const saveBtn = document.getElementById('btnSaveSet');
  if (saveBtn) saveBtn.disabled = disabled;
  const lockBtn = document.getElementById('btnToggleLock');
  const lockTxt = document.getElementById('lockStatus');
  if (disabled) {
    settingsUnlocked = false;
    if (lockBtn) { lockBtn.textContent = '🔓 فتح التعديل'; lockBtn.className = 'btn btn-warn'; }
    if (lockTxt) lockTxt.textContent = 'الحالة: مقفلة للحماية من التعديل بالخطأ 🔒';
  } else {
    settingsUnlocked = true;
    if (lockBtn) { lockBtn.textContent = '🔒 قفل بدون حفظ'; lockBtn.className = 'btn btn-ghost'; }
    if (lockTxt) lockTxt.textContent = 'الحالة: وضع التعديل مفتوح ✏️';
  }
}
function toggleSettingsLock() { setFieldsDisabled(settingsUnlocked); }
function toggleVis(id, btn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.type = el.type === 'password' ? 'text' : 'password';
  btn.textContent = el.type === 'password' ? '👁️' : '🙈';
}
function getExportSettings() {
  const branchRaw = String(document.getElementById('expTargetBranch')?.value || 'main').trim();
  const folderRaw = String(document.getElementById('expGhFolder')?.value || 'projects').trim().replace(/^\/+|\/+$/g, '');
  return {
    branch: branchRaw || 'main',
    ghFolder: folderRaw || 'projects',
    includeReadme: document.getElementById('expIncludeReadme') ? !!document.getElementById('expIncludeReadme').checked : true,
    includeManifest: document.getElementById('expIncludeManifest') ? !!document.getElementById('expIncludeManifest').checked : true,
    includeSql: document.getElementById('expIncludeSql') ? !!document.getElementById('expIncludeSql').checked : true,
    includeOta: document.getElementById('expIncludeOta') ? !!document.getElementById('expIncludeOta').checked : true,
    includeGitReady: document.getElementById('expIncludeGitReady') ? !!document.getElementById('expIncludeGitReady').checked : true
  };
}
function openExportSettings() {
  go('vSettings');
  setTimeout(() => {
    const grp = document.getElementById('settingsDevGroup');
    if (grp) grp.open = true;
    const card = document.getElementById('exportSettingsCard');
    if (card && typeof card.scrollIntoView === 'function') card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 80);
}
function refreshBadges() {
  const gCount = getGeminiKeys().length;
  const orCount = getProviderKeys('openrouter').length;
  const gqCount = getProviderKeys('groq').length;
  const customOn = typeof hasCustomAiProvider === 'function' && hasCustomAiProvider();
  const pxOn = typeof isCloudProxyEnabled === 'function' ? isCloudProxyEnabled() : true;
  const t = document.getElementById('ghToken').value.trim();
  const u = document.getElementById('sbUrl').value.trim();
  const setB = (id, ok, txtOk, txtNo) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = ok ? txtOk : txtNo;
    el.style.color = ok ? '#10b981' : '#94a3b8';
    el.style.borderColor = ok ? 'rgba(16,185,129,.4)' : 'rgba(148,163,184,.3)';
  };
  setB('badgeProxy', pxOn, 'مفعّل افتراضياً ✓', 'معطّل');
  setB('badgeGem', gCount > 0, gCount > 1 ? (gCount + ' مفاتيح ✓') : 'مفتاح واحد ✓', 'اختياري');
  const fbParts = [];
  if (customOn) fbParts.push('Custom');
  if (orCount) fbParts.push('OR');
  if (gqCount) fbParts.push('Groq');
  setB('badgeFallback', fbParts.length > 0, fbParts.join(' + ') + ' ✓', 'اختياري');
  setB('badgeCustomAi', customOn, 'مربوط ✓', 'اختياري');
  const hint = document.getElementById('gemKeyCountHint');
  if (hint) {
    hint.textContent = gCount > 1
      ? ('✓ تم تفعيل التدوير التلقائي بين ' + gCount + ' مفاتيح Gemini عند 429.')
      : 'اختياري — التطبيق يعمل فوراً عبر البروكسي السحابي، ويمكنك إضافة مفاتيح Gemini كنسخة احتياطية إضافية.';
  }
  setB('badgeGh', !!t, 'مربوط ✓', 'غير مربوط');
  setB('badgeSb', !!u, 'جاهز ✓', 'غير مضاف');
  const expB = document.getElementById('badgeExport');
  if (expB) {
    const ec = getExportSettings();
    expB.textContent = ec.branch + ' · ' + (ec.includeOta ? 'OTA' : 'نظيف');
  }
}

async function loadSettings() {
  const getV = async (k, def = '') => { const r = await idbGet('settings', k); return r ? r.v : def; };
  document.getElementById('sbUrl').value = await getV('sbUrl', DEFAULT_SB.url);
  document.getElementById('sbKey').value = await getV('sbKey', DEFAULT_SB.key);
  if (document.getElementById('aiProxyUrl')) document.getElementById('aiProxyUrl').value = await getV('aiProxyUrl', DEFAULT_CLOUD_PROXY_URL);
  document.getElementById('geminiKey').value = await getV('geminiKey', '');
  if (document.getElementById('geminiKeysExtra')) document.getElementById('geminiKeysExtra').value = await getV('geminiKeysExtra', '');
  if (document.getElementById('aiFallbackOrder')) document.getElementById('aiFallbackOrder').value = await getV('aiFallbackOrder', 'proxy_first');
  if (document.getElementById('openrouterKey')) document.getElementById('openrouterKey').value = await getV('openrouterKey', '');
  if (document.getElementById('openrouterModel')) document.getElementById('openrouterModel').value = await getV('openrouterModel', OPENROUTER_DEFAULT_MODEL);
  if (document.getElementById('groqKey')) document.getElementById('groqKey').value = await getV('groqKey', '');
  if (document.getElementById('groqModel')) document.getElementById('groqModel').value = await getV('groqModel', GROQ_FREE_FALLBACK_MODELS[0]);
  if (document.getElementById('customAiUrl')) document.getElementById('customAiUrl').value = await getV('customAiUrl', '');
  if (document.getElementById('customAiKey')) document.getElementById('customAiKey').value = await getV('customAiKey', '');
  if (document.getElementById('customAiModel')) document.getElementById('customAiModel').value = await getV('customAiModel', '');
  document.getElementById('ghRepo').value = await getV('ghRepo', 'zaaz43707-cell/appforge');
  document.getElementById('ghToken').value = await getV('ghToken', '');
  if (document.getElementById('expTargetBranch')) document.getElementById('expTargetBranch').value = await getV('expTargetBranch', 'main');
  if (document.getElementById('expGhFolder')) document.getElementById('expGhFolder').value = await getV('expGhFolder', 'projects');
  if (document.getElementById('tgChatId')) document.getElementById('tgChatId').value = await getV('tgChatId', '');
  for (const ck of ['aiProxyEnabled', 'aiStrictStrongMode', 'expIncludeReadme', 'expIncludeManifest', 'expIncludeSql', 'expIncludeOta', 'expIncludeGitReady']) {
    const el = document.getElementById(ck);
    if (el) {
      const saved = await getV(ck, true);
      el.checked = saved === true || saved === 'true' || saved === '1';
    }
  }
  refreshBadges();
  setFieldsDisabled(true);
}
async function saveSettings() {
  for (const k of ['sbUrl', 'sbKey', 'aiProxyUrl', 'geminiKey', 'geminiKeysExtra', 'aiFallbackOrder', 'openrouterKey', 'openrouterModel', 'groqKey', 'groqModel', 'customAiUrl', 'customAiKey', 'customAiModel', 'ghRepo', 'ghToken', 'expTargetBranch', 'expGhFolder', 'tgChatId']) {
    const el = document.getElementById(k);
    if (el) await idbPut('settings', { k, v: el.value.trim() });
  }
  for (const ck of ['aiProxyEnabled', 'aiStrictStrongMode', 'expIncludeReadme', 'expIncludeManifest', 'expIncludeSql', 'expIncludeOta', 'expIncludeGitReady']) {
    const el = document.getElementById(ck);
    if (el) await idbPut('settings', { k: ck, v: !!el.checked });
  }
  refreshBadges();
  setFieldsDisabled(true);
  if (typeof refreshPerfMonitorMetrics === 'function') refreshPerfMonitorMetrics(true);
  logDiag('Settings saved and locked (CloudProxy: ' + (isCloudProxyEnabled() ? 'ON' : 'OFF') + ', CustomAI: ' + (hasCustomAiProvider() ? 'ON' : 'OFF') + ', StrictStrong: ' + (isStrictStrongMode() ? 'ON' : 'OFF') + ', Gemini keys: ' + getGeminiKeys().length + ', OR: ' + getProviderKeys('openrouter').length + ', Groq: ' + getProviderKeys('groq').length + ').');
  toast('تم الحفظ وقفل الإعدادات بنجاح ✓');
}

// === ترميز Base64 آمن للعربية والإيموجي (TextEncoder) ===
function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

// === طبقة ربط Supabase الحقيقية للتطبيقات المولّدة (window.afDB + window.afAuth) ===
function buildSupabaseBridgeScript(project, sbUrl, sbKey) {
  const appId = project && project.id ? project.id : 'app';
  const useAuth = !!(project && project.useAuth);
  const urlLit = JSON.stringify(String(sbUrl || '').replace(/\/+$/, ''));
  const keyLit = JSON.stringify(String(sbKey || ''));
  const appLit = JSON.stringify(appId);
  return '\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"><\/script>\n<script>(function(){if(window.afDB&&window.afDB.__ready)return;var APP_ID=' + appLit + ',SB_URL=' + urlLit + ',SB_KEY=' + keyLit + ';try{if(window.supabase&&SB_URL&&SB_KEY){window.afSB=window.supabase.createClient(SB_URL,SB_KEY);}}catch(_){}function lk(t){return"app_"+APP_ID+"_db_"+t;}function lGet(t){try{return JSON.parse(localStorage.getItem(lk(t))||"[]");}catch(_){return[];}}function lSet(t,rows){try{localStorage.setItem(lk(t),JSON.stringify(rows||[]));}catch(_){}}window.afDB={__ready:true,status:function(){return{connected:!!window.afSB,url:SB_URL,appId:APP_ID};},table:function(name){var t=String(name||"").trim();return{list:async function(limit){limit=limit||50;if(window.afSB){try{var r=await window.afSB.from(t).select("*").order("id",{ascending:false}).limit(limit);if(!r.error&&Array.isArray(r.data)){lSet(t,r.data);return{data:r.data,source:"supabase",error:null};}return{data:lGet(t),source:"local",error:r.error?r.error.message:"query_failed"};}catch(e){return{data:lGet(t),source:"local",error:e.message};}}return{data:lGet(t),source:"local",error:null};},add:async function(row){var item=Object.assign({},row||{});if(window.afSB){try{var r=await window.afSB.from(t).insert(item).select();if(!r.error&&r.data&&r.data[0]){var cached=lGet(t);cached.unshift(r.data[0]);lSet(t,cached);return{data:r.data[0],source:"supabase",error:null};}}catch(_){}}item.id=item.id||Date.now();item.created_at=item.created_at||new Date().toISOString();var all=lGet(t);all.unshift(item);lSet(t,all);return{data:item,source:"local",error:null};},update:async function(id,patch){if(window.afSB){try{var r=await window.afSB.from(t).update(patch||{}).eq("id",id).select();if(!r.error)return{data:(r.data&&r.data[0])||patch,source:"supabase",error:null};}catch(_){}}var all=lGet(t).map(function(x){return String(x.id)===String(id)?Object.assign({},x,patch):x;});lSet(t,all);return{data:patch,source:"local",error:null};},remove:async function(id){if(window.afSB){try{var r=await window.afSB.from(t).delete().eq("id",id);if(!r.error){lSet(t,lGet(t).filter(function(x){return String(x.id)!==String(id);}));return{ok:true,source:"supabase",error:null};}}catch(_){}}lSet(t,lGet(t).filter(function(x){return String(x.id)!==String(id);}));return{ok:true,source:"local",error:null};}};}};'
    + (useAuth ? 'window.afAuth={signUp:async function(email,password){if(!window.afSB)throw new Error("Supabase غير متصل");return await window.afSB.auth.signUp({email:email,password:password});},signIn:async function(email,password){if(!window.afSB)throw new Error("Supabase غير متصل");return await window.afSB.auth.signInWithPassword({email:email,password:password});},signOut:async function(){if(!window.afSB)return;return await window.afSB.auth.signOut();},getUser:async function(){if(!window.afSB)return null;try{var r=await window.afSB.auth.getUser();return r&&r.data?r.data.user:null;}catch(_){return null;}}};' : '')
    + '})();<\/script>';
}

// === جسر الصلاحيات الأصلية للتطبيقات المولّدة (window.afNative — Capacitor + Browser Fallback — Phase 7) ===
function buildNativeBridgeScript() {
  const code = [
    '(function(){',
    'if(window.afNative&&window.afNative.__ready)return;',
    'function cap(){return window.Capacitor||null;}',
    'function plugins(){var c=cap();return(c&&c.Plugins)?c.Plugins:{};}',
    'function isNative(){var c=cap();if(!c)return false;try{if(typeof c.isNativePlatform==="function")return!!c.isNativePlatform();}catch(_){}return!!(c.Plugins&&Object.keys(c.Plugins).length);}',
    'function showMiniToast(msg){try{var old=document.getElementById("afNativeToast");if(old)old.remove();var el=document.createElement("div");el.id="afNativeToast";el.setAttribute("dir","rtl");el.style.cssText="position:fixed;bottom:calc(20px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:#0f172a;color:#f8fafc;border:1px solid #06b6d4;border-radius:99px;padding:9px 16px;font:700 12px system-ui;z-index:100002;box-shadow:0 8px 24px rgba(0,0,0,.45);max-width:90vw;text-align:center;";el.textContent=String(msg||"");document.body.appendChild(el);setTimeout(function(){if(el.parentNode)el.parentNode.removeChild(el);},3200);}catch(_){}}',
    'function b64FromStr(str){try{var bytes=new TextEncoder().encode(String(str||""));var bin="";for(var i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);return btoa(bin);}catch(_){return"";}}',
    'window.afNative={',
    '__ready:true,',
    'isNative:isNative,',
    'capabilities:function(){var p=plugins();return{isNative:isNative(),camera:!!p.Camera,notifications:!!p.LocalNotifications,share:!!(p.Share||(typeof navigator!=="undefined"&&navigator.share)),filesystem:!!p.Filesystem,haptics:!!(p.Haptics||(typeof navigator!=="undefined"&&navigator.vibrate))};},',
    'takePhoto:async function(opts){',
    'opts=opts||{};var p=plugins();',
    'if(isNative()&&p.Camera&&typeof p.Camera.getPhoto==="function"){',
    'try{var photo=await p.Camera.getPhoto({quality:opts.quality||85,allowEditing:!!opts.allowEditing,resultType:"dataUrl",source:opts.source||"CAMERA"});return{dataUrl:photo.dataUrl||"",format:photo.format||"jpeg",source:"capacitor"};}catch(e){return{dataUrl:"",format:"",source:"capacitor",cancelled:true,error:e&&e.message?e.message:String(e)};}',
    '}',
    'if(typeof document==="undefined")return{dataUrl:"",format:"",source:"none",cancelled:true};',
    'return await new Promise(function(resolve){',
    'var inp=document.createElement("input");inp.type="file";inp.accept="image/*";if(opts.capture!==false)inp.setAttribute("capture",opts.capture||"environment");inp.style.display="none";',
    'var done=false;function finish(res){if(done)return;done=true;if(inp.parentNode)inp.parentNode.removeChild(inp);resolve(res);}',
    'inp.onchange=function(){var f=inp.files&&inp.files[0];if(!f)return finish({dataUrl:"",format:"",source:"browser",cancelled:true});var r=new FileReader();r.onload=function(){finish({dataUrl:String(r.result||""),format:(f.type||"image/jpeg").split("/")[1]||"jpeg",name:f.name||"",source:"browser"});};r.onerror=function(){finish({dataUrl:"",format:"",source:"browser",error:"read_failed"});};r.readAsDataURL(f);};',
    'inp.oncancel=function(){finish({dataUrl:"",format:"",source:"browser",cancelled:true});};',
    'document.body.appendChild(inp);inp.click();',
    '});',
    '},',
    'notify:async function(title,body,opts){',
    'opts=opts||{};var t=String(title||"تنبيه"),b=String(body||"");var p=plugins();',
    'if(isNative()&&p.LocalNotifications&&typeof p.LocalNotifications.schedule==="function"){',
    'try{if(typeof p.LocalNotifications.requestPermissions==="function"){var perm=await p.LocalNotifications.requestPermissions();if(perm&&perm.display==="denied")throw new Error("permission_denied");}var nid=opts.id||Math.floor(Date.now()%2147483000);await p.LocalNotifications.schedule({notifications:[{title:t,body:b,id:nid,schedule:{at:new Date(Date.now()+(opts.delayMs||500))}}]});return{ok:true,id:nid,source:"capacitor"};}catch(e){showMiniToast(t+(b?": "+b:""));return{ok:true,source:"toast",fallbackReason:e&&e.message?e.message:String(e)};}',
    '}',
    'if(typeof Notification!=="undefined"){',
    'try{var st=Notification.permission;if(st==="default"&&typeof Notification.requestPermission==="function")st=await Notification.requestPermission();if(st==="granted"){new Notification(t,{body:b});return{ok:true,source:"web-notification"};}}catch(_){}',
    '}',
    'showMiniToast(t+(b?": "+b:""));',
    'return{ok:true,source:"toast"};',
    '},',
    'share:async function(opts){',
    'opts=opts||{};var payload={title:opts.title||document.title||"",text:opts.text||"",url:opts.url||""};var p=plugins();',
    'if(isNative()&&p.Share&&typeof p.Share.share==="function"){',
    'try{await p.Share.share(payload);return{ok:true,source:"capacitor"};}catch(e){return{ok:false,source:"capacitor",error:e&&e.message?e.message:String(e)};}',
    '}',
    'if(typeof navigator!=="undefined"&&typeof navigator.share==="function"){',
    'try{await navigator.share(payload);return{ok:true,source:"web-share"};}catch(e){if(e&&e.name==="AbortError")return{ok:false,cancelled:true,source:"web-share"};}',
    '}',
    'var txt=[payload.title,payload.text,payload.url].filter(Boolean).join("\\n");',
    'if(txt&&typeof navigator!=="undefined"&&navigator.clipboard&&typeof navigator.clipboard.writeText==="function"){',
    'try{await navigator.clipboard.writeText(txt);showMiniToast("تم نسخ المحتوى للمشاركة ✓");return{ok:true,source:"clipboard"};}catch(_){}',
    '}',
    'if(txt)showMiniToast(txt);',
    'return{ok:!!txt,source:txt?"toast":"none"};',
    '},',
    'saveFile:async function(filename,content,mimeType){',
    'var name=String(filename||"file.txt"),mime=String(mimeType||"text/plain;charset=utf-8"),text=String(content===undefined||content===null?"":content);var p=plugins();',
    'if(isNative()&&p.Filesystem&&typeof p.Filesystem.writeFile==="function"){',
    'try{var out=await p.Filesystem.writeFile({path:name,data:text,directory:"DOCUMENTS",encoding:"utf8"});return{ok:true,uri:out&&out.uri?out.uri:"",source:"capacitor"};}catch(e){try{var out2=await p.Filesystem.writeFile({path:name,data:b64FromStr(text),directory:"DOCUMENTS"});return{ok:true,uri:out2&&out2.uri?out2.uri:"",source:"capacitor"};}catch(_){}}',
    '}',
    'try{var blob=new Blob([text],{type:mime});var url=URL.createObjectURL(blob);var a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();if(a.parentNode)a.parentNode.removeChild(a);setTimeout(function(){URL.revokeObjectURL(url);},1500);return{ok:true,source:"browser-download"};}catch(e){return{ok:false,source:"browser-download",error:e&&e.message?e.message:String(e)};}',
    '},',
    'haptic:async function(style){',
    'var lvl=String(style||"medium").toUpperCase();var p=plugins();',
    'if(isNative()&&p.Haptics){',
    'try{if(lvl==="LIGHT"||lvl==="MEDIUM"||lvl==="HEAVY"){await p.Haptics.impact({style:lvl});}else if(typeof p.Haptics.vibrate==="function"){await p.Haptics.vibrate({duration:40});}return{ok:true,source:"capacitor"};}catch(_){}',
    '}',
    'if(typeof navigator!=="undefined"&&typeof navigator.vibrate==="function"){',
    'try{var ms=lvl==="LIGHT"?15:(lvl==="HEAVY"?60:30);navigator.vibrate(ms);return{ok:true,source:"web-vibrate"};}catch(_){}',
    '}',
    'return{ok:false,source:"none"};',
    '}',
    '};',
    '})();'
  ].join('\n');
  return '\n<script data-af-native-bridge="1">' + code + '<\/script>';
}

// === حاقن Safe OTA (بدون document.write) + Auto-Heal + Supabase + Auth + Native Bridge ===
function buildRuntimeInject(project) {
  const repo = (document.getElementById('ghRepo').value.trim() || 'zaaz43707-cell/appforge');
  const sbUrl = document.getElementById('sbUrl').value.trim();
  const sbKey = document.getElementById('sbKey').value.trim();
  const appId = project.id || 'app';
  const ver = project.version || 1;
  const manifestUrl = 'https://raw.githubusercontent.com/' + repo + '/main/ota/' + appId + '/version.json';

  let extras = buildNativeBridgeScript();
  if (project.useEcosystem && typeof buildEcosystemBridgeScript === 'function') {
    extras += buildEcosystemBridgeScript(project, window.__afEcoCache || []);
  }
  if (project.useSupabase && sbUrl && sbKey) {
    extras += buildSupabaseBridgeScript(project, sbUrl, sbKey);
  }
  extras += '\n<script>window.addEventListener("error",function(e){try{var m=(e.message||"Runtime Error")+(e.lineno?" (line "+e.lineno+")":"");console.error("APPFORGE_ERR:",m);if(window.parent&&window.parent!==window){window.parent.postMessage({type:"APPFORGE_RUNTIME_ERROR",message:m},"*");}}catch(_){}});window.addEventListener("unhandledrejection",function(e){try{var r=e.reason&&e.reason.message?e.reason.message:String(e.reason||"Promise Rejection");console.error("APPFORGE_ERR:",r);if(window.parent&&window.parent!==window){window.parent.postMessage({type:"APPFORGE_RUNTIME_ERROR",message:r},"*");}}catch(_){}});<\/script>';
  if (project.useAuth) {
    extras += '\n<script>(function(){if(sessionStorage.getItem("af_auth_' + appId + '"))return;document.addEventListener("DOMContentLoaded",function(){const d=document.createElement("div");d.style.cssText="position:fixed;inset:0;background:#070b14;z-index:100001;display:flex;align-items:center;justify-content:center;padding:calc(18px + env(safe-area-inset-top)) calc(18px + env(safe-area-inset-right)) calc(18px + env(safe-area-inset-bottom)) calc(18px + env(safe-area-inset-left));font-family:system-ui;";d.innerHTML=\'<div dir="rtl" style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:18px;max-width:320px;width:100%;color:#f8fafc;"><h3 style="margin:0 0 6px;">🔐 تسجيل الدخول</h3><div style="font-size:11.5px;color:#94a3b8;margin-bottom:10px;">الافتراضي: admin / 1234</div><input id="afU" placeholder="اسم المستخدم" value="admin" style="width:100%;padding:10px;font-size:16px;border-radius:10px;border:1px solid #1e293b;background:#091020;color:#fff;margin-bottom:8px;box-sizing:border-box;"><input id="afP" type="password" placeholder="كلمة المرور" style="width:100%;padding:10px;font-size:16px;border-radius:10px;border:1px solid #1e293b;background:#091020;color:#fff;margin-bottom:10px;box-sizing:border-box;"><button id="afL" style="width:100%;padding:10px;border:0;border-radius:10px;background:#06b6d4;color:#070b14;font-weight:800;cursor:pointer;">دخول</button><div id="afE" style="color:#ef4444;font-size:11px;margin-top:6px;"></div></div>\';document.body.appendChild(d);document.getElementById("afL").onclick=function(){const u=document.getElementById("afU").value.trim(),p=document.getElementById("afP").value;if(u&&p==="1234"){sessionStorage.setItem("af_auth_' + appId + '",u);d.remove();}else document.getElementById("afE").textContent="كلمة المرور غير صحيحة";};});})();<\/script>';
  }

  return '\n<!-- APPFORGE_RUNTIME_START -->' + extras + '\n<script>\n(function(){\nwindow.addEventListener("error",function(e){try{parent.postMessage({type:"AF_ERROR",msg:e.message||"Error",line:e.lineno||0},"*");}catch(_){}});\nwindow.addEventListener("unhandledrejection",function(e){try{parent.postMessage({type:"AF_ERROR",msg:String(e.reason||"Promise Error"),line:0},"*");}catch(_){}});\nconst APP_ID=' + JSON.stringify(appId) + ';const CUR_VER=' + ver + ';const VER_URL=' + JSON.stringify(manifestUrl) + ';const STORE_VER="af_ota_ver_"+APP_ID;const STORE_CODE="af_ota_code_"+APP_ID;const STORE_PREV_VER="af_ota_prev_ver_"+APP_ID;const STORE_PREV_CODE="af_ota_prev_code_"+APP_ID;\nfunction esc(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}\nfunction mountOtaFrame(htmlStr){if(document.getElementById("afOtaHost"))return;document.documentElement.style.height="100%";document.body.style.cssText="margin:0;padding:0;height:100%;overflow:hidden;background:#070b14;";document.body.innerHTML="";const f=document.createElement("iframe");f.id="afOtaHost";f.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;background:#070b14;";f.setAttribute("allow","autoplay; microphone");f.setAttribute("sandbox","allow-scripts allow-forms allow-modals allow-same-origin allow-popups allow-downloads");f.srcdoc=htmlStr;document.body.appendChild(f);}\ntry{const savedV=parseInt(localStorage.getItem(STORE_VER)||"0",10);const savedC=localStorage.getItem(STORE_CODE);if(savedV>CUR_VER&&savedC&&!window.__AF_OTA_BOOTED__){window.__AF_OTA_BOOTED__=true;window.addEventListener("DOMContentLoaded",()=>mountOtaFrame(savedC));return;}}catch(_){}\nfunction mountUI(remote){if(document.getElementById("afOtaFab"))return;const navEl=document.querySelector(".af-bottom-nav,.bottom-nav,nav[class*=bottom],footer[class*=nav]");const navH=(navEl&&navEl.offsetHeight>0)?(navEl.offsetHeight+12):14;const fab=document.createElement("button");fab.id="afOtaFab";fab.style.cssText="position:fixed;bottom:calc("+navH+"px + env(safe-area-inset-bottom));left:calc(12px + env(safe-area-inset-left));z-index:99999;border:0;border-radius:99px;padding:5px 10px;font:700 10.5px system-ui;background:rgba(15,23,42,.92);color:#e2e8f0;border:1px solid #1e293b;box-shadow:0 6px 20px rgba(0,0,0,.45);cursor:pointer;backdrop-filter:blur(6px);";const activeV=Math.max(CUR_VER,parseInt(localStorage.getItem(STORE_VER)||"0",10));const hasUpd=remote&&remote.version>activeV;const canRollback=!!localStorage.getItem(STORE_PREV_CODE);fab.textContent=hasUpd?"🔴 تحديث v"+remote.version:"⚙️ v"+activeV;document.body.appendChild(fab);fab.onclick=function(){const old=document.getElementById("afOtaModal");if(old){old.remove();return;}const m=document.createElement("div");m.id="afOtaModal";m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:100000;display:flex;align-items:center;justify-content:center;padding:calc(16px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left));";m.innerHTML=\'<div dir="rtl" style="background:#0f172a;color:#f8fafc;border:1px solid #1e293b;border-radius:16px;padding:16px;max-width:320px;width:100%;font-family:system-ui;"><h3 style="margin:0 0 6px;font-size:15px;">⚙️ إعدادات التحديثات</h3><div style="font-size:12px;color:#94a3b8;margin-bottom:10px;">الإصدار الحالي: <b>v\'+activeV+\'</b><br>بياناتك محفوظة ولن تُمس عند التحديث.</div>\'+(hasUpd?\'<div style="background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);padding:8px;border-radius:10px;font-size:12px;margin-bottom:10px;">✨ يتوفر إصدار أحدث <b>v\'+remote.version+\'</b><br>\'+esc(remote.notes||\'\')+\'</div><button id="afDoUpd" style="width:100%;padding:10px;border:0;border-radius:10px;background:#10b981;color:#042016;font-weight:800;cursor:pointer;">⬇️ تنزيل التحديث</button>\':\'<div style="font-size:12px;color:#10b981;margin-bottom:10px;">✓ أنت تستخدم أحدث إصدار متاح.</div>\')+(canRollback?\'<button id="afRollback" style="width:100%;margin-top:8px;padding:8px;border:1px solid #f59e0b;border-radius:10px;background:rgba(245,158,11,.15);color:#fcd34d;font-weight:700;cursor:pointer;">↩️ العودة للإصدار السابق</button>\':\'\')+\'<button id="afCloseOta" style="width:100%;margin-top:8px;padding:8px;border:1px solid #1e293b;border-radius:10px;background:#152038;color:#fff;cursor:pointer;">إغلاق</button></div>\';document.body.appendChild(m);document.getElementById("afCloseOta").onclick=()=>m.remove();const rb=document.getElementById("afRollback");if(rb)rb.onclick=function(){const pc=localStorage.getItem(STORE_PREV_CODE);const pv=localStorage.getItem(STORE_PREV_VER)||String(CUR_VER);if(pc){localStorage.setItem(STORE_VER,pv);localStorage.setItem(STORE_CODE,pc);location.reload();}};const b=document.getElementById("afDoUpd");if(b)b.onclick=async function(){b.textContent="جارٍ التنزيل...";try{const r=await fetch(remote.codeUrl+"?t="+Date.now());if(!r.ok)throw new Error("HTTP "+r.status);const html=await r.text();if(!html.includes("<html")||!html.includes("</html>")||html.length<150)throw new Error("ملف غير مكتمل");const curSaved=localStorage.getItem(STORE_CODE);if(curSaved){localStorage.setItem(STORE_PREV_CODE,curSaved);localStorage.setItem(STORE_PREV_VER,String(activeV));}localStorage.setItem(STORE_VER,String(remote.version));localStorage.setItem(STORE_CODE,html);location.reload();}catch(err){b.textContent="فشل التحديث — لم تتغير نسختك";}};};}\nwindow.addEventListener("DOMContentLoaded",function(){fetch(VER_URL+"?t="+Date.now()).then(r=>r.ok?r.json():null).then(j=>mountUI(j)).catch(()=>mountUI(null));});\n})();\n<\/script>\n<!-- APPFORGE_RUNTIME_END -->';
}

function injectRuntime(code, project) {
  const clean = (code || '').replace(/<!-- APPFORGE_RUNTIME_START -->[\s\S]*?<!-- APPFORGE_RUNTIME_END -->/g, '');
  const runtime = buildRuntimeInject(project);
  if (clean.includes('</body>')) return clean.replace('</body>', () => runtime + '\n</body>');
  return clean + runtime;
}

// === الكشف التلقائي عن النوع + SQL مع سياسات أمان RLS ===
function detectDomain(selected, desc, name) {
  if (selected && selected !== 'auto') return selected;
  const t = ((desc || '') + ' ' + (name || '')).toLowerCase();
  if (/أمان|ابتزاز|مبتز|رابط|احتيال|بلاغ|هكر|تصيد|security|phish/.test(t)) return 'security';
  if (/انست|تواصل|منشور|صديق|دردش|ريلز|ستوري|حساب|سوشيال|social|insta|chat/.test(t)) return 'social';
  if (/متجر|بيع|شراء|منتج|سلة|طلب|سعر|تسوق|store|shop/.test(t)) return 'store';
  if (/طبي|عيادة|مريض|موعد|دكتور|علاج|مستشفى|medical|clinic/.test(t)) return 'medical';
  return 'offline';
}

function buildSqlSlug(name) {
  return (String(name || 'app').toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')) || 'app';
}

function buildRlsBlock(tableName, useAuth) {
  if (useAuth) {
    return '\n\nALTER TABLE public.' + tableName + ' ENABLE ROW LEVEL SECURITY;\n'
      + 'DROP POLICY IF EXISTS "' + tableName + '_owner_all" ON public.' + tableName + ';\n'
      + 'CREATE POLICY "' + tableName + '_owner_all" ON public.' + tableName + '\n'
      + '  FOR ALL TO authenticated\n'
      + '  USING (auth.uid() = user_id)\n'
      + '  WITH CHECK (auth.uid() = user_id);';
  }
  return '\n\n-- تنبيه أمان: هذه السياسة للتجربة السريعة فقط؛ قيّدها بـ auth.uid() قبل النشر الرسمي.\n'
    + 'ALTER TABLE public.' + tableName + ' ENABLE ROW LEVEL SECURITY;\n'
    + 'DROP POLICY IF EXISTS "' + tableName + '_demo_read" ON public.' + tableName + ';\n'
    + 'CREATE POLICY "' + tableName + '_demo_read" ON public.' + tableName + ' FOR SELECT USING (true);\n'
    + 'DROP POLICY IF EXISTS "' + tableName + '_demo_insert" ON public.' + tableName + ';\n'
    + 'CREATE POLICY "' + tableName + '_demo_insert" ON public.' + tableName + ' FOR INSERT WITH CHECK (true);\n'
    + 'DROP POLICY IF EXISTS "' + tableName + '_demo_delete" ON public.' + tableName + ';\n'
    + 'CREATE POLICY "' + tableName + '_demo_delete" ON public.' + tableName + ' FOR DELETE USING (true);';
}

function buildSQL(domain, name, opts = {}) {
  const slug = buildSqlSlug(name);
  const useSupabase = !!opts.useSupabase;
  const useAuth = !!opts.useAuth;
  const userCol = useAuth ? '  user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,\n' : '';
  const suffixMap = { security: 'reports', social: 'posts', medical: 'patients', store: 'orders', offline: 'notes' };
  const suffix = suffixMap[domain] || 'notes';
  const ecoPfx = (opts.useEcosystem && typeof normalizeEcoPrefix === 'function') ? normalizeEcoPrefix(opts.ecoPrefix || 'eco_') : '';
  const tbl = ecoPfx ? (ecoPfx + slug + '_' + suffix) : (slug + '_' + suffix);

  if (domain === 'offline' && !useSupabase && !opts.useEcosystem) {
    return '-- هذا المشروع يعمل أوفلاين بالكامل (Local-First).\n-- فعّل خيار "ربط Supabase" بالأعلى لتوليد جدول ' + tbl + ' وسياسات RLS.';
  }

  const schemas = {
    offline: 'CREATE TABLE IF NOT EXISTS public.' + tbl + ' (\n  id BIGSERIAL PRIMARY KEY,\n' + userCol + '  title TEXT NOT NULL,\n  content TEXT,\n  created_at TIMESTAMPTZ DEFAULT NOW()\n);',
    security: 'CREATE TABLE IF NOT EXISTS public.' + tbl + ' (\n  id BIGSERIAL PRIMARY KEY,\n' + userCol + '  threat_type TEXT NOT NULL,\n  suspect_info TEXT,\n  details TEXT NOT NULL,\n  created_at TIMESTAMPTZ DEFAULT NOW()\n);',
    social: 'CREATE TABLE IF NOT EXISTS public.' + tbl + ' (\n  id BIGSERIAL PRIMARY KEY,\n' + userCol + '  author TEXT NOT NULL,\n  content TEXT NOT NULL,\n  likes INTEGER DEFAULT 0,\n  created_at TIMESTAMPTZ DEFAULT NOW()\n);',
    medical: 'CREATE TABLE IF NOT EXISTS public.' + tbl + ' (\n  id BIGSERIAL PRIMARY KEY,\n' + userCol + '  full_name TEXT NOT NULL,\n  phone TEXT,\n  diagnosis TEXT,\n  visit_date DATE DEFAULT CURRENT_DATE,\n  created_at TIMESTAMPTZ DEFAULT NOW()\n);',
    store: 'CREATE TABLE IF NOT EXISTS public.' + tbl + ' (\n  id BIGSERIAL PRIMARY KEY,\n' + userCol + '  customer_name TEXT NOT NULL,\n  item_name TEXT NOT NULL,\n  price NUMERIC(10,2) DEFAULT 0,\n  status TEXT DEFAULT \'جديد\',\n  created_at TIMESTAMPTZ DEFAULT NOW()\n);'
  };
  return (schemas[domain] || schemas.offline) + buildRlsBlock(tbl, useAuth);
}

function extractPrimaryTableName(sql) {
  const m = String(sql || '').match(/CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+(?:public\.)?([a-zA-Z_][a-zA-Z0-9_]*)/i);
  return m ? m[1] : '';
}

function getSbConfig() {
  const url = String(document.getElementById('sbUrl')?.value || '').trim().replace(/\/+$/, '');
  const key = String(document.getElementById('sbKey')?.value || '').trim();
  return { url, key };
}

function getSampleRowForDomain(domain) {
  const samples = {
    security: { threat_type: 'رابط تصيد', suspect_info: 'example-phish.test', details: 'بلاغ تجريبي من AppForge' },
    social: { author: 'علي', content: 'مرحباً! هذا منشور تجريبي من AppForge', likes: 1 },
    medical: { full_name: 'مريض تجريبي', phone: '07700000000', diagnosis: 'فحص عام' },
    store: { customer_name: 'زبون تجريبي', item_name: 'منتج تجربة', price: 25, status: 'جديد' },
    offline: { title: 'ملاحظة تجريبية', content: 'تم الإرسال عبر Supabase REST' }
  };
  return samples[domain] || samples.offline;
}

let discoveredDbTables = [];

function renderDatabaseTab() {
  const { url, key } = getSbConfig();
  const hostEl = document.getElementById('dbConnHost');
  if (hostEl) {
    try {
      hostEl.textContent = url ? ('الرابط: ' + new URL(url).host + (key ? ' · المفتاح مضاف ✓' : ' · المفتاح مفقود')) : 'الرابط: غير مضبوط (أضفه من الإعدادات)';
    } catch (_) {
      hostEl.textContent = 'الرابط: صيغة URL غير صحيحة';
    }
  }
  const sbTog = document.getElementById('dbProjectToggle');
  const authTog = document.getElementById('dbAuthToggle');
  if (sbTog) { sbTog.checked = !!(activeProject && activeProject.useSupabase); sbTog.disabled = !activeProject; }
  if (authTog) { authTog.checked = !!(activeProject && activeProject.useAuth); authTog.disabled = !activeProject; }

  const sql = activeProject ? (activeProject.sql || '') : '';
  const sqlEd = document.getElementById('sqlEditor');
  if (sqlEd && activeProject) sqlEd.value = sql;

  const primaryTbl = extractPrimaryTableName(sql);
  const tag = document.getElementById('dbPrimaryTableTag');
  if (tag) tag.textContent = primaryTbl || '—';

  const tblInp = document.getElementById('dbTableInput');
  if (tblInp && !tblInp.value.trim() && primaryTbl) tblInp.value = primaryTbl;
  renderDbTableChips();
}

function renderDbTableChips() {
  const box = document.getElementById('dbTablesChips');
  if (!box) return;
  if (!discoveredDbTables.length) { box.innerHTML = ''; return; }
  const cur = (document.getElementById('dbTableInput')?.value || '').trim();
  box.innerHTML = discoveredDbTables.slice(0, 16).map(t => {
    const safeT = escapeHtml(t);
    return '<button type="button" class="db-chip' + (t === cur ? ' active' : '') + '" data-tbl="' + safeT + '" onclick="selectDbTable(this.dataset.tbl)">' + safeT + '</button>';
  }).join('');
}

function selectDbTable(name) {
  const inp = document.getElementById('dbTableInput');
  if (inp) inp.value = name;
  renderDbTableChips();
  fetchSupabaseTableRows();
}

function setDbConnBadge(text, ok) {
  const el = document.getElementById('dbConnBadge');
  if (el) {
    el.textContent = text;
    el.style.color = ok === true ? '#10b981' : (ok === false ? '#ef4444' : '#94a3b8');
    el.style.borderColor = ok === true ? 'rgba(16,185,129,.45)' : (ok === false ? 'rgba(239,68,68,.45)' : 'rgba(148,163,184,.3)');
  }
}

function isSupabaseOpaqueApiKey(key) {
  return /^sb_(?:publishable|secret)_/i.test(String(key || '').trim());
}

function buildSupabaseHeaders(key, extra = {}) {
  const cleanKey = String(key || '').trim();
  const headers = Object.assign({ apikey: cleanKey }, extra);
  // New sb_publishable_* / sb_secret_* keys are NOT JWTs: sending them on
  // Authorization: Bearer makes Supabase reject the request with HTTP 401.
  if (cleanKey && !isSupabaseOpaqueApiKey(cleanKey)) {
    headers.Authorization = 'Bearer ' + cleanKey;
  }
  return headers;
}

async function testSupabaseConnection() {
  const { url, key } = getSbConfig();
  if (!url || !key) {
    setDbConnBadge('غير مضبوط', false);
    return toast('أضف Supabase Project URL و Publishable/Anon Key في الإعدادات أولاً');
  }
  if (/^sb_secret_/i.test(key)) {
    setDbConnBadge('مفتاح secret مرفوض في المتصفح', false);
    return toast('⚠️ لا تستخدم مفتاح sb_secret_ داخل المتصفح — استخدم مفتاح sb_publishable_ أو anon.');
  }
  setDbConnBadge('جارٍ الفحص...', null);
  toast('🔌 جارٍ فحص اتصال Supabase...');
  const t0 = performance.now();
  const isOpaqueKey = isSupabaseOpaqueApiKey(key);
  try {
    if (isOpaqueKey) {
      // Official Supabase docs: GET /rest/v1/ OpenAPI root accepts secret keys only
      // and returns HTTP 401 for sb_publishable_* keys. Check /auth/v1/health instead.
      const res = await fetchWithTimeout(url + '/auth/v1/health', {
        headers: buildSupabaseHeaders(key)
      }, 12000);
      const ms = Math.round(performance.now() - t0);
      if (!res.ok) {
        let detail = '';
        try {
          const j = await res.json();
          detail = (j && (j.msg || j.message || j.error_description || j.error)) || '';
        } catch (_) {}
        setDbConnBadge('خطأ HTTP ' + res.status, false);
        logDiag('Supabase health check HTTP ' + res.status + (detail ? ': ' + detail : ''));
        return toast('فشل اتصال Supabase: HTTP ' + res.status + (detail ? ' (' + String(detail).slice(0, 60) + ')' : ' — تحقق من المفتاح أو الرابط'));
      }
      const tables = [];
      const primaryTbl = (typeof activeProject !== 'undefined' && activeProject && activeProject.sql)
        ? extractPrimaryTableName(activeProject.sql)
        : '';
      if (primaryTbl && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(primaryTbl)) {
        try {
          const tr = await fetchWithTimeout(url + '/rest/v1/' + encodeURIComponent(primaryTbl) + '?select=*&limit=0', {
            headers: buildSupabaseHeaders(key)
          }, 8000);
          if (tr.ok) tables.push(primaryTbl);
        } catch (_) {}
      }
      discoveredDbTables = tables;
      renderDbTableChips();
      setDbConnBadge('متصل ✓ (' + ms + 'ms · publishable)', true);
      logDiag('Supabase OK via /auth/v1/health (' + ms + 'ms), key=sb_publishable_, verifiedTables=' + (tables.join(', ') || 'none'));
      return toast('✓ تم الاتصال بـ Supabase بنجاح (' + ms + 'ms) بمفتاح Publishable' + (tables.length ? ' · تم التحقق من جدول ' + tables[0] : ''));
    }

    const res = await fetchWithTimeout(url + '/rest/v1/', {
      headers: buildSupabaseHeaders(key, { Accept: 'application/openapi+json' })
    }, 12000);
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) {
      let detail = '';
      try {
        const j = await res.json();
        detail = (j && (j.msg || j.message || j.error_description || j.error)) || '';
      } catch (_) {}
      setDbConnBadge('خطأ HTTP ' + res.status, false);
      logDiag('Supabase check HTTP ' + res.status + (detail ? ': ' + detail : ''));
      return toast('فشل اتصال Supabase: HTTP ' + res.status + (detail ? ' (' + String(detail).slice(0, 60) + ')' : ' — تحقق من المفتاح أو الرابط'));
    }
    let tables = [];
    try {
      const spec = await res.json();
      if (spec && spec.paths) {
        tables = Object.keys(spec.paths)
          .filter(p => p.startsWith('/') && p.length > 1 && !p.startsWith('/rpc/'))
          .map(p => p.slice(1));
      }
    } catch (_) {}
    discoveredDbTables = tables;
    renderDbTableChips();
    setDbConnBadge('متصل ✓ (' + ms + 'ms · ' + tables.length + ' جدول)', true);
    logDiag('Supabase OK (' + ms + 'ms), tables: ' + (tables.join(', ') || 'none visible'));
    toast('✓ تم الاتصال بـ Supabase بنجاح (' + ms + 'ms) — الجداول الظاهرة: ' + tables.length);
  } catch (e) {
    setDbConnBadge('غير متصل', false);
    logDiag('Supabase check ERROR: ' + e.message);
    toast('تعذّر الاتصال بـ Supabase: ' + e.message);
  }
}

async function toggleProjectSupabase(enabled) {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  activeProject.useSupabase = !!enabled;
  if (enabled && (!activeProject.sql || activeProject.sql.includes('يعمل أوفلاين بالكامل'))) {
    activeProject.sql = buildSQL(activeProject.domain || 'offline', activeProject.name || 'app', { useSupabase: true, useAuth: !!activeProject.useAuth });
  }
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  document.getElementById('previewFrame').srcdoc = getPreviewSrcdoc(activeProject);
  renderDatabaseTab();
  toast(enabled ? '☁️ تم تفعيل Supabase وحقن window.afDB للمشروع' : 'تم تعطيل Supabase لهذا المشروع');
}

async function toggleProjectAuth(enabled) {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  activeProject.useAuth = !!enabled;
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  document.getElementById('previewFrame').srcdoc = getPreviewSrcdoc(activeProject);
  toast(enabled ? '🔐 تم تفعيل Auth وحقن window.afAuth للمشروع' : 'تم تعطيل Auth لهذا المشروع');
}

async function saveSqlChanges() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  activeProject.sql = document.getElementById('sqlEditor').value;
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  renderDatabaseTab();
  toast('تم حفظ كود SQL داخل المشروع ✓');
}

async function regenerateProjectSql() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  activeProject.sql = buildSQL(activeProject.domain || 'offline', activeProject.name || 'app', { useSupabase: true, useAuth: !!activeProject.useAuth });
  document.getElementById('sqlEditor').value = activeProject.sql;
  activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
  await idbPut('projects', activeProject);
  const tbl = extractPrimaryTableName(activeProject.sql);
  if (tbl && document.getElementById('dbTableInput')) document.getElementById('dbTableInput').value = tbl;
  renderDatabaseTab();
  toast('✓ تم توليد مخطط SQL + RLS جديد');
}

async function generateSmartSqlWithAI() {
  if (!activeProject) return toast('افتح مشروعاً أولاً');
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  if (!hasAnyAiKey()) { go('vSettings'); return toast('أضف مفتاح Gemini أو OpenRouter أو Groq في الإعدادات أولاً'); }
  toast('✨ جارٍ تحليل كود المشروع وتوليد SQL + RLS...');
  try {
    const bundle = compileProjectBundle(activeProject).slice(0, 12000);
    const prompt = 'حلّل كود التطبيق التالي واكتب كود PostgreSQL صالح للتشغيل مباشرة في Supabase SQL Editor (بدون شرح وبدون ```sql).\n'
      + 'المتطلبات:\n- استخدم CREATE TABLE IF NOT EXISTS public.<name> ...\n'
      + '- فعّل ENABLE ROW LEVEL SECURITY لكل جدول.\n'
      + (activeProject.useAuth ? '- أضف user_id UUID DEFAULT auth.uid() وسياسات USING (auth.uid() = user_id) للمستخدم المسجل.\n' : '- أضف سياسات قراءة وإدراج وحذف بسيطة للتجربة مع تعليق أمان.\n')
      + '\nاسم المشروع: ' + activeProject.name + '\nالوصف: ' + (activeProject.desc || '') + '\nالكود:\n' + bundle;
    const { text } = await generateWithFallback(gemKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 8192 }
    }, { stream: false });
    const sqlClean = String(text || '').replace(/^```sql\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
    if (!/CREATE\s+TABLE/i.test(sqlClean)) throw new Error('لم يُرجِع الذكاء الاصطناعي أوامر CREATE TABLE صالحة');
    activeProject.sql = sqlClean;
    document.getElementById('sqlEditor').value = sqlClean;
    activeProject.updatedAt = new Date().toLocaleString('ar-IQ');
    await idbPut('projects', activeProject);
    const tbl = extractPrimaryTableName(sqlClean);
    if (tbl && document.getElementById('dbTableInput')) document.getElementById('dbTableInput').value = tbl;
    renderDatabaseTab();
    toast('✓ تم توليد وحفظ كود SQL + RLS الذكي');
  } catch (e) {
    logDiag('Smart SQL ERROR: ' + e.message);
    toast('فشل توليد SQL: ' + e.message);
  }
}

async function fetchSupabaseTableRows() {
  const { url, key } = getSbConfig();
  const table = String(document.getElementById('dbTableInput')?.value || '').trim();
  const statusEl = document.getElementById('dbRowsStatus');
  const box = document.getElementById('dbRowsContainer');
  const cntTag = document.getElementById('dbRowCountTag');
  if (!url || !key) return toast('أضف إعدادات Supabase أولاً');
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) return toast('أدخل اسم جدول صالح (أحرف إنجليزية وأرقام و _)');
  if (statusEl) statusEl.textContent = 'جارٍ جلب السجلات من "' + table + '"...';
  if (box) box.innerHTML = '';
  try {
    const res = await fetchWithTimeout(url + '/rest/v1/' + encodeURIComponent(table) + '?select=*&limit=25', {
      headers: buildSupabaseHeaders(key)
    }, 12000);
    const rawTxt = await res.text();
    let parsed = null;
    try { parsed = rawTxt ? JSON.parse(rawTxt) : []; } catch (_) {}
    if (!res.ok) {
      const msg = (parsed && parsed.message) || ('HTTP ' + res.status);
      if (statusEl) {
        statusEl.textContent = res.status === 404
          ? ('الجدول "' + table + '" غير موجود بعد — انسخ كود SQL أعلاه ونفّذه في Supabase SQL Editor.')
          : (res.status === 401 || res.status === 403 ? 'تم الرفض بسبب سياسات RLS أو المفتاح — تحقق من صلاحيات الجدول.' : ('خطأ: ' + msg));
      }
      if (cntTag) cntTag.textContent = '0 صف';
      return;
    }
    const rows = Array.isArray(parsed) ? parsed : [];
    if (cntTag) cntTag.textContent = rows.length + ' صف';
    if (statusEl) statusEl.textContent = rows.length ? ('عرض أحدث ' + rows.length + ' سجل من "' + table + '".') : ('الجدول "' + table + '" موجود لكنه فارغ حالياً.');
    if (box) {
      box.innerHTML = rows.map(r => {
        const kv = Object.keys(r).slice(0, 8).map(k => '<div class="db-row-kv"><span class="db-row-k">' + escapeHtml(k) + ':</span><span class="db-row-v">' + escapeHtml(typeof r[k] === 'object' ? JSON.stringify(r[k]) : String(r[k] ?? '')) + '</span></div>').join('');
        const delBtn = (r && r.id !== undefined && r.id !== null)
          ? '<button type="button" class="btn btn-danger btn-sm" style="width:auto;min-height:28px;padding:2px 9px;margin-top:6px;" data-tbl="' + escapeHtml(table) + '" data-rid="' + escapeHtml(String(r.id)) + '" onclick="deleteSupabaseRow(this.dataset.tbl,this.dataset.rid)">🗑️ حذف</button>'
          : '';
        return '<div class="db-row-card">' + kv + delBtn + '</div>';
      }).join('');
    }
  } catch (e) {
    if (statusEl) statusEl.textContent = 'تعذّر الجلب: ' + e.message;
  }
}

function promptInsertSupabaseRow() {
  const table = String(document.getElementById('dbTableInput')?.value || '').trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) return toast('اكتب اسم الجدول أولاً');
  const sample = JSON.stringify(getSampleRowForDomain(activeProject?.domain || 'offline'));
  openAppModal({
    title: '➕ إضافة سجل إلى ' + table,
    desc: 'أدخل البيانات بصيغة JSON صالحة (تُرسل مباشرةً إلى Supabase REST API):',
    inputValue: sample,
    inputPlaceholder: '{"title":"اختبار"}',
    confirmText: 'إرسال وحفظ',
    onConfirm: async (val) => {
      const { url, key } = getSbConfig();
      if (!url || !key) return toast('أضف إعدادات Supabase أولاً');
      let obj;
      try { obj = JSON.parse(val); } catch (_) { return toast('صيغة JSON غير صحيحة'); }
      try {
        const res = await fetchWithTimeout(url + '/rest/v1/' + encodeURIComponent(table), {
          method: 'POST',
          headers: buildSupabaseHeaders(key, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
          body: JSON.stringify(obj)
        }, 12000);
        if (!res.ok) {
          const errTxt = await res.text();
          throw new Error('HTTP ' + res.status + ' ' + errTxt.slice(0, 120));
        }
        toast('✓ تم إضافة السجل في Supabase بنجاح');
        fetchSupabaseTableRows();
      } catch (e) {
        logDiag('Supabase insert ERROR: ' + e.message);
        toast('فشل الإضافة: ' + e.message);
      }
    }
  });
}

function deleteSupabaseRow(table, rowId) {
  openAppModal({
    title: '🗑️ حذف سجل من Supabase',
    desc: 'هل أنت متأكد من حذف السجل رقم ' + rowId + ' من جدول "' + table + '"؟',
    confirmText: 'نعم، احذف',
    confirmClass: 'btn-danger',
    onConfirm: async () => {
      const { url, key } = getSbConfig();
      try {
        const res = await fetchWithTimeout(url + '/rest/v1/' + encodeURIComponent(table) + '?id=eq.' + encodeURIComponent(rowId), {
          method: 'DELETE',
          headers: buildSupabaseHeaders(key)
        }, 12000);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        toast('✓ تم حذف السجل من Supabase');
        fetchSupabaseTableRows();
      } catch (e) {
        toast('فشل الحذف: ' + e.message);
      }
    }
  });
}
