// === وضع التطوير الذاتي (Self-Edit Mode — Phase 8B) ===
// يقرأ ملفات AppForge من GitHub، يولّد التعديل بالذكاء الاصطناعي، وينشئ Branch + Pull Request فقط (ممنوع الدفع المباشر لـ main).

const SELF_EDIT_DEFAULT_FILES = [
  'src/ui/styles.css',
  'src/ui/layout.html',
  'src/engine/modals-bridge.js',
  'src/engine/storage.js',
  'src/engine/visual-editor.js',
  'src/engine/multifile.js',
  'src/engine/validator.js',
  'src/engine/debug-heal.js',
  'src/engine/ecosystem.js',
  'src/engine/pipeline.js',
  'src/engine/multi-agent.js',
  'src/engine/pyodide-runner.js',
  'src/engine/self-edit.js',
  'src/engine/init.js',
  'src/api/ai-router.js',
  'src/api/settings-supabase.js',
  'src/api/github-deploy.js',
  'src/templates/offline-templates.js',
  'src/templates/local-templates.js',
  'src/templates/multilang-export.js',
  'scripts/build.mjs',
  'README.md'
];

let selfEditDraft = null;
let selfEditBusy = false;

function assertSafeSelfEditBranch(branchName) {
  const b = String(branchName || '').trim();
  if (!b) throw new Error('اسم الفرع مطلوب');
  if (/^(main|master|HEAD)$/i.test(b)) {
    throw new Error('حماية أمنية: يُمنع الدفع المباشر إلى main أو master — يجب إنشاء Branch جديد وفتح Pull Request.');
  }
  if (!/^self-edit\/[a-z0-9][a-z0-9._-]{2,60}$/i.test(b)) {
    throw new Error('صيغة فرع التطوير الذاتي غير صالحة (يجب أن يبدأ بـ self-edit/)');
  }
  return b;
}

function buildSelfEditBranchName(requestText) {
  const slug = String(requestText || 'feature')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'update';
  const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(2, 12);
  return 'self-edit/' + slug + '-' + stamp;
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function computeSimpleLineStats(oldText, newText) {
  const a = String(oldText || '').split(/\r?\n/);
  const b = String(newText || '').split(/\r?\n/);
  const setA = new Set(a);
  const setB = new Set(b);
  let added = 0, removed = 0;
  b.forEach(l => { if (!setA.has(l)) added++; });
  a.forEach(l => { if (!setB.has(l)) removed++; });
  return { oldLines: a.length, newLines: b.length, added, removed };
}

function setSelfEditStatus(msg, tone = '') {
  const el = document.getElementById('selfEditStatus');
  if (!el) return;
  el.textContent = msg || '';
  el.style.display = msg ? 'block' : 'none';
  el.style.borderColor = tone === 'ok' ? 'rgba(16,185,129,.45)' : (tone === 'err' ? 'rgba(239,68,68,.45)' : 'rgba(6,182,212,.35)');
  el.style.color = tone === 'ok' ? '#6ee7b7' : (tone === 'err' ? '#fca5a5' : '#e2e8f0');
}

function populateSelfEditFileSelect() {
  const sel = document.getElementById('selfEditFile');
  if (!sel || sel.options.length > 0) return;
  SELF_EDIT_DEFAULT_FILES.forEach(path => {
    const opt = document.createElement('option');
    opt.value = path;
    opt.textContent = path;
    sel.appendChild(opt);
  });
}

async function ghGetFileContent(repo, token, path, ref = 'main') {
  const safePath = String(path || '').split('/').map(s => encodeURIComponent(s)).join('/');
  const url = 'https://api.github.com/repos/' + repo + '/contents/' + safePath + '?ref=' + encodeURIComponent(ref);
  const res = await fetchWithTimeout(url, {
    headers: { Authorization: 'token ' + token, Accept: 'application/vnd.github.v3+json' }
  }, 20000);
  if (!res.ok) throw new Error('تعذّر قراءة ' + path + ' (HTTP ' + res.status + ')');
  const data = await res.json();
  return {
    path: data.path || path,
    sha: data.sha || '',
    content: base64ToUtf8(data.content || '')
  };
}

async function ghGetBranchHeadSha(repo, token, branch = 'main') {
  const url = 'https://api.github.com/repos/' + repo + '/git/ref/heads/' + encodeURIComponent(branch);
  const res = await fetchWithTimeout(url, {
    headers: { Authorization: 'token ' + token, Accept: 'application/vnd.github.v3+json' }
  }, 20000);
  if (!res.ok) throw new Error('تعذّر قراءة رأس الفرع ' + branch + ' (HTTP ' + res.status + ')');
  const data = await res.json();
  return data && data.object ? data.object.sha : '';
}

async function ghCreateBranch(repo, token, newBranch, fromSha) {
  assertSafeSelfEditBranch(newBranch);
  const url = 'https://api.github.com/repos/' + repo + '/git/refs';
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: 'token ' + token,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ ref: 'refs/heads/' + newBranch, sha: fromSha })
  }, 20000);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error('تعذّر إنشاء الفرع ' + newBranch + ' (HTTP ' + res.status + '): ' + txt.slice(0, 120));
  }
  return await res.json();
}

async function ghOpenPullRequest(repo, token, { title, body, head, base = 'main' }) {
  assertSafeSelfEditBranch(head);
  const url = 'https://api.github.com/repos/' + repo + '/pulls';
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: 'token ' + token,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ title, body, head, base })
  }, 20000);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error('تعذّر فتح طلب الدمج (HTTP ' + res.status + '): ' + txt.slice(0, 160));
  }
  return await res.json();
}

function validateSelfEditOutput(path, content) {
  const txt = String(content || '');
  if (!txt.trim()) throw new Error('أعاد الذكاء الاصطناعي ملفاً فارغاً');
  if (/\.m?js$/i.test(path)) {
    if (/<\/script\s*>/i.test(txt)) {
      throw new Error('تم رصد وسم <' + '/script> غير مهرب داخل ملف JS — يجب كتابته كـ <\\/script>');
    }
    try {
      new Function(txt);
    } catch (e) {
      throw new Error('خطأ في صيغة JavaScript بعد التعديل: ' + e.message);
    }
  }
  return true;
}

function openSelfEditModal() {
  populateSelfEditFileSelect();
  const ov = document.getElementById('afSelfEditOverlay');
  if (ov) ov.classList.add('show');
  const prBtn = document.getElementById('btnSelfEditCreatePR');
  if (prBtn) prBtn.disabled = !selfEditDraft;
}

function closeSelfEditModal() {
  const ov = document.getElementById('afSelfEditOverlay');
  if (ov) ov.classList.remove('show');
}

async function generateSelfEditProposal() {
  if (selfEditBusy) return toast('يوجد طلب تطوير ذاتي قيد التنفيذ...');
  const repo = document.getElementById('ghRepo')?.value.trim() || '';
  const token = document.getElementById('ghToken')?.value.trim() || '';
  const gemKey = document.getElementById('geminiKey')?.value.trim() || '';
  const targetFile = document.getElementById('selfEditFile')?.value.trim() || '';
  const req = document.getElementById('selfEditPrompt')?.value.trim() || '';

  if (!repo || !token) { go('vSettings'); return toast('اربط GitHub Repo وToken في الإعدادات أولاً'); }
  if (!hasAnyAiKey()) { go('vSettings'); return toast('أضف مفتاح Gemini أو OpenRouter أو Groq أولاً'); }
  if (!targetFile) return toast('اختر الملف المستهدف من القائمة');
  if (!req) return toast('اكتب وصف التطوير أو الميزة المطلوب إضافتها إلى AppForge');

  selfEditBusy = true;
  selfEditDraft = null;
  const genBtn = document.getElementById('btnSelfEditGenerate');
  const prBtn = document.getElementById('btnSelfEditCreatePR');
  const previewEl = document.getElementById('selfEditPreview');
  const linkEl = document.getElementById('selfEditPrLink');
  if (genBtn) genBtn.disabled = true;
  if (prBtn) prBtn.disabled = true;
  if (linkEl) linkEl.innerHTML = '';

  try {
    setSelfEditStatus('⏳ 1/3 جارٍ قراءة الملف ' + targetFile + ' من الفرع main...');
    const remote = await ghGetFileContent(repo, token, targetFile, 'main');
    const crlf = /\r\n/.test(remote.content);

    setSelfEditStatus('🧠 2/3 جارٍ توليد التعديل المقترح عبر الذكاء الاصطناعي...');
    const prompt = 'أنت مهندس برمجيات رئيسي تطور تطبيق AppForge نفسه بأقل تعديل آمن.\n'
      + 'الملف المستهدف: ' + targetFile + '\n'
      + 'طلب التطوير: ' + req + '\n\n'
      + 'قواعد إلزامية:\n'
      + '1. حافظ على كل الدوال والتعليقات والبنية الحالية التي لا تتعلق بالطلب.\n'
      + '2. ممنوع تماماً alert() أو prompt() أو confirm() أو // TODO.\n'
      + '3. إذا كان الملف .js فيُمنع وجود وسم <' + '/script> خام — استخدم <\\/script>.\n'
      + '4. أعد الملف الكامل المعدّل بين الوسوم الحرفية التالية فقط:\n'
      + '<<<SUMMARY>>>\nملخص قصير بالعربي لما تم تعديله\n<<<END:SUMMARY>>>\n'
      + '<<<FILE>>>\nالمحتوى الكامل للملف بعد التعديل\n<<<END:FILE>>>\n\n'
      + 'المحتوى الحالي للملف:\n' + remote.content;

    const res = await callAiWithAutoContinue(gemKey, prompt, {
      temperature: 0.15,
      maxOutputTokens: 65536,
      maxContinuations: 2,
      isComplete: (t) => t.includes('<<<END:FILE>>>')
    });

    const summary = parseTaggedBlock(res.text, 'SUMMARY') || ('تحديث ' + targetFile + ': ' + req.slice(0, 80));
    let updatedContent = parseTaggedBlock(res.text, 'FILE') || stripFence(res.text);
    if (crlf) updatedContent = updatedContent.replace(/\r?\n/g, '\r\n');

    setSelfEditStatus('🧪 3/3 جارٍ فحص سلامة صيغة التعديل...');
    validateSelfEditOutput(targetFile, updatedContent);

    const stats = computeSimpleLineStats(remote.content, updatedContent);
    const branch = buildSelfEditBranchName(req);
    assertSafeSelfEditBranch(branch);

    selfEditDraft = {
      repo,
      targetFile,
      branch,
      request: req,
      summary: summary.trim(),
      oldContent: remote.content,
      newContent: updatedContent,
      stats,
      model: res.model || ''
    };

    if (previewEl) {
      previewEl.style.display = 'block';
      previewEl.textContent = 'الفرع المقترح: ' + branch
        + '\nالملف: ' + targetFile
        + '\nالأسطر: ' + stats.oldLines + ' ← ' + stats.newLines + ' (+' + stats.added + ' / -' + stats.removed + ')'
        + '\nالنموذج: ' + (res.model || 'AI')
        + '\n\nالملخص:\n' + selfEditDraft.summary;
    }
    if (prBtn) prBtn.disabled = false;
    setSelfEditStatus('✓ التعديل جاهز واجتاز الفحص — راجع الملخص ثم اضغط «إنشاء Branch وفتح PR».', 'ok');
    logDiag('[Self-Edit] Proposal ready for ' + targetFile + ' -> ' + branch + ' (+' + stats.added + '/-' + stats.removed + ')');
  } catch (e) {
    setSelfEditStatus('❌ تعذّر توليد التعديل: ' + e.message, 'err');
    logDiag('[Self-Edit] ERROR: ' + e.message);
    toast('فشل التطوير الذاتي: ' + e.message);
  } finally {
    selfEditBusy = false;
    if (genBtn) genBtn.disabled = false;
  }
}

async function createSelfEditPullRequest() {
  if (!selfEditDraft) return toast('ولّد اقتراح التعديل أولاً');
  if (selfEditBusy) return toast('جارٍ تنفيذ العملية...');
  const repo = selfEditDraft.repo || document.getElementById('ghRepo')?.value.trim() || '';
  const token = document.getElementById('ghToken')?.value.trim() || '';
  if (!repo || !token) return toast('تحقق من إعدادات GitHub Token');

  const safeBranch = assertSafeSelfEditBranch(selfEditDraft.branch);
  selfEditBusy = true;
  const prBtn = document.getElementById('btnSelfEditCreatePR');
  const linkEl = document.getElementById('selfEditPrLink');
  if (prBtn) prBtn.disabled = true;

  try {
    setSelfEditStatus('🌿 1/3 جارٍ إنشاء الفرع الآمن ' + safeBranch + ' من main...');
    const baseSha = await ghGetBranchHeadSha(repo, token, 'main');
    if (!baseSha) throw new Error('لم يتم العثور على SHA للفرع main');
    await ghCreateBranch(repo, token, safeBranch, baseSha);

    setSelfEditStatus('📤 2/3 جارٍ رفع الملف المعدّل إلى ' + safeBranch + ' (بدون المساس بـ main)...');
    await ghPutFile(repo, token, selfEditDraft.targetFile, selfEditDraft.newContent, 'Self-Edit: ' + selfEditDraft.request.slice(0, 72), safeBranch);

    setSelfEditStatus('🔀 3/3 جارٍ فتح Pull Request للمراجعة...');
    const prBody = '## طلب تطوير ذاتي من داخل AppForge (Self-Edit Mode)\n\n'
      + '**الطلب:** ' + selfEditDraft.request + '\n\n'
      + '**الملف المعدّل:** `' + selfEditDraft.targetFile + '`\n'
      + '**الملخص:**\n' + selfEditDraft.summary + '\n\n'
      + '> ⚠️ تم الرفع إلى فرع معزول (`' + safeBranch + '`) دون المساس بـ `main`. '
      + 'إذا كان التعديل داخل `src/` شغّل `npm run build` لإعادة تجميع `index.html` قبل الدمج.';

    const pr = await ghOpenPullRequest(repo, token, {
      title: 'تطوير ذاتي: ' + selfEditDraft.request.slice(0, 65),
      body: prBody,
      head: safeBranch,
      base: 'main'
    });

    const prUrl = pr.html_url || '';
    setSelfEditStatus('🎉 تم فتح Pull Request بنجاح! راجعه قبل الدمج في main.', 'ok');
    if (linkEl && prUrl) {
      linkEl.innerHTML = '<a class="btn btn-ok btn-sm" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none;margin-top:8px;" href="' + escapeHtml(prUrl) + '" target="_blank" rel="noopener">🔗 فتح PR #' + escapeHtml(pr.number || '') + ' للمراجعة</a>';
    }
    logDiag('[Self-Edit] Opened PR #' + (pr.number || '') + ': ' + prUrl);
    toast('✓ تم فتح PR #' + (pr.number || '') + ' بنجاح');
    selfEditDraft = null;
  } catch (e) {
    setSelfEditStatus('❌ فشل فتح Pull Request: ' + e.message, 'err');
    logDiag('[Self-Edit] PR ERROR: ' + e.message);
    toast('فشل فتح PR: ' + e.message);
    if (prBtn) prBtn.disabled = false;
  } finally {
    selfEditBusy = false;
  }
}

// === إعدادات الوكيل الذكي بالخلفية (Telegram + Discord Fallback — Phase 8B) ===
function getTelegramSettingsInfo() {
  const repo = (document.getElementById('ghRepo')?.value.trim() || 'zaaz43707-cell/appforge');
  const chatId = (document.getElementById('tgChatId')?.value.trim() || '<YOUR_CHAT_ID>');
  const secretsUrl = 'https://github.com/' + repo + '/settings/secrets/actions';
  return { repo, chatId, secretsUrl };
}

async function copyTelegramSecretsChecklist() {
  const info = getTelegramSettingsInfo();
  const txt = [
    '# GitHub Secrets المطلوبة للوكيل الذكي الآمن (headless-agent.yml)',
    '# افتح: ' + info.secretsUrl,
    '',
    '# 1) قناة تلغرام (حماية صارمة Fail-Closed ضد أي CHAT_ID غير مصرّح به):',
    'TELEGRAM_BOT_TOKEN=<التوكن_من_BotFather>',
    'TELEGRAM_ALLOWED_CHAT_ID=' + info.chatId,
    '',
    '# 2) بديل Discord في حال حظر تلغرام:',
    'DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/<ID>/<TOKEN>',
    '',
    '# 3) مفاتيح الذكاء الاصطناعي:',
    'GEMINI_API_KEY=<مفتاح_Gemini_الخاص_بك>',
    '# (اختياري) بدائل مجانية عند امتلاء الحصة:',
    'OPENROUTER_API_KEY=<sk-or-...>',
    'GROQ_API_KEY=<gsk_...>'
  ].join('\n');
  try {
    await navigator.clipboard.writeText(txt);
    toast('✓ تم نسخ دليل GitHub Secrets الكامل (Telegram + Discord)');
  } catch (_) {
    openAppModal({ title: '🤖 دليل GitHub Secrets للوكيل الذكي', desc: txt, confirmText: 'إغلاق', onConfirm: () => closeAppModal() });
  }
}

async function copyTelegramDispatchCommand() {
  const info = getTelegramSettingsInfo();
  const cmd = 'curl -X POST \\\n'
    + '  -H "Accept: application/vnd.github+json" \\\n'
    + '  -H "Authorization: Bearer <GITHUB_TOKEN>" \\\n'
    + '  https://api.github.com/repos/' + info.repo + '/dispatches \\\n'
    + '  -d \'{"event_type":"headless-build","client_payload":{"idea":"تطبيق مهام عربي احترافي","chat_id":"' + info.chatId + '"}}\'';
  try {
    await navigator.clipboard.writeText(cmd);
    toast('✓ تم نسخ أمر repository_dispatch (headless-build)');
  } catch (_) {
    openAppModal({ title: '📡 أمر repository_dispatch', desc: cmd, confirmText: 'إغلاق', onConfirm: () => closeAppModal() });
  }
}

function dispatchHeadlessAgentFromApp() {
  const repo = document.getElementById('ghRepo')?.value.trim() || '';
  const token = document.getElementById('ghToken')?.value.trim() || '';
  const chatId = document.getElementById('tgChatId')?.value.trim() || '';
  if (!repo || !token) {
    go('vSettings');
    return toast('اربط GitHub Repo وToken في الإعدادات أولاً');
  }
  openAppModal({
    title: '🚀 إطلاق بناء بالوكيل الذكي (PR فقط)',
    desc: 'أدخل فكرة التطبيق ليقوم مسار headless-agent.yml ببنائه (Gold Standard متعدد الملفات) داخل فرع agent/* وفتح Pull Request للمراجعة مع إرسال إشعار إلى Telegram/Discord.',
    inputValue: '',
    inputPlaceholder: 'مثال: تطبيق إدارة مصاريف شخصية مع رسوم بيانية',
    confirmText: '🚀 إطلاق الآن',
    confirmClass: 'btn-ok',
    onConfirm: async (val) => {
      const idea = String(val || '').trim();
      if (!idea) return toast('اكتب فكرة التطبيق أولاً');
      closeAppModal();
      try {
        const res = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/dispatches', {
          method: 'POST',
          headers: {
            Authorization: 'token ' + token,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            event_type: 'headless-build',
            client_payload: Object.assign({ idea }, chatId ? { chat_id: chatId } : {})
          })
        }, 20000);
        if (!res.ok && res.status !== 204) {
          throw new Error('HTTP ' + res.status);
        }
        logDiag('[Headless Agent] Dispatched headless-build for: ' + idea.slice(0, 60));
        toast('✓ تم إطلاق الوكيل بالخلفية! سيفتح PR ويرسل إشعاراً إلى Telegram/Discord.');
      } catch (e) {
        logDiag('[Headless Agent] Dispatch ERROR: ' + e.message);
        toast('تعذّر إطلاق الوكيل: ' + e.message);
      }
    }
  });
}

function openGitHubSecretsPage() {
  const info = getTelegramSettingsInfo();
  window.open(info.secretsUrl, '_blank', 'noopener');
}
