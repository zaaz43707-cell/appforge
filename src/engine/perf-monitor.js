// === مراقبة الأداء الحية وإدارة Service Worker للعمل بدون إنترنت (Phase 9) ===
let afSwReg = null;
let afSwWaiting = null;
let afSwStatusText = 'غير مدعوم';
let afFpsRafId = 0;
let afFpsLastTs = 0;
let afFpsFrames = 0;
let afLastFps = 0;
let afPerfIntervalId = 0;

function isHttpSwSupported() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  if (typeof location === 'undefined') return false;
  return location.protocol === 'https:' || location.protocol === 'http:';
}

function sendSwMessage(payload) {
  return new Promise((resolve) => {
    try {
      const target = (afSwReg && (afSwReg.active || afSwReg.waiting || afSwReg.installing))
        || (navigator.serviceWorker && navigator.serviceWorker.controller);
      if (!target || typeof MessageChannel === 'undefined') return resolve(null);
      const ch = new MessageChannel();
      const timer = setTimeout(() => resolve(null), 2000);
      ch.port1.onmessage = (ev) => { clearTimeout(timer); resolve(ev.data || null); };
      target.postMessage(payload, [ch.port2]);
    } catch (_) {
      resolve(null);
    }
  });
}

async function getSwCacheCount() {
  try {
    const swRes = await sendSwMessage({ type: 'AF_SW_GET_STATUS' });
    if (swRes && swRes.ok) {
      return { count: swRes.entries || 0, version: swRes.cacheVersion || 'af-cache-v1' };
    }
  } catch (_) {}
  try {
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      const names = (await caches.keys()).filter((k) => k.startsWith('af-cache-'));
      let count = 0;
      for (const n of names) {
        const c = await caches.open(n);
        count += (await c.keys()).length;
      }
      return { count, version: names[0] || 'af-cache-v1' };
    }
  } catch (_) {}
  return { count: 0, version: '—' };
}

function setSwUpdateBtnVisible(show) {
  const btn = document.getElementById('btnApplySwUpdate');
  if (btn) btn.style.display = show ? 'block' : 'none';
}

async function registerAppForgeServiceWorker() {
  if (!isHttpSwSupported()) {
    afSwStatusText = (typeof location !== 'undefined' && location.protocol === 'file:') ? 'محلي (APK/File)' : 'غير مدعوم';
    refreshPerfMonitorMetrics(true);
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    afSwReg = reg;
    afSwStatusText = reg.active ? 'نشط ✓' : (reg.installing ? 'جارٍ التثبيت...' : 'مسجّل');
    if (reg.waiting) {
      afSwWaiting = reg.waiting;
      afSwStatusText = 'تحديث جاهز';
      setSwUpdateBtnVisible(true);
    }
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      if (!worker) return;
      afSwStatusText = 'جارٍ تنزيل التحديث...';
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          afSwWaiting = worker;
          afSwStatusText = 'تحديث جاهز ✨';
          setSwUpdateBtnVisible(true);
          toast('✨ يتوفر تحديث أوفلاين جاهز — فعّله من مراقب الأداء');
          refreshPerfMonitorMetrics(true);
        } else if (worker.state === 'activated') {
          afSwStatusText = 'نشط ✓';
          refreshPerfMonitorMetrics(true);
        }
      });
      refreshPerfMonitorMetrics(true);
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      afSwStatusText = 'نشط ✓';
      refreshPerfMonitorMetrics(true);
    });
    logDiag('Service Worker registered (./sw.js) — offline shell ready.');
    refreshPerfMonitorMetrics(true);
    return reg;
  } catch (e) {
    afSwStatusText = 'تعذّر التسجيل';
    logDiag('Service Worker registration skipped: ' + (e && e.message ? e.message : String(e)));
    refreshPerfMonitorMetrics(true);
    return null;
  }
}

async function checkSwUpdate() {
  if (!isHttpSwSupported()) {
    return toast('التخزين المؤقت (SW) يعمل عند فتح التطبيق عبر HTTPS أو GitHub Pages');
  }
  try {
    if (!afSwReg) await registerAppForgeServiceWorker();
    if (!afSwReg) return toast('تعذّر الوصول إلى Service Worker');
    await afSwReg.update();
    if (afSwReg.waiting) {
      afSwWaiting = afSwReg.waiting;
      setSwUpdateBtnVisible(true);
      toast('✨ يتوفر تحديث جديد جاهز للتفعيل');
    } else {
      toast('✓ التطبيق على أحدث نسخة أوفلاين');
    }
    await refreshPerfMonitorMetrics();
  } catch (e) {
    toast('تعذّر فحص التحديث: ' + (e && e.message ? e.message : e));
  }
}

