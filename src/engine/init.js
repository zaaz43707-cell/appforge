function filterProjects() {
  const q = (document.getElementById('projSearch')?.value || '').trim().toLowerCase();
  document.querySelectorAll('#projectsList .proj-item').forEach(item => {
    const title = (item.querySelector('.proj-title')?.textContent || '').toLowerCase();
    item.style.display = (!q || title.includes(q)) ? '' : 'none';
  });
}
async function copySql() {
  const txt = document.getElementById('sqlEditor').value;
  try { await navigator.clipboard.writeText(txt); toast('تم نسخ SQL ✓'); }
  catch { document.getElementById('sqlEditor').select(); document.execCommand('copy'); toast('تم النسخ ✓'); }
}

async function renderProjects() {
  const list = await idbGetAll('projects');
  list.sort((a, b) => (b.id > a.id ? 1 : -1));
  const box = document.getElementById('projectsList');
  if (!list.length) {
    box.innerHTML = '<div class="card"><div class="hint">لا توجد مشاريع بعد. اضغط على <strong>⚡ المهندس</strong> بالأسفل لإنشاء أول مشروع أو اختر قالباً جاهزاً.</div></div>';
    return;
  }
  box.innerHTML = list.map(p => {
    const safeId = escapeHtml(p.id);
    const fileCount = (p.files && typeof p.files === 'object') ? Object.keys(p.files).length : 3;
    const srcLabel = p.source === 'golden' ? '🏆 قالب هندسي' : (p.source === 'component-engine' ? '🧱 شاشة بشاشة' : (p.source === 'gemini' ? '🤖 AI' : (p.source === 'template' ? '⚡ قالب' : '📦 محلي')));
    return '<div class="proj-item"><div class="proj-head"><div class="proj-title">' + escapeHtml(p.name) + '</div><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;"><span class="tag">v' + (p.version || 1) + '</span><span class="tag">📁 ' + fileCount + '</span>' + (p.useSupabase ? '<span class="tag">☁️</span>' : '') + (p.useAuth ? '<span class="tag">🔐</span>' : '') + '<span class="tag">' + srcLabel + '</span></div></div><div class="hint" style="margin:4px 0 8px;">' + escapeHtml(p.desc || 'بدون وصف') + ' · ' + escapeHtml(p.updatedAt || '') + '</div><button class="btn btn-primary btn-sm" style="width:100%;margin-bottom:6px;" data-id="' + safeId + '" onclick="openById(this.dataset.id)">🚀 فتح في الاستوديو</button><div style="display:flex;gap:6px;"><button class="btn btn-ghost btn-sm" style="flex:1;width:auto;" data-id="' + safeId + '" onclick="dupProj(this.dataset.id)" title="نسخ المشروع">📋 نسخ</button><button class="btn btn-ghost btn-sm" style="flex:1;width:auto;" data-id="' + safeId + '" onclick="exportSingleProject(this.dataset.id)" title="تصدير JSON">📤 JSON</button><button class="btn btn-danger btn-sm" style="flex:1;width:auto;" data-id="' + safeId + '" onclick="delProj(this.dataset.id)">🗑️ حذف</button></div></div>';
  }).join('');
}
async function openById(id) { const p = await idbGet('projects', id); if (p) openInStudio(p); }
async function delProj(id) {
  await idbDelete('projects', id);
  try {
    const oldSnaps = await listProjectSnapshots(id);
    for (const s of oldSnaps) await idbDelete('snapshots', s.id);
  } catch (_) {}
  if (activeProject && activeProject.id === id) {
    activeProject = null;
    codeHistory = [];
    document.getElementById('studioTitle').textContent = 'لا يوجد مشروع مفتوح';
    document.getElementById('studioVer').textContent = 'v1';
    document.getElementById('studioSource').textContent = '—';
    document.getElementById('studioEngine').textContent = '—';
    document.getElementById('codeEditor').value = '';
    document.getElementById('sqlEditor').value = '';
    document.getElementById('previewFrame').srcdoc = '';
    resetConsole();
    toggleVisualEditMode(false, true);
    setDbgStatus('', false);
    setStudioStreamStatus('', false);
    setLiteModelWarning(false, '');
    updateSnapBadge(0);
    updateCodeBreadcrumb();
    updateCodeStats();
    const dbTblInp = document.getElementById('dbTableInput');
    const dbRowsBox = document.getElementById('dbRowsContainer');
    const dbRowsSt = document.getElementById('dbRowsStatus');
    const dbRowCnt = document.getElementById('dbRowCountTag');
    const dbPrimTag = document.getElementById('dbPrimaryTableTag');
    if (dbTblInp) dbTblInp.value = '';
    if (dbRowsBox) dbRowsBox.innerHTML = '';
    if (dbRowsSt) dbRowsSt.textContent = 'أدخل اسم الجدول واضغط «جلب» لعرض السجلات الحقيقية من Supabase.';
    if (dbRowCnt) dbRowCnt.textContent = '0 صف';
    if (dbPrimTag) dbPrimTag.textContent = '—';
    renderFilesExplorer();
    renderDatabaseTab();
    renderAssets();
  }
  renderProjects();
  toast('تم حذف المشروع');
}
function updateNetStatus() {
  const el = document.getElementById('netStatus');
  if (!el) return;
  const on = navigator.onLine;
  el.textContent = on ? '● متصل' : '● غير متصل';
  el.style.color = on ? '#10b981' : '#ef4444';
  el.style.background = on ? 'rgba(16,185,129,.15)' : 'rgba(239,68,68,.15)';
  el.style.borderColor = on ? 'rgba(16,185,129,.3)' : 'rgba(239,68,68,.3)';
  if (typeof refreshPerfMonitorMetrics === 'function') refreshPerfMonitorMetrics(true);
}
window.addEventListener('online', updateNetStatus);
window.addEventListener('offline', updateNetStatus);
setTimeout(updateNetStatus, 200);
async function dupProj(id) {
  const p = await idbGet('projects', id);
  if (!p) return toast('المشروع غير موجود');
  const copy = Object.assign({}, p, {
    id: 'p_' + Date.now(),
    name: (p.name || 'مشروع') + ' (نسخة)',
    files: p.files ? Object.assign({}, p.files) : splitHtmlIntoFiles(p.code || ''),
    assets: (p.assets || []).map(a => ({ ...a })),
    updatedAt: new Date().toLocaleString('ar-IQ')
  });
  await idbPut('projects', copy);
  renderProjects();
  toast('✓ تم نسخ المشروع بنجاح');
}
let prevLandscape = false;
let prevPortraitWidth = '360px';
function setPrevHeight(h) {
  const f = document.getElementById('previewFrame');
  if (f) { f.style.height = h; toast('تم ضبط الارتفاع: ' + h); }
}
function togglePrevRotate() {
  const f = document.getElementById('previewFrame');
  if (!f) return;
  if (!prevLandscape && f.style.width && f.style.width !== '100%') {
    prevPortraitWidth = f.style.width;
  }
  prevLandscape = !prevLandscape;
  f.style.width = prevLandscape ? '100%' : prevPortraitWidth;
  f.style.height = prevLandscape ? '300px' : '520px';
  toast(prevLandscape ? 'الوضع الأفقي' : 'الوضع العمودي');
}

