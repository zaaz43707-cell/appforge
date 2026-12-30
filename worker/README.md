# قالب Cloudflare Worker الذكي لـ AppForge

هذا الملف ([index.js](./index.js)) جاهز للاستبدال المباشر داخل حسابك في **Cloudflare Workers** (`appforge-ai.zaaz43707.workers.dev`).

## المزايا
- **توجيه ذكي حسب حجم الطلب:**
  - طلبات خفيفة (≤ 5500 حرف): `Groq` السريع ← `Gemini` ← `OpenRouter` ← `DeepSeek`.
  - طلبات ثقيلة (> 5500 حرف): **`Gemini` (1M سياق)** ← `DeepSeek` ← `OpenRouter` ← `Groq`.
- **حماية جاهزة:** سقف لحجم الطلب (`413`)، حد طلبات لكل IP (`429`)، وقائمة `ALLOWED_ORIGINS` اختيارية.
- **رسائل عربية نظيفة:** يرجع أخطاء عربية واضحة بدل JSON خام.

## خطوات التفعيل السريعة (دقيقة واحدة)
1. افتح لوحة **Cloudflare → Workers & Pages → appforge-ai → Edit Code**.
2. الصق محتوى [`worker/index.js`](./index.js) واضغط **Deploy**.
3. من **Settings → Variables and Secrets** أضف على الأقل:
   - `GEMINI_API_KEY` *(موصى به جداً للطلبات الكبيرة)*
   - `GROQ_API_KEY` *(اختياري للطلبات الخفيفة السريعة)*
   - `OPENROUTER_API_KEY` أو `DEEPSEEK_API_KEY` *(اختياري كبدائل إضافية)*
   - `ALLOWED_ORIGINS` *(اختياري)*: `https://zaaz43707-cell.github.io,https://localhost`
   - `RATE_LIMIT_PER_MIN` *(اختياري)*: `30`
