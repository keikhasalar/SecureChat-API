# TrendAI

TrendAI یک محصول برای کشف ترندهاست. این مخزن اکنون جایگزین پروژهٔ قبلی SecureChat/SAMEN Studio شده و نسخهٔ اولیه روی ترندهای عمومی آپارات تمرکز دارد.

## اجزای پروژه
- `worker.js`: API روی Cloudflare Workers؛ دریافت سمت سرور برای جلوگیری از مشکل CORS مرورگر.
- `index.html`: رابط وب TrendAI (قابل انتشار روی GitHub Pages).
- `.github/workflows/static.yml`: انتشار خودکار رابط وب روی GitHub Pages.

## API
- `GET /api/health`
- `GET /api/trends?category=mostviewed&page=1&limit=30`
- مسیر سازگاری: `GET /api/trendai/aparat/trends?category=mostviewed&page=1&limit=30`

پارامترها: category از حروف/اعداد/خط تیره/زیرخط تشکیل می‌شود؛ page بین 1 و 100 و limit بین 1 و 40 است. پاسخ upstream آپارات در فیلد `data` برگردانده می‌شود و رابط کاربری تا زمان شناسایی قالب واقعی، فقط فیلدهای واقعاً موجود را نمایش می‌دهد.

## استقرار
1. Worker فعلی Cloudflare را به مخزن `keikhasalar/SecureChat-API` متصل نگه دارید یا کد `worker.js` را در داشبورد Worker جایگزین و Deploy کنید.
2. رابط وب را از تنظیمات GitHub Pages روی GitHub Actions منتشر کنید. Workflow با هر push به `main` اجرا می‌شود.
3. آدرس Worker در بالای اسکریپت `index.html` در متغیر `API` تنظیم شده است.

## محدودیت‌ها
- endpoint آپارات غیررسمی و مستندنشده است و ممکن است تغییر کند یا دسترسی را مسدود کند.
- این نسخه فقط‌خواندنی است؛ ورود، لایک، دنبال‌کردن و آپلود در آپارات ندارد.
- هیچ ویدیوی ساختگی یا آمار تخمینی نمایش داده نمی‌شود. خطای upstream صریحاً گزارش می‌شود.
- قبل از استفادهٔ تجاری، شرایط استفادهٔ آپارات و مجاز بودن استفاده از endpoint را بررسی کنید.