async function applySwUpdateNow() {
  try {
    if (afSwWaiting) {
      afSwWaiting.postMessage({ type: 'AF_SW_SKIP_WAITING' });
    } else {
      await sendSwMessage({ type: 'AF_SW_SKIP_WAITING' });
    }
    setSwUpdateBtnVisible(false);
    toast('جارٍ تفعيل الإصدار الجديد...');
    setTimeout(() => { if (typeof location !== 'undefined' && location.reload) location.reload(); }, 450);
  } catch (e) {
    toast('تعذّر تفعيل التحديث: ' + (e && e.message ? e.message : e));
  }
}

async function clearAppCache() {
  try {
    let cleared = 0;
    const swRes = await sendSwMessage({ type: 'AF_SW_CLEAR_CACHE' });
    if (swRes && swRes.ok) {
      cleared = swRes.cleared || 0;
    } else if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      const names = (await caches.keys()).filter((k) => k.startsWith('af-cache-'));
      await Promise.all(names.map((n) => caches.delete(n)));
      cleared = names.length;
    }
    logDiag('App cache cleared (' + cleared + ' cache bucket(s)); IndexedDB untouched.');
    toast('🧹 تم مسح الكاش المؤقت بأمان (مشاريعك محفوظة)');
    await refreshPerfMonitorMetrics();
  } catch (e) {
    toast('تعذّر مسح الكاش: ' + (e && e.message ? e.message : e));
  }
}

function getNetworkTelemetry() {
  const online = (typeof navigator === 'undefined') ? true : !!navigator.onLine;
  const conn = (typeof navigator !== 'undefined') ? (navigator.connection || navigator.mozConnection || navigator.webkitConnection || null) : null;
  if (!online) return { online: false, label: 'أوفلاين ○', detail: 'وضع بدون إنترنت' };
  const parts = [];
  if (conn && conn.effectiveType) parts.push(String(conn.effectiveType).toUpperCase());
  if (conn && typeof conn.rtt === 'number' && conn.rtt > 0) parts.push(conn.rtt + 'ms');
  return {
    online: true,
    label: parts.length ? ('متصل · ' + parts.join(' ')) : 'متصل ●',
    detail: parts.join(' · ') || 'اتصال نشط'
  };
}

function getMemoryTelemetry() {
  try {
    const mem = (typeof performance !== 'undefined') ? performance.memory : null;
    if (mem && typeof mem.usedJSHeapSize === 'number') {
      const used = (mem.usedJSHeapSize / (1024 * 1024)).toFixed(1);
      const limit = mem.jsHeapSizeLimit ? (' / ' + Math.round(mem.jsHeapSizeLimit / (1024 * 1024)) + ' MB') : ' MB';
      return used + limit;
    }
  } catch (_) {}
  return 'غير متاح بالمتصفح';
}

async function getIdbCountsSummary() {
  try {
    if (typeof db === 'undefined' || !db || typeof idbGetAll !== 'function') return 'غير جاهز';
    const names = db.objectStoreNames;
    const p = names.contains('projects') ? (await idbGetAll('projects')).length : 0;
    const s = names.contains('snapshots') ? (await idbGetAll('snapshots')).length : 0;
    const t = names.contains('templates') ? (await idbGetAll('templates')).length : 0;
    const e = names.contains('ecosystem') ? (await idbGetAll('ecosystem')).length : 0;
    return p + ' مشروع · ' + s + ' نسخة · ' + t + ' قالب · ' + e + ' جدول';
  } catch (_) {
    return '—';
  }
}

async function refreshIdbCounterUI() {
  if (typeof document === 'undefined') return;
  const idbEl = document.getElementById('pmIdbVal');
  if (idbEl) idbEl.textContent = await getIdbCountsSummary();
}

function stopPerfMonitorLoop() {
  if (afFpsRafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(afFpsRafId);
  }
  afFpsRafId = 0;
  afFpsFrames = 0;
  afFpsLastTs = 0;
  if (afPerfIntervalId) {
    clearInterval(afPerfIntervalId);
    afPerfIntervalId = 0;
  }
}

function startPerfMonitorLoop() {
  stopPerfMonitorLoop();
  refreshPerfMonitorMetrics();
  if (typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && !document.hidden) {
    afFpsLastTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const tick = (now) => {
      const vSettings = document.getElementById('vSettings');
      if (!vSettings || !vSettings.classList.contains('active') || document.hidden) {
        stopPerfMonitorLoop();
        return;
      }
      afFpsFrames += 1;
      const elapsed = now - afFpsLastTs;
      if (elapsed >= 900) {
        afLastFps = Math.min(144, Math.round((afFpsFrames * 1000) / elapsed));
        afFpsFrames = 0;
        afFpsLastTs = now;
        const fpsEl = document.getElementById('pmFpsVal');
        if (fpsEl) fpsEl.textContent = afLastFps + ' FPS';
      }
      afFpsRafId = requestAnimationFrame(tick);
    };
    afFpsRafId = requestAnimationFrame(tick);
  }
  afPerfIntervalId = setInterval(() => {
    const vSettings = typeof document !== 'undefined' ? document.getElementById('vSettings') : null;
    if (!vSettings || !vSettings.classList.contains('active') || (typeof document !== 'undefined' && document.hidden)) {
      stopPerfMonitorLoop();
      return;
    }
    refreshPerfMonitorMetrics(true);
  }, 4000);
}

async function refreshPerfMonitorMetrics(lightOnly = false) {
  if (typeof document === 'undefined') return;
  const fpsEl = document.getElementById('pmFpsVal');
  if (fpsEl) fpsEl.textContent = afLastFps > 0 ? (afLastFps + ' FPS') : 'جارٍ القياس...';
  const memEl = document.getElementById('pmMemVal');
  if (memEl) memEl.textContent = getMemoryTelemetry();
  const netInfo = getNetworkTelemetry();
  const netEl = document.getElementById('pmNetVal');
  if (netEl) {
    netEl.textContent = netInfo.label;
    netEl.style.color = netInfo.online ? '#10b981' : '#f87171';
  }
  const swEl = document.getElementById('pmSwVal');
  if (swEl) swEl.textContent = afSwStatusText;

  // Live AI Metrics & Strict Strong Mode Badge
  const aiM = (typeof getAiMetricsSummary === 'function') ? getAiMetricsSummary() : null;
  const strictOn = aiM ? !!aiM.strictMode : true;
  const badgeEl = document.getElementById('pmAiModeBadge');
  if (badgeEl) {
    badgeEl.textContent = strictOn ? 'الوضع الصارم ✓' : 'يسمح بالخفيف ⚠️';
    badgeEl.style.color = strictOn ? '#10b981' : '#fbbf24';
    badgeEl.style.borderColor = strictOn ? 'rgba(16,185,129,.45)' : 'rgba(245,158,11,.45)';
  }
  const bTag = document.getElementById('builderAiGuardTag');
  if (bTag) {
    bTag.textContent = strictOn ? 'نماذج قوية فقط ✓' : 'وضع مرن (يسمح بالخفيف)';
    bTag.style.color = strictOn ? '#10b981' : '#fbbf24';
  }
  const aiModelEl = document.getElementById('pmAiModelVal');
  if (aiModelEl) aiModelEl.textContent = (aiM && aiM.lastModel) ? aiM.lastModel : 'لم يُستخدم بعد';
  const aiLatEl = document.getElementById('pmAiLatencyVal');
  if (aiLatEl) {
    aiLatEl.textContent = (aiM && aiM.lastLatencyMs > 0)
      ? (aiM.lastLatencyMs + 'ms (متوسط ' + aiM.avgLatencyMs + 'ms)')
      : '—';
  }
  const aiStatsEl = document.getElementById('pmAiStatsVal');
  if (aiStatsEl && aiM) {
    aiStatsEl.textContent = 'نجاح: ' + aiM.successCount + ' · أخطاء: ' + aiM.errorCount + ' · 429: ' + aiM.rateLimit429Count + (aiM.blockedLiteCount ? (' · حظر خفيف: ' + aiM.blockedLiteCount) : '');
  }

  if (lightOnly) return;

  const cacheInfo = await getSwCacheCount();
  const cacheEl = document.getElementById('pmCacheVal');
  if (cacheEl) cacheEl.textContent = cacheInfo.count + ' ملف (' + cacheInfo.version + ')';

  const idbEl = document.getElementById('pmIdbVal');
  if (idbEl) idbEl.textContent = await getIdbCountsSummary();
}

function openPerfMonitor() {
  go('vSettings');
  setTimeout(() => {
    const grp = document.getElementById('settingsPerfGroup');
    if (grp) grp.open = true;
    const card = document.getElementById('perfMonitorCard');
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    startPerfMonitorLoop();
  }, 60);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPerfMonitorLoop();
    else {
      const vSettings = document.getElementById('vSettings');
      if (vSettings && vSettings.classList.contains('active')) startPerfMonitorLoop();
    }
  });
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('af:idb-updated', () => {
    refreshIdbCounterUI();
  });
}