// === إعادة استخدام AudioContext واحد لتجنب حدود المتصفح على Android/iOS ===
let studioAudioCtx = null;
function getStudioAudioContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!studioAudioCtx || studioAudioCtx.state === 'closed') {
    studioAudioCtx = new AC();
  }
  return studioAudioCtx;
}
function pickArabicVoice() {
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.find(v => /^ar[-_]SA/i.test(v.lang))
      || voices.find(v => /^ar/i.test(v.lang))
      || null;
  } catch (_) {
    return null;
  }
}
function playStudioTestTone(ctx) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.21);
}
function testStudioAudio() {
  let toneOk = false;
  try {
    const ctx = getStudioAudioContext();
    if (!ctx) throw new Error('AudioContext غير مدعوم');
    if (ctx.state === 'suspended') {
      ctx.resume()
        .then(() => {
          try { playStudioTestTone(ctx); } catch (e) { logDiag('Audio test tone error: ' + (e.message || e)); }
        })
        .catch((e) => logDiag('AudioContext resume error: ' + (e.message || e)));
    } else {
      playStudioTestTone(ctx);
    }
    toneOk = true;
  } catch (e) {
    logDiag('Audio test tone error: ' + (e.message || e));
  }

  if ('speechSynthesis' in window) {
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const speakDelay = toneOk ? 240 : 80;
      setTimeout(() => {
        try {
          if (synth.paused) synth.resume();
          const u = new SpeechSynthesisUtterance('تم تشغيل الصوت بنجاح في AppForge');
          u.lang = 'ar-SA';
          const arVoice = pickArabicVoice();
          if (arVoice) u.voice = arVoice;
          u.onerror = (ev) => logDiag('Speech error: ' + (ev.error || 'unknown'));
          synth.speak(u);
        } catch (err) {
          logDiag('Speech speak error: ' + (err.message || err));
        }
      }, speakDelay);
      toast(toneOk ? '🔊 جارٍ اختبار النغمة ثم النطق...' : '⚠️ تعذّرت النغمة — جارٍ تجربة النطق...');
    } catch (e) {
      logDiag('Speech init error: ' + (e.message || e));
      toast(toneOk ? '🔊 تم تشغيل النغمة فقط (فشل النطق)' : '❌ تعذّر تشغيل الصوت والنطق');
    }
  } else {
    toast(toneOk ? '🔊 تم اختبار النغمة (النطق غير مدعوم في هذا المتصفح)' : '❌ الصوت والنطق غير مدعومين');
  }
}

