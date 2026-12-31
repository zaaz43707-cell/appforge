# قالب Cloudflare Worker الذكي لـ AppForge

هذا الملف ([index.js](./index.js)) جاهز للاستبدال المباشر داخل حسابك في **Cloudflare Workers** (`appforge-ai.zaaz43707.workers.dev`).

## المزايا
- **توجيه ذكي حسب حجم الطلب:**
  - طلبات خفيفة (≤ 5500 حرف): `Groq` السريع ← `Z.ai` ← `Gemini` ← `OpenRouter` ← `DeepSeek`.
  - طلبات ثقيلة (> 5500 حرف): **`Gemini` (1M سياق)** ← **`Z.ai` (`glm-4.7-flash` مجاني — 200K سياق)** ← `DeepSeek` ← `OpenRouter` ← `Groq`.
- **يتجاوز حظر CORS في الجوال لـ `api.z.ai`:** لأن الاتصال يتم من سيرفر Cloudflare مباشرة بدل متصفح الهاتف (المتصفح يفشل بـ `Failed to fetch` بسبب غياب ترويسات `OPTIONS` على `api.z.ai`).
- **حماية جاهزة:** سقف لحجم الطلب (`413`)، حد طلبات لكل IP (`429`)، وقائمة `ALLOWED_ORIGINS` اختيارية.
- **رسائل عربية نظيفة:** يرجع أخطاء عربية واضحة بدل JSON خام.

## خطوات التفعيل السريعة (دقيقة واحدة)
1. افتح لوحة **Cloudflare → Workers & Pages → appforge-ai → Edit Code**.
2. الصق محتوى [`worker/index.js`](./index.js) واضغط **Deploy**.
3. من **Settings → Variables and Secrets** أضف على الأقل:
   - `ZAI_API_KEY` *(مجاني مع `glm-4.7-flash` — سياق 200K وبدون مشكلة CORS)*
   - `ZAI_MODEL` *(اختياري — الافتراضي `glm-4.7-flash`)*
   - `GEMINI_API_KEY` *(موصى به جداً للطلبات الكبيرة)*
   - `GROQ_API_KEY` *(اختياري للطلبات الخفيفة السريعة)*
   - `OPENROUTER_API_KEY` أو `DEEPSEEK_API_KEY` *(اختياري كبدائل إضافية)*
   - `ALLOWED_ORIGINS` *(اختياري)*: `https://zaaz43707-cell.github.io,https://localhost`
   - `RATE_LIMIT_PER_MIN` *(اختياري)*: `30`
