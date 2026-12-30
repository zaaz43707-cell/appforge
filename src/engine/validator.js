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
  '9. أعد الكود الكامل المطلوب فقط بالصيغة المحددة بدون مقدمات أو اعتذارات أو شروحات خارجية.',
  '10. تتوفر داخل التطبيق المولّد واجهة window.afNative الجاهزة لصلاحيات الهاتف مع بديل تلقائي للمتصفح: takePhoto()، notify(title, body)، share({title, text, url})، saveFile(filename, content, mimeType)، haptic(style)، isNative(). استخدمها بأمان عند طلب ميزات الكاميرا أو الإشعارات أو المشاركة أو حفظ الملفات أو الاهتزاز.',
  '11. الأساس الهندسي الذهبي (Gold Standard Boilerplate): ابنِ كل تطبيق بنفس متانة AppForge: (أ) خط عربي نظيف Cairo مع fallback system-ui، (ب) تصميم Mobile-First متكامل مع شريط تنقل سفلي للهاتف أو جانبي للحاسوب، (ج) زر تبديل الوضع الليلي/النهاري محفوظ في localStorage، (د) التحقق الصارم من المدخلات مع رسائل خطأ واضحة داخل الواجهة وشريط تنبيه أخطاء نظيف، (هـ) حفظ محلي فوري (localStorage/IndexedDB) مع دعم جاهز للربط مع Supabase، (و) دعم التثبيت كـ PWA عبر manifest.json، (ز) فصل نظيف متعدد الملفات: index.html و style.css و app.js و schema.sql.',
  '12. قواعد ثبات وجودة صارمة: (أ) ممنوع الهياكل الفارغة (No Stubs)، (ب) عند التعديل يُمنع حذف أي ميزة أو تنسيق سابق مثل الوضع الداكن إلا بطلب صريح، (ج) عند وجود شريط تنقل سفلي ثابت (bottom-nav) افرض padding-bottom: 88px للمحتوى الرئيسي، (د) اجعل حقول الإدخال (input, select, textarea) متناسقة تماماً مع الوضع الداكن، (هـ) احمِ كل استدعاء .classList باستخدام ?.classList أو تحقق null، (و) ممنوع تسريب أي نص تفكير أو Markdown (** أو ` أو ```) خارج أو داخل الكود.'
].join('\n');

const GOLD_STANDARD_PROMPT_BLOCK = [
  '=== الأساس الهندسي الذهبي (Gold Standard — 90%+ AppForge Grade) ===',
  '- خط عربي نظيف: حمّل Google Font (Cairo) مع fallback: font-family:"Cairo",system-ui,sans-serif.',
  '- تنقل احترافي: شريط تنقل سفلي ثابت للموبايل (مع padding-bottom:env(safe-area-inset-bottom)) أو شريط جانبي أنيق للشاشات الكبيرة.',
  '- تبديل المظهر: زر حقيقي للتبديل بين الوضع الليلي (Dark #070b14) والنهاري (Light #f8fafc) وحفظ الاختيار في localStorage.',
  '- حماية وأخطاء: التحقق من صحة جميع المدخلات قبل الحفظ + دالة escapeHtml + شريط/تنبيه أخطاء أنيق عند أي خطأ تشغيلي.',
  '- قدرات كاملة: حفظ محلي فوري + جاهزية Supabase (window.afDB) + جاهزية APK (window.afNative) + ربط manifest.json.'
].join('\n');

// === تضمين Tailwind CSS و Lucide Icons وخط Cairo و PWA manifest تلقائياً (Gold Standard) ===
function ensureModernUiLibs(html, enabled = true) {
  let out = String(html || '');
  const toAdd = [];
  if (enabled) {
    if (!/cdn\.tailwindcss\.com/i.test(out)) {
      toAdd.push('<script src="https://cdn.tailwindcss.com"><\/script>');
    }
    if (!/unpkg\.com\/lucide|lucide@latest|lucide\.min\.js/i.test(out)) {
      toAdd.push('<script src="https://unpkg.com/lucide@latest"><\/script>');
    }
    if (!/fonts\.googleapis\.com\/css2\?family=Cairo/i.test(out)) {
      toAdd.push('<link rel="preconnect" href="https://fonts.googleapis.com">');
      toAdd.push('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap">');
    }
  }
  if (!/rel=["\']manifest["\']/i.test(out)) {
    toAdd.push('<link rel="manifest" href="manifest.json">');
  }
  if (!/name=["\']theme-color["\']/i.test(out)) {
    toAdd.push('<meta name="theme-color" content="#070b14">');
  }
  if (!toAdd.length) return out;
  const block = toAdd.join('\n');
  if (/<\/head>/i.test(out)) return out.replace(/<\/head>/i, () => block + '\n</head>');
  if (/<head[^>]*>/i.test(out)) return out.replace(/<head[^>]*>/i, m => m + '\n' + block);
  return block + '\n' + out;
}

function buildGoldStandardGuardScript() {
  const code = '(function(){if(window.__AF_GOLD_GUARD__)return;window.__AF_GOLD_GUARD__=true;'
    + 'function showErr(m){try{var el=document.querySelector("[data-af-gold-bar]");if(!el){el=document.createElement("div");el.setAttribute("data-af-gold-bar","1");el.setAttribute("dir","rtl");el.style.cssText="position:fixed;top:calc(10px + env(safe-area-inset-top));left:12px;right:12px;z-index:100003;background:#450a0a;color:#fecaca;border:1px solid #ef4444;border-radius:12px;padding:9px 12px;font:600 12px Cairo,system-ui;display:flex;align-items:center;justify-content:space-between;gap:8px;box-shadow:0 8px 24px rgba(0,0,0,.45);";var sp=document.createElement("span");sp.className="af-gold-err-txt";sp.style.overflowWrap="anywhere";var bt=document.createElement("button");bt.type="button";bt.textContent="إغلاق";bt.style.cssText="background:#7f1d1d;color:#fff;border:0;border-radius:8px;padding:3px 9px;cursor:pointer;font-weight:700;";bt.onclick=function(){if(el.parentNode)el.parentNode.removeChild(el);};el.appendChild(sp);el.appendChild(bt);document.body&&document.body.appendChild(el);}var t=el.querySelector(".af-gold-err-txt");if(t)t.textContent="⚠️ "+String(m||"حدث خطأ غير متوقع").slice(0,180);}catch(_){}}'
    + 'window.addEventListener("error",function(e){if(e&&e.target&&e.target!==window)return;showErr(e&&e.message||"Runtime Error");});'
    + 'window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;showErr(r&&r.message?r.message:String(r||"Promise Rejection"));});'
    + 'window.afShowError=showErr;'
    + '})();';
  return '\n<script data-af-gold-guard="1">' + code + '<\/script>';
}

function ensureGoldStandardProjectFiles(project) {
  if (!project || !project.files || typeof project.files !== 'object') return project;
  const files = project.files;
  const appName = String(project.name || 'AppForge App').trim();
  if (files['index.html']) {
    let idx = ensureModernUiLibs(files['index.html'], project.useModernUi !== false);
    if (!/data-af-gold-guard="1"/i.test(idx)) {
      const guard = buildGoldStandardGuardScript();
      if (/<\/head>/i.test(idx)) idx = idx.replace(/<\/head>/i, () => guard + '\n</head>');
    }
    files['index.html'] = idx;
  }
  if (!files['manifest.json']) {
    files['manifest.json'] = (typeof buildProjectManifest === 'function')
      ? buildProjectManifest(project)
      : JSON.stringify({
        name: appName,
        short_name: appName.slice(0, 20),
        start_url: './index.html',
        display: 'standalone',
        dir: 'rtl',
        lang: 'ar',
        background_color: '#070b14',
        theme_color: '#070b14'
      }, null, 2);
  }
  if (!files['schema.sql'] && project.sql && String(project.sql).trim()) {
    files['schema.sql'] = String(project.sql);
  }
  return project;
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

// === فحص استدعاءات classList غير المحمية (بدون optional chaining أو تحقق null) ===
function findUnsafeClassListCalls(jsCode) {
  const issues = [];
  const cleaned = stripStringsAndComments(String(jsCode || ''));
  const re = /document\.(?:getElementById|querySelector)\s*\([^)]*\)\s*\.classList\b/g;
  const matches = cleaned.match(re) || [];
  if (matches.length) {
    issues.push('استدعاء classList غير محمي (' + matches.length + ' موضع) — استخدم Optional Chaining مثل document.getElementById(...)?.classList أو تحقق من null');
  }
  return issues;
}

// === فحص إغلاق الوسوم الحرجة (<script>, </body>, </html>) ===
function findUnclosedTagsIssues(html) {
  const issues = [];
  const src = String(html || '');
  const lower = src.toLowerCase();
  if (!lower.includes('<html')) issues.push('الملف لا يحتوي على وسم <html>');
  if (!lower.includes('</html>')) issues.push('وسم </html> غير مغلق');
  if (lower.includes('<body') && !lower.includes('</body>')) issues.push('وسم </body> غير مغلق');
  const scriptOpens = (src.match(/<script\b[^>]*>/gi) || []).length;
  const scriptCloses = (src.match(/<\/script\s*>/gi) || []).length;
  if (scriptOpens !== scriptCloses) {
    issues.push('وسوم <script> غير متوازنة أو غير مغلقة (فتح: ' + scriptOpens + '، إغلاق: ' + scriptCloses + ')');
  }
  return issues;
}

// === فحص تسريب نصوص Markdown أو الشروحات التحليلية داخل <body> ===
function findBodyLeakIssues(html) {
  const issues = [];
  const src = String(html || '');
  const bodyMatch = src.match(/<body\b[^>]*>([\s\S]*?)(?:<\/body>|$)/i);
  const bodyInner = bodyMatch ? bodyMatch[1] : '';
  if (/<think\b|<analysis\b|<reasoning\b/i.test(src)) {
    issues.push('تم رصد كتل تفكير مسرّبة (<think>/<analysis>) داخل المخرج');
  }
  if (!bodyInner) return issues;
  const visible = bodyInner
    .replace(/<(script|style|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const plain = visible.replace(/<[^>]+>/g, ' ');
  if (/```|\*\*[^*\n]{1,180}\*\*|`[^`\n]+`/.test(plain)) {
    issues.push('تم رصد رموز Markdown مسرّبة (** أو ` أو ```) داخل <body>');
  }
  if (/(?:سأحلل|السبب الجذري|سأقوم الآن|إليك الكود|هذا هو الكود|i['’]ll start by|let me analyze|let['’]s fix|here is the (?:fixed|updated|complete))/i.test(plain)) {
    issues.push('تم رصد نص تفكير/شرح مسرّب داخل <body> (يجب أن يكون HTML نقي فقط)');
  }
  return issues;
}

// === فلتر الجودة الذكي + فحص صيغة JS + منع الكسل + فحوصات ما قبل المعاينة ===
function validateGeneratedCode(txt, finishReason) {
  const issues = [];
  const raw = String(txt || '');
  const lower = raw.toLowerCase();
  if (finishReason === 'MAX_TOKENS') {
    issues.push('الكود انقطع قبل نهايته </html> بسبب تجاوز حد المخرجات');
  }
  findUnclosedTagsIssues(raw).forEach(msg => issues.push(msg));
  findBodyLeakIssues(raw).forEach(msg => issues.push(msg));
  if (/[\u0400-\u04FF]/.test(raw)) issues.push('يحتوي على حروف غريبة/روسية غير مسموحة في الكود');
  if (lower.includes('particlespeeds')) issues.push('استخدام خاصية particleSpeeds غير الموجودة في Phaser 3.60');
  if (/\]\(https?:\/\//i.test(raw) || lower.includes('[https://')) issues.push('يحتوي على روابط Markdown مكسورة داخل الكود');

  findLazinessIssues(raw).forEach(msg => issues.push(msg));

  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, hasAlert = false, hasPrompt = false, hasConfirm = false;
  while ((m = re.exec(raw)) !== null) {
    const rawJs = m[1] || '';
    const cleaned = stripStringsAndComments(rawJs);
    if (/\balert\s*\(/i.test(cleaned)) hasAlert = true;
    if (/\bprompt\s*\(/i.test(cleaned)) hasPrompt = true;
    if (/\bconfirm\s*\(/i.test(cleaned)) hasConfirm = true;
    findUnsafeClassListCalls(rawJs).forEach(msg => {
      if (!issues.includes(msg)) issues.push(msg);
    });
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