// === إخفاء الشريط السفلي تلقائياً عند فتح كيبورد الهاتف لمنع التداخل ===
(function setupKeyboardGuard() {
  const isEditable = (el) => el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
  let baseHeight = window.innerHeight;
  function updateKbState() {
    const active = document.activeElement;
    const vv = window.visualViewport;
    const curH = vv ? vv.height : window.innerHeight;
    if (!isEditable(active)) {
      baseHeight = Math.max(baseHeight, curH);
      document.body.classList.remove('kb-open');
      return;
    }
    const shrunk = (baseHeight - curH) > 130;
    document.body.classList.toggle('kb-open', shrunk);
  }
  window.addEventListener('orientationchange', () => {
    setTimeout(() => { baseHeight = window.innerHeight; updateKbState(); }, 250);
  });
  document.addEventListener('focusin', () => setTimeout(updateKbState, 120));
  document.addEventListener('focusout', () => setTimeout(updateKbState, 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateKbState);
  }
})();

(async function init() {
  try {
    await openDB();
    await loadSettings();
    loadDraft();
    await renderProjects();
    if (typeof renderLocalTemplates === 'function') await renderLocalTemplates();
    if (typeof renderEcosystemRegistry === 'function') await renderEcosystemRegistry();
    if (typeof registerAppForgeServiceWorker === 'function') registerAppForgeServiceWorker();
    if (typeof refreshPerfMonitorMetrics === 'function') refreshPerfMonitorMetrics();
    document.getElementById('dbStatus').textContent = 'IndexedDB ●';
    logDiag('AppForge V30.3 PRO initialized (All Guardrails + Phase 9 SW/Monitor Active).');
  } catch (e) {
    document.getElementById('dbStatus').textContent = 'DB Error';
  } finally {
    setTimeout(() => document.getElementById('afSplash').classList.add('hide'), 300);
  }
})();