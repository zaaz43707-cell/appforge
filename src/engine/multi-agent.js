// === استوديو الفريق متعدد الوكلاء (Multi-Agent Studio — Phase 8A) ===
let multiAgentBusy = false;
let multiAgentLog = [];

const MA_AGENTS = {
  architect: { key: 'architect', title: 'المهندس المعماري (Architect)', ico: '🏗️', cls: 'ma-arch' },
  designer: { key: 'designer', title: 'المصمم البصري (UI/UX Designer)', ico: '🎨', cls: 'ma-ui' },
  qa: { key: 'qa', title: 'فاحص الجودة (QA Engineer)', ico: '🧪', cls: 'ma-qa' }
};

function setAgentStepState(agentKey, state, note = '') {
  const step = document.getElementById('maStep_' + agentKey);
  if (!step) return;
  step.classList.remove('idle', 'active', 'done', 'warn');
  step.classList.add(state || 'idle');
  const stEl = step.querySelector('.ma-step-st');
  if (stEl) stEl.textContent = note || (state === 'active' ? 'يعمل...' : (state === 'done' ? 'اكتمل ✓' : (state === 'warn' ? 'ملاحظات' : 'انتظار')));
}

function appendAgentMessage(agentKey, text, badge = '') {
  const agent = MA_AGENTS[agentKey] || { title: 'الوكيل', ico: '🤖', cls: '' };
  const entry = {
    agent: agentKey,
    title: agent.title,
    ico: agent.ico,
    badge,
    text: String(text || ''),
    time: new Date().toLocaleTimeString('en-GB', { hour12: false })
  };
  multiAgentLog.push(entry);
  const logEl = document.getElementById('maChatLog');
  if (!logEl) return;
  const row = document.createElement('div');
  row.className = 'ma-msg ' + agent.cls;
  row.innerHTML = '<div class="ma-msg-head"><strong>' + agent.ico + ' ' + escapeHtml(agent.title) + '</strong>'
    + '<span>' + (badge ? ('<b class="tag">' + escapeHtml(badge) + '</b> ') : '') + escapeHtml(entry.time) + '</span></div>'
    + '<div class="ma-msg-body">' + escapeHtml(entry.text) + '</div>';
  logEl.appendChild(row);
  logEl.scrollTop = logEl.scrollHeight;
}

function closeMultiAgentPanel() {
  const p = document.getElementById('multiAgentPanel');
  if (p) p.classList.remove('show');
}

function resetMultiAgentUI() {
  multiAgentLog = [];
  const logEl = document.getElementById('maChatLog');
  if (logEl) logEl.innerHTML = '';
  setAgentStepState('architect', 'idle', 'انتظار');
  setAgentStepState('designer', 'idle', 'انتظار');
  setAgentStepState('qa', 'idle', 'انتظار');
}

async function runMultiAgentBuild() {
  if (activeGenController || multiAgentBusy) return toast('يوجد توليد جارٍ حالياً — انتظر أو اضغط إيقاف');
  const desc = document.getElementById('pDesc')?.value.trim() || '';
  if (!desc) return toast('اكتب وصف فكرة مشروعك أولاً في الحقل رقم 5');
  if (!hasAnyAiKey()) {
    go('vSettings');
    return toast('أضف مفتاح Gemini أو OpenRouter أو Groq في الإعدادات لتشغيل فريق الوكلاء');
  }

  const name = document.getElementById('pName')?.value.trim() || 'مشروع جديد';
  const rawDomain = document.getElementById('pDomain')?.value || 'auto';
  const pStyleVal = document.getElementById('pStyle')?.value || '';
  const useSupabase = !!document.getElementById('optSupabase')?.checked;
  const useAuth = !!document.getElementById('optAuth')?.checked;
  const useModernUi = document.getElementById('optTailwind') ? !!document.getElementById('optTailwind').checked : true;
  const useEcosystem = !!document.getElementById('optEcosystem')?.checked;
  const ecoPrefix = getSelectedEcoPrefix();
  const domain = detectDomain(rawDomain, desc, name);
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  const pid = 'p_' + Date.now();
  const defaultSql = buildSQL(domain, name, { useSupabase, useAuth, useEcosystem, ecoPrefix });
  const cancelBtn = document.getElementById('btnCancelGen');

  const panel = document.getElementById('multiAgentPanel');
  if (panel) {
    panel.classList.add('show');
    if (typeof panel.scrollIntoView === 'function') panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  resetMultiAgentUI();
  multiAgentBusy = true;
  activeGenController = new AbortController();
  const signal = activeGenController.signal;
  if (cancelBtn) cancelBtn.style.display = '';
  setLiteModelWarning(false, '');

  const startMs = performance.now();
  const elapsedTimer = setInterval(() => {
    const el = document.getElementById('genMetaElapsed');
    if (el) el.textContent = ((performance.now() - startMs) / 1000).toFixed(1) + 's';
  }, 150);

  let usedModel = '';
  let usedLite = false;
  const ecoContext = useEcosystem ? await buildEcosystemPromptContext(ecoPrefix) : '';
  const trackModel = (m, isLite) => {
    usedModel = m || usedModel;
    if (isLite || isLiteModel(m)) {
      usedLite = true;
      setLiteModelWarning(true, m);
    }
    const mm = document.getElementById('genMetaModel');
    if (mm && m) mm.textContent = 'model: ' + m;
  };

  try {
    // ═══════════════════════════════════════════
    // الوكيل 1: المهندس المعماري (Architect)
    // ═══════════════════════════════════════════
    setAgentStepState('architect', 'active', 'يخطط الهيكل وSQL...');
    setGenProgress(true, 12, '🏗️ الوكيل 1/3 (المهندس المعماري): يصمم هيكل الملفات وملف schema.sql...');
    appendAgentMessage('architect', 'أهلاً! سأقوم بتحليل فكرة «' + name + '» وتصميم هيكل الملفات وخطة الشاشات وملف schema.sql' + (useEcosystem ? ' مترابطة ضمن المنظومة ببادئة ' + ecoPrefix : '') + '...', 'بدء التخطيط');

    const lowCap = typeof isLowCapacityProxyActive === 'function' && isLowCapacityProxyActive();
    const safePlanForAgent = (txt) => (typeof compactLargePrompt === 'function' ? compactLargePrompt(txt, lowCap ? 2000 : 4200) : String(txt || '').slice(0, lowCap ? 2000 : 4200));
    const safeDescForAgent = (txt) => (typeof compactLargePrompt === 'function' ? compactLargePrompt(txt, lowCap ? 2200 : 4500) : String(txt || '').slice(0, lowCap ? 2200 : 4500));

    const AGENT_ARCH_SYS = 'You are a concise software architect for Arabic RTL web apps. Output strictly <<<PLAN>>>...<<<END:PLAN>>> and <<<SQL>>>...<<<END:SQL>>> only.';
    const AGENT_UI_SYS = 'You are a senior Arabic RTL UI engineer. Output strictly <<<FILE:index.html>>>...<<<END:FILE:index.html>>> and <<<FILE:style.css>>>...<<<END:FILE:style.css>>>. Mobile-first 100dvh, dark-mode inputs, padding-bottom:88px for fixed bottom-nav. No TODOs, no markdown.';
    const AGENT_JS_SYS = 'You are a senior JavaScript engineer. Output strictly <<<FILE:app.js>>>...<<<END:FILE:app.js>>> with zero raw HTML or markdown. No stubs/TODOs, no alert/prompt/confirm, protect .classList with ?., use escapeHtml and localStorage/afDB.';
    const AGENT_QA_SYS = 'You are a surgical JS QA engineer. Fix only the reported issues in app.js without removing features. Output strictly <<<FILE:app.js>>>...<<<END:FILE:app.js>>>.';

    const archPrompt = 'المشروع: ' + name + ' | القالب: ' + selectedPreset + ' | النوع: ' + domain + ' | المحرك: ' + selectedEngine + '\n'
      + 'Supabase: ' + (useSupabase ? 'نعم' : 'لا') + (useAuth ? ' مع Auth' : '') + '\n'
      + 'الوصف: ' + safeDescForAgent(desc) + '\n'
      + (ecoContext ? (ecoContext.slice(0, 600) + '\n') : '')
      + 'أعد فقط:\n<<<PLAN>>>\n- الشاشات/التبويبات والنماذج والأزرار الأساسية\n- نموذج البيانات ومفاتيح localStorage ببادئة app_' + pid + '_\n<<<END:PLAN>>>\n'
      + '<<<SQL>>>\n'
      + ((useSupabase || useEcosystem)
        ? ('CREATE TABLE IF NOT EXISTS' + (useEcosystem ? (' ببادئة ' + ecoPrefix) : '') + ' مع RLS')
        : '-- Local-first app')
      + '\n<<<END:SQL>>>';

    const queueFeedback = (agentLabel) => ({
      queueGapMs: 2000,
      onQueueWait: (waitMs) => {
        const sec = (waitMs / 1000).toFixed(1);
        setGenProgress(true, undefined, '⏳ طابور الوكلاء: انتظار ' + sec + 's قبل «' + agentLabel + '» لمنع HTTP 429...');
        appendAgentMessage(agentLabel === 'المصمم البصري' ? 'designer' : (agentLabel === 'فاحص الجودة' ? 'qa' : 'architect'), 'انتظار ' + sec + ' ثانية ضمن الطابور التسلسلي لمنع أخطاء 429 المتزامنة...', 'طابور 2000ms');
      }
    });

    const rArch = await callAiWithAutoContinue(gemKey, archPrompt, Object.assign({
      signal,
      temperature: 0.2,
      maxOutputTokens: 4096,
      maxContinuations: 0,
      systemPrompt: AGENT_ARCH_SYS,
      onUsedModel: trackModel,
      isComplete: (t) => t.includes('<<<END:SQL>>>') || t.includes('<<<END:PLAN>>>')
    }, queueFeedback('المهندس المعماري')));

    const planText = parseTaggedBlock(rArch.text, 'PLAN') || stripFence(rArch.text).slice(0, 2000);
    let finalSql = defaultSql;
    const sqlCandidate = parseTaggedBlock(rArch.text, 'SQL');
    if (sqlCandidate && /CREATE\s+TABLE/i.test(sqlCandidate)) {
      finalSql = sqlCandidate;
    }
    if (useEcosystem) {
      finalSql = ensureEcosystemPrefixInSql(finalSql, ecoPrefix);
    }
    const plannedTables = parseSqlTablesAndColumns(finalSql).map(t => t.name);
    setAgentStepState('architect', 'done', 'تم التصميم ✓');
    appendAgentMessage('architect', planText.slice(0, 600) + (planText.length > 600 ? '\n...' : '') + (plannedTables.length ? ('\n\n🗄️ الجداول: ' + plannedTables.join(', ')) : ''), 'المعمارية جاهزة');

    // ═══════════════════════════════════════════
    // الوكيل 2: المصمم البصري والمطور (مقسّم على دفعتين لمنع 413!)
    // ═══════════════════════════════════════════
    setAgentStepState('designer', 'active', 'يبني الواجهة (1/2)...');
    setGenProgress(true, 38, '🎨 الوكيل 2/3 (المصمم البصري): يبني index.html + style.css...');
    appendAgentMessage('designer', 'استلمت المخطط! سأبني التصميم أولاً (index.html + style.css) ثم أربط المنطق الكامل (app.js) بدفعات خفيفة لتفادي خطأ 413.', 'بناء على دفعتين');

    const primaryTable = extractPrimaryTableName(finalSql) || 'items';
    const modernUiRule = useModernUi
      ? '- ضمّن Tailwind CSS (`<script src="https://cdn.tailwindcss.com"><\/script>`) وLucide (`<script src="https://unpkg.com/lucide@latest"><\/script>`).\n'
      : '';

    const uiPrompt = 'المشروع: ' + name + ' | الفكرة: ' + safeDescForAgent(desc) + '\n'
      + 'الخطة:\n' + safePlanForAgent(planText) + '\n'
      + 'المواصفات: العربية RTL، ثيم: ' + (pStyleVal || 'داكن أنيق #070b14 وبطاقات #0f172a وأكسنت سماوي') + '\n'
      + modernUiRule
      + '- اربط style.css وapp.js (defer). عند وجود bottom-nav أضف padding-bottom:88px. نسّق input/select/textarea للوضع الداكن (font-size:16px).\n'
      + '- لا تكتب JavaScript التفاعلي هنا، فقط HTML الكامل مع معرّفات id واضحة + CSS الكامل.\n'
      + 'أعد فقط:\n<<<FILE:index.html>>>\n<!DOCTYPE html>...\n<<<END:FILE:index.html>>>\n<<<FILE:style.css>>>\n/* التنسيقات */\n<<<END:FILE:style.css>>>';

    const rUi = await callAiWithAutoContinue(gemKey, uiPrompt, Object.assign({
      signal,
      heavy: true,
      temperature: 0.25,
      maxOutputTokens: 16384,
      maxContinuations: 1,
      systemPrompt: AGENT_UI_SYS,
      onUsedModel: trackModel,
      isComplete: (t) => t.includes('<<<END:FILE:style.css>>>') || (/<\/html>/i.test(t) && t.includes('<<<FILE:style.css>>>'))
    }, queueFeedback('المصمم البصري')));

    const parsedDesign = parseStage2DesignOutput(rUi.text);
    if (!parsedDesign.html || !/<body/i.test(parsedDesign.html)) {
      throw new Error('لم يُرجع المصمم البصري بنية index.html صالحة');
    }
    parsedDesign.html = ensureModernUiLibs(ensureLinkedAssets(parsedDesign.html, true, true), useModernUi);
    const domContract = extractDomContract(parsedDesign.html);

    setAgentStepState('designer', 'active', 'يربط app.js (2/2)...');
    setGenProgress(true, 60, '⚙️ الوكيل 2/3 (المصمم البصري): يكتب app.js لربط كل الأزرار...');
    const sbEcoRule = useSupabase
      ? ('استخدم window.afDB.table("' + primaryTable + '") (list/add/update/remove).' + (useEcosystem ? ' وتوجد window.afEco.' : ''))
      : ('احفظ البيانات في localStorage ببادئة app_' + pid + '_.' + (useEcosystem ? ' واستفد من window.afEco.' : ''));
    const jsPrompt = 'اكتب app.js كاملاً لربط مشروع «' + name + '» (' + safeDescForAgent(desc).slice(0, 900) + ').\n'
      + 'المعرّفات (IDs): ' + (domContract.ids.slice(0, 60).join(', ') || '—') + '\n'
      + 'الدوال المطلوبة: ' + (domContract.handlers.slice(0, 45).join(', ') || 'اربط عبر addEventListener') + '\n'
      + sbEcoRule + '\n'
      + (useModernUi ? 'استدعِ lucide.createIcons() بأمان عند التحميل وبعد الرسم.\n' : '')
      + 'قواعد: بدون TODO أو دوال فارغة، بدون alert/prompt/confirm، احمِ classList بـ ?.، استخدم escapeHtml وبيانات أولية مفيدة.\n'
      + 'أعد فقط:\n<<<FILE:app.js>>>\n// الكود\n<<<END:FILE:app.js>>>';

    const rJs = await callAiWithAutoContinue(gemKey, jsPrompt, Object.assign({
      signal,
      heavy: true,
      temperature: 0.2,
      maxOutputTokens: 16384,
      maxContinuations: 1,
      systemPrompt: AGENT_JS_SYS,
      onUsedModel: trackModel,
      isComplete: (t) => t.includes('<<<END:FILE:app.js>>>') || hasBalancedBracesRough(stripFence(parseTaggedBlock(t, 'FILE:app.js') || t))
    }, queueFeedback('المصمم البصري')));

    let appJs = parseTaggedBlock(rJs.text, 'FILE:app.js') || stripFence(rJs.text);
    appJs = appJs.replace(/^<script[^>]*>/i, '').replace(/<\/script>\s*$/i, '').trim();
    let files = {
      'index.html': parsedDesign.html,
      'style.css': parsedDesign.css || '',
      'app.js': appJs,
      'schema.sql': finalSql
    };
    let bundleHtml = compileProjectBundle({ files });
    setAgentStepState('designer', 'done', 'تم البناء ✓');
    appendAgentMessage('designer', 'تم بناء «' + name + '» بدفعتين نظيفتين (' + Object.keys(files).length + ' ملفات، ' + (bundleHtml.length / 1024).toFixed(1) + ' KB).', 'تم التسليم للفحص');

    // ═══════════════════════════════════════════
    // الوكيل 3: فاحص الجودة (إصلاح جراحي لـ app.js فقط لتجنب 413!)
    // ═══════════════════════════════════════════
    setAgentStepState('qa', 'active', 'يفحص الأخطاء والجودة...');
    setGenProgress(true, 78, '🧪 الوكيل 3/3 (فاحص الجودة): يفحص الكود والأزرار...');
    const jsIssues = typeof validateJsModule === 'function' ? validateJsModule(appJs) : [];
    const valIssues = validateGeneratedCode(bundleHtml, '');
    const lazyIssues = findLazinessIssues(appJs);
    const allQaIssues = [...new Set([...jsIssues, ...valIssues, ...lazyIssues])];
    let qaFixedCount = 0;

    if (allQaIssues.length > 0 && appJs.length <= (lowCap ? 5500 : 24000)) {
      appendAgentMessage('qa', 'رصدت ' + allQaIssues.length + ' ملاحظة جودة:\n- ' + allQaIssues.slice(0, 4).join('\n- ') + '\n\nجارٍ إصلاح جراحي لملف app.js فقط...', 'إصلاح خفيف');
      try {
        const qaFixPrompt = 'أصلح هذه الأخطاء في app.js بدون حذف أي ميزة:\n- ' + allQaIssues.slice(0, 6).join('\n- ')
          + '\nIDs: ' + (domContract.ids.slice(0, 50).join(', ') || '—')
          + '\napp.js:\n' + appJs
          + '\nأعد فقط:\n<<<FILE:app.js>>>\n// الكود المصلح\n<<<END:FILE:app.js>>>';
        const rQa = await callAiWithAutoContinue(gemKey, qaFixPrompt, Object.assign({
          signal,
          heavy: true,
          temperature: 0.1,
          maxOutputTokens: 16384,
          maxContinuations: 0,
          systemPrompt: AGENT_QA_SYS,
          onUsedModel: trackModel
        }, queueFeedback('فاحص الجودة')));
        let fixedJs = parseTaggedBlock(rQa.text, 'FILE:app.js') || stripFence(rQa.text);
        fixedJs = fixedJs.replace(/^<script[^>]*>/i, '').replace(/<\/script>\s*$/i, '').trim();
        if (fixedJs && fixedJs.length > 80 && (!validateJsModule || validateJsModule(fixedJs).length <= jsIssues.length)) {
          appJs = fixedJs;
          files['app.js'] = appJs;
          bundleHtml = compileProjectBundle({ files });
          qaFixedCount = allQaIssues.length;
        }
      } catch (qaErr) {
        logDiag('[Multi-Agent QA] Surgical app.js fix skipped cleanly: ' + qaErr.message);
        appendAgentMessage('qa', 'تم الاحتفاظ بالنسخة الحالية بعد تعذّر الإصلاح الآلي: ' + qaErr.message, 'تخطّي آمن');
      }
    } else if (allQaIssues.length > 0) {
      appendAgentMessage('qa', 'رصدت ' + allQaIssues.length + ' ملاحظة — تم تمريرها لتبويب الفحص (Console) حتى لا يتجاوز حجم الطلب سقف المزوّد المجاني.', 'تم التسجيل');
    }

    // تشغيل حلقة الإصلاح الذاتي الصامتة في iframe معزول
    let selfHealReport = null;
    const draftProj = {
      id: pid, name, domain, desc, source: 'gemini', version: 1,
      useSupabase, useAuth, useModernUi, useEcosystem, ecoPrefix,
      engine: selectedEngine, preset: selectedPreset,
      files, code: bundleHtml, sql: finalSql, plan: planText
    };
    if (typeof runSilentSelfHealLoop === 'function') {
      selfHealReport = await runSilentSelfHealLoop(gemKey, draftProj, {
        signal,
        maxAttempts: 2,
        onProgress: (att, maxA, errs) => {
          setGenProgress(true, 88 + att * 4, '🧪 فاحص الجودة: إصلاح وقت التشغيل (' + att + '/' + maxA + ' — ' + errs.length + ' خطأ)...');
        },
        onModel: (m) => trackModel(m, false)
      });
      files = draftProj.files;
      bundleHtml = draftProj.code;
    }

    const remainStatic = validateGeneratedCode(bundleHtml, '');
    const remainRuntime = (selfHealReport && selfHealReport.remainingErrors) ? selfHealReport.remainingErrors.length : 0;
    const qaOk = remainStatic.length === 0 && remainRuntime === 0;
    setAgentStepState('qa', qaOk ? 'done' : 'warn', qaOk ? 'معتمد للإنتاج ✓' : 'تم مع ملاحظات');
    appendAgentMessage('qa',
      qaOk
        ? ('✓ تم اعتماد النسخة النهائية! عدد المعرّفات: ' + domContract.ids.length + ' | الدوال: ' + domContract.handlers.length + (qaFixedCount ? (' | تم إصلاح ' + qaFixedCount + ' ملاحظة') : '') + (selfHealReport && selfHealReport.fixed ? (' | أُصلح ' + selfHealReport.initialErrors.length + ' خطأ وقت التشغيل') : '') + '.')
        : ('⚠️ اكتمل البناء مع ' + (remainStatic.length + remainRuntime) + ' ملاحظة يمكنك متابعتها في تبويب Console.'),
      qaOk ? 'اجتاز QA' : 'مراجعة'
    );

    const project = {
      id: pid, name, domain, desc, source: 'gemini', version: 1,
      useSupabase, useAuth, useModernUi, useEcosystem, ecoPrefix,
      engine: selectedEngine, preset: selectedPreset,
      code: '', files, sql: finalSql, plan: planText,
      usedModel, usedLiteModel: usedLite,
      selfHeal: selfHealReport || null,
      agentLog: multiAgentLog.slice(),
      assets: [],
      updatedAt: new Date().toLocaleString('ar-IQ')
    };
    if (typeof ensureGoldStandardProjectFiles === 'function') {
      ensureGoldStandardProjectFiles(project);
    }
    project.code = compileProjectBundle(project);
    await idbPut('projects', project);
    const verified = await idbGet('projects', project.id);
    if (!verified || verified.id !== project.id) {
      throw new Error('لم يتم التحقق من حفظ المشروع داخل IndexedDB');
    }
    await saveProjectSnapshot(project, 'نسخة فريق الوكلاء (Multi-Agent) v1');
    if (useEcosystem) await registerProjectInEcosystem(project);
    if (typeof renderProjects === 'function') await renderProjects();
    if (typeof refreshIdbCounterUI === 'function') await refreshIdbCounterUI();
    logDiag('IDB confirmed: saved & verified Multi-Agent project "' + project.name + '" (' + project.id + ').');

    setGenProgress(true, 100, '🎉 اكتمل بناء فريق الوكلاء! جارٍ فتح الاستوديو...');
    logDiag('[Multi-Agent] Built "' + name + '" (agents=3, model=' + usedModel + ', qaOk=' + qaOk + ')');
    toast(qaOk ? '🎉 أنجز فريق الوكلاء التطبيق بنجاح واجتاز فحص الجودة!' : '✓ أنجز فريق الوكلاء التطبيق (راجع ملاحظات Console)');
    setTimeout(() => { setGenProgress(false, 0, ''); openInStudio(project); }, 350);
  } catch (e) {
    if (e && e.name === 'AbortError') {
      appendAgentMessage('qa', 'تم إيقاف جلسة فريق الوكلاء بناءً على طلبك.', 'ملغى');
      setGenProgress(false, 0, '');
      toast('تم إيقاف البناء');
    } else {
      appendAgentMessage('qa', 'حدث خطأ أثناء عمل الفريق: ' + e.message, 'خطأ');
      setGenProgress(false, 0, '');
      logDiag('[Multi-Agent] ERROR: ' + e.message);
      toast('تعذّر إكمال فريق الوكلاء: ' + e.message);
    }
  } finally {
    clearInterval(elapsedTimer);
    activeGenController = null;
    multiAgentBusy = false;
    if (cancelBtn) cancelBtn.style.display = 'none';
  }
}
