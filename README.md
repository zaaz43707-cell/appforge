# AppForge PRO

تطبيق لبناء وتطوير وتصدير التطبيقات والألعاب بالذكاء الاصطناعي، متوافق مباشرةً مع **GitHub Pages** و **Capacitor APK** و **Safe OTA**.

## الهيكلة المعيارية (Modular Structure — Phase 6 & 7)

```text
appforge/
├── index.html                    # الملف المجمّع الجاهز لـ GitHub Pages / Capacitor / OTA
├── sw.js                         # Service Worker متقدم للعمل بدون إنترنت مع استثناء الـ APIs
├── manifest.json                 # بيان PWA العربي (RTL) لتثبيت AppForge
├── package.json                  # أوامر البناء والفحص (بدون اعتماديات خارجية)
├── scripts/
│   ├── build.mjs                 # مجمّع Node.js بدون اعتماديات يبني index.html من src/
│   ├── headless-agent.mjs        # الوكيل الآمن (Telegram Fail-Closed + Discord Fallback + PR فقط)
│   └── telegram-agent.mjs        # وكيل تلغرام بالخلفية (legacy / مباشر)
├── src/
│   ├── index.template.html       # الهيكل العام (HTML Shell)
│   ├── ui/
│   │   ├── styles.css            # التنسيقات الكاملة
│   │   └── layout.html           # واجهات AppForge والنوافذ المنبثقة
│   ├── api/
│   │   ├── ai-router.js          # البروكسي السحابي الافتراضي (OpenAI Chat Completions) + طابور 2000ms + تجميد 10 دقائق + Groq/OpenRouter
│   │   ├── settings-supabase.js  # قفل الإعدادات + Supabase + جسر الصلاحيات الأصلية (window.afNative)
│   │   └── github-deploy.js      # GitHub API / OTA / ZIP / النشر على GitHub Pages
│   ├── engine/
│   │   ├── modals-bridge.js      # المتغيرات الأساسية + النوافذ الداخلية + جسور المعاينة والكونسول
│   │   ├── storage.js            # IndexedDB v4 + آلة الزمن (10 نسخ) + التنقل والإشعارات
│   │   ├── visual-editor.js      # المحرر المرئي الحي + القوالب السريعة + حفظ المسودة
│   │   ├── multifile.js          # المشاريع متعددة الملفات + مستكشف الملفات + التراجع والبحث
│   │   ├── validator.js          # Gold Standard Boilerplate + Tailwind/Lucide/Cairo + الفاحص
│   │   ├── debug-heal.js         # Console Debugger + حلقة الإصلاح الذاتي الصامتة (Self-Healing Loop)
│   │   ├── ecosystem.js          # منظومة التطبيقات المترابطة وسجل الجداول المشتركة (Shared Supabase)
│   │   ├── pipeline.js           # مسار البناء ذو 3 مراحل + وضع المستشار + فتح الاستوديو
│   │   ├── multi-agent.js        # استوديو الفريق متعدد الوكلاء (Architect + UI/UX + QA)
│   │   ├── pyodide-runner.js     # تشغيل Python داخل المتصفح عبر Pyodide / WebAssembly (Lazy Loading)
│   │   ├── self-edit.js          # وضع التطوير الذاتي الاحترافي متعدد الملفات (Branch + PR فقط)
│   │   ├── perf-monitor.js       # مراقب الأداء اللحظي (FPS / الذاكرة / الشبكة / AI) وإدارة Service Worker
│   │   └── init.js               # التهيئة الأولية والصوت والمشاريع وتسجيل Service Worker
│   └── templates/
│       ├── offline-templates.js  # القوالب الذكية الأوفلاين
│       ├── local-templates.js    # مكتبة القوالب الشخصية داخل IndexedDB
│       └── multilang-export.js   # قوالب Python / Flutter / Kotlin + GitHub Actions
└── .github/workflows/
    ├── check-build.yml           # فحص تلقائي لتطابق src/ مع index.html وسلامة الكود
    ├── headless-agent.yml        # الوكيل الآمن (Telegram + Discord Fallback + PR فقط)
    ├── telegram-agent.yml        # وكيل تلغرام السابق (محفوظ للتوافق)
    └── build-apk.yml             # بناء Android APK تلقائياً عبر Capacitor 6
```

## أوامر التطوير

```bash
# تجميع src/ إلى ملف index.html النهائي
npm run build

# التحقق من تطابق index.html مع ملفات src/ وفحص سلامة صيغة JavaScript
npm run check
```

> **ملاحظة التوافق:** يتم حفظ `index.html` المجمّع داخل المستودع ليبقى يعمل مباشرةً على **GitHub Pages** وداخل **Capacitor APK** وعبر التحديث الهوائي **Safe OTA** دون الحاجة لتعديل مسارات النشر.