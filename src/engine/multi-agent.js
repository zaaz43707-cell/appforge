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

    const archPrompt = 'أنت «المهندس المعماري (Architect)» ضمن فريق تطوير برمجي متعدد الوكلاء.\n'
      + 'مهمتك: وضع مخطط معماري احترافي ومفصل لملفات مشروع عربي + مخطط SQL كامل.\n'
      + 'المشروع: ' + name + '\n'
      + 'القالب: ' + selectedPreset + ' | النوع: ' + domain + ' | المحرك: ' + selectedEngine + '\n'
      + 'Supabase: ' + (useSupabase ? 'مفعّل' : 'محلي فقط') + (useAuth ? ' مع Auth' : '') + '\n'
      + 'وصف المستخدم: ' + desc + '\n'
      + ecoContext + '\n'
      + 'أعد النتيجة بهذه الصيغة الحرفية فقط:\n'
      + '<<<PLAN>>>\n'
      + '- هيكل الملفات والمسؤوليات (index.html, style.css, app.js)\n'
      + '- جميع الشاشات/التبويبات والبطاقات والنماذج والنوافذ المنبثقة المطلوبة\n'
      + '- جميع الأزرار والعمليات التفاعلية وقواعد البيانات\n'
      + '- نموذج البيانات ومفاتيح localStorage ببادئة app_' + pid + '_\n'
      + '<<<END:PLAN>>>\n'
      + '<<<SQL>>>\n'
      + ((useSupabase || useEcosystem)
        ? ('مخطط PostgreSQL كامل بـ CREATE TABLE IF NOT EXISTS' + (useEcosystem ? (' ببادئة ' + ecoPrefix) : '') + ' مع ENABLE ROW LEVEL SECURITY وسياسات RLS' + (useAuth ? ' مرتبطة بـ auth.uid()' : ''))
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
      maxOutputTokens: 8192,
      maxContinuations: 1,
      onUsedModel: trackModel,
      isComplete: (t) => t.includes('<<<END:SQL>>>') || t.includes('<<<PLAN>>>')
    }, queueFeedback('المهندس المعماري')));

    const planText = parseTaggedBlock(rArch.text, 'PLAN') || stripFence(rArch.text).slice(0, 2600);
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
    appendAgentMessage('architect', planText.slice(0, 700) + (planText.length > 700 ? '\n...' : '') + (plannedTables.length ? ('\n\n🗄️ الجداول: ' + plannedTables.join(', ')) : ''), 'المعمارية جاهزة');

    // ═══════════════════════════════════════════
    // الوكيل 2: المصمم البصري والمطور (UI/UX Designer)
    // ═══════════════════════════════════════════
    setAgentStepState('designer', 'active', 'يبني الواجهة بـ Tailwind...');
    setGenProgress(true, 40, '🎨 الوكيل 2/3 (المصمم البصري): يبني واجهات Tailwind CSS + Lucide مع RTL كامل...');
    appendAgentMessage('designer', 'استلمت المخطط المعماري! سأبني واجهة حديثة متجاوبة (RTL) باستخدام Tailwind CSS وأيقونات Lucide، ثم أربط كل الأزرار والنماذج برمجياً.', 'تصميم وتطوير');

    const primaryTable = extractPrimaryTableName(finalSql) || 'items';
    const modernUiRule = useModernUi
      ? '- ضمّن Tailwind CSS (`<script src="https://cdn.tailwindcss.com"><\/script>`) وأيقونات Lucide (`<script src="https://unpkg.com/lucide@latest"><\/script>`) واستخدم <i data-lucide="..."></i> مع استدعاء lucide.createIcons().\n'
      : '';
    const sbEcoRule = useSupabase
      ? ('- استخدم window.afDB.table("' + primaryTable + '") (list/add/update/remove).' + (useEcosystem ? ' وتوجد دوال window.afEco (getTables/readTable) لقراءة الجداول المشتركة من المنظومة.' : '') + '\n')
      : ('- احفظ البيانات محلياً في localStorage ببادئة app_' + pid + '_. ' + (useEcosystem ? 'واستفد من window.afEco.readTable(tableName) لقراءة جداول التطبيقات المرتبطة.' : '') + '\n');

    const designPrompt = 'أنت «المصمم البصري (UI/UX Designer)» ضمن فريق متعدد الوكلاء.\n'
      + 'مهمتك: تحويل المخطط المعماري التالي إلى تطبيق HTML/CSS/JS متكامل وفاخر وجاهز للإنتاج بدون أي اختصار أو // TODO:\n\n'
      + '=== خطة المهندس المعماري ===\n' + planText + '\n'
      + ecoContext + '\n'
      + '=== مواصفات الواجهة ===\n'
      + '- اسم المشروع: ' + name + '\n'
      + '- الفكرة: ' + desc + '\n'
      + '- اللغة: العربية بالكامل (lang="ar" dir="rtl")\n'
      + '- الثيم: ' + (pStyleVal || 'داكن أنيق (#070b14) ببطاقات (#0f172a) وتدرجات سماوية وبنفسجية متوازنة') + '\n'
      + modernUiRule
      + (typeof GOLD_STANDARD_PROMPT_BLOCK === 'string' ? (GOLD_STANDARD_PROMPT_BLOCK + '\n') : '')
      + sbEcoRule
      + '- متوافق مع Android وiOS (viewport-fit=cover، min-height:100dvh، safe-area-inset-*، حقول font-size:16px).\n'
      + '- جميع الأزرار والتبويبات والنماذج يجب أن تعمل فعلياً مع بيانات أولية تجريبية عند أول فتح.\n'
      + '- ممنوع alert/prompt/confirm — استخدم Modals وتنبيهات Toast داخلية، واستخدم escapeHtml لمنع XSS.\n'
      + 'أعد ملف HTML الكامل فقط (من <!DOCTYPE html> إلى </html>) بدون أي شرح أو ```.';

    let bundleHtml = await callGemini(gemKey, designPrompt, Object.assign({
      signal,
      onUsedModel: trackModel
    }, queueFeedback('المصمم البصري')));
    bundleHtml = ensureModernUiLibs(bundleHtml, useModernUi);
    let files = splitHtmlIntoFiles(bundleHtml);
    setAgentStepState('designer', 'done', 'تم البناء ✓');
    appendAgentMessage('designer', 'تم تصميم وبناء واجهات «' + name + '» (' + Object.keys(files).length + ' ملفات، ' + (bundleHtml.length / 1024).toFixed(1) + ' KB) بتجاوب RTL كامل.', 'تم التسليم للفحص');

    // ═══════════════════════════════════════════
    // الوكيل 3: فاحص الجودة (QA Engineer)
    // ═══════════════════════════════════════════
    setAgentStepState('qa', 'active', 'يفحص الأخطاء والجودة...');
    setGenProgress(true, 76, '🧪 الوكيل 3/3 (فاحص الجودة): يراجع الكود والأزرار والأخطاء...');
    const domContract = extractDomContract(bundleHtml);
    const valIssues = validateGeneratedCode(bundleHtml, '');
    const lazyIssues = findLazinessIssues(bundleHtml);
    const allQaIssues = [...new Set([...valIssues, ...lazyIssues])];
    let qaFixedCount = 0;

    if (allQaIssues.length > 0) {
      appendAgentMessage('qa', 'رصدت ' + allQaIssues.length + ' ملاحظة جودة/اختصار:\n- ' + allQaIssues.slice(0, 5).join('\n- ') + '\n\nجارٍ تنفيذ إصلاح فوري وإعادة الفحص...', 'إصلاح مطلوب');
      const qaFixPrompt = 'أنت «فاحص الجودة (QA Engineer)». راجعت التطبيق التالي ووجدت الأخطاء التالية:\n- '
        + allQaIssues.join('\n- ')
        + '\n\nالمعرّفات الأساسية: ' + (domContract.ids.join(', ') || '—')
        + '\nالدوال المطلوبة: ' + (domContract.handlers.join(', ') || '—')
        + '\n\nالكود الحالي:\n' + bundleHtml
        + '\n\nأصلح كل هذه الملاحظات بدقة بدون حذف أو تبسيط أي ميزة أو تبويب، وأعد ملف HTML الكامل فقط (من <!DOCTYPE html> إلى </html>).';
      const qaFixed = await callGemini(gemKey, qaFixPrompt, Object.assign({
        signal,
        onUsedModel: trackModel
      }, queueFeedback('فاحص الجودة')));
      if (qaFixed && /<html/i.test(qaFixed)) {
        bundleHtml = ensureModernUiLibs(qaFixed, useModernUi);
        files = splitHtmlIntoFiles(bundleHtml);
        qaFixedCount = allQaIssues.length;
      }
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
