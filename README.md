# AppForge PRO

تطبيق لبناء وتطوير وتصدير التطبيقات والألعاب بالذكاء الاصطناعي، متوافق مباشرةً مع **GitHub Pages** و **Capacitor APK** و **Safe OTA**.

## الهيكلة المعيارية (Modular Structure — Phase 6A)

```text
appforge/
├── index.html                    # الملف المجمّع الجاهز لـ GitHub Pages / Capacitor / OTA
├── package.json                  # أوامر البناء والفحص (بدون اعتماديات خارجية)
├── scripts/
│   └── build.mjs                 # مجمّع Node.js بدون اعتماديات يبني index.html من src/
├── src/
│   ├── index.template.html       # الهيكل العام (HTML Shell)
│   ├── ui/
│   │   ├── styles.css            # التنسيقات الكاملة
│   │   └── layout.html           # واجهات AppForge والنوافذ المنبثقة
│   ├── api/
│   │   ├── ai-router.js          # Gemini rotation + OpenRouter / Groq fallback + Auto-Continue
│   │   ├── settings-supabase.js  # قفل/حفظ الإعدادات + ربط Supabase و REST Explorer
│   │   └── github-deploy.js      # GitHub API / OTA / ZIP / النشر على GitHub Pages
│   ├── engine/
│   │   ├── core.js               # IndexedDB + Time Machine + Visual Editor + Multi-file compiler
│   │   ├── debug-heal.js         # Console Debugger + حلقة الإصلاح الذاتي الصامتة (Self-Healing Loop)
│   │   ├── pipeline.js           # مسار البناء ذو 3 مراحل + وضع المستشار + فتح الاستوديو
│   │   └── init.js               # التهيئة الأولية والصوت والمشاريع
│   └── templates/
│       ├── offline-templates.js  # القوالب الذكية الأوفلاين
│       └── multilang-export.js   # قوالب Python / Flutter / Kotlin + GitHub Actions
└── .github/workflows/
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