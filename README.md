# سامِن استودیو | SAMEN STUDIO

وب‌سایت معرفی شرکت، انتشار نمونه‌کار و پروژه‌های در حال توسعه، ثبت سفارش و گفت‌وگوی آنلاین.

## ساختار
- `index.html`: رابط کاربری وب‌سایت (GitHub Pages)
- `worker.js`: API روی Cloudflare Workers
- `schema.sql`: ساخت جداول Cloudflare D1
- `wrangler.toml.example`: نمونه تنظیمات اتصال D1 و R2

## راه‌اندازی Cloudflare
این سایت برای API به Worker قبلی شما با نشانی `https://securechat-api.keikhasalar.workers.dev` اشاره می‌کند. برای فعال شدن قابلیت‌های مدیریتی باید کد Worker را با محتوای فایل `worker.js` جایگزین و منابع زیر را متصل کنید:

1. در Cloudflare یک D1 Database با نام `samen-studio-db` بسازید.
2. محتوای `schema.sql` را در Console دیتابیس اجرا کنید.
3. یک R2 Bucket با نام `samen-studio-media` بسازید و دامنه عمومی آن را تنظیم کنید.
4. کد `worker.js` را در Worker قبلی قرار دهید و Deploy کنید.
5. در Worker، دو Secret با نام‌های `ADMIN_PASSWORD` و `ADMIN_TOKEN_SECRET` ثبت کنید. رمز قوی و کلید تصادفی طولانی انتخاب کنید.
6. متغیر `MEDIA_PUBLIC_URL` را برابر دامنه عمومی R2 قرار دهید.
7. Binding با نام `DB` را به D1 و Binding با نام `MEDIA` را به R2 متصل کنید.
8. GitHub Pages را برای شاخه `main` و GitHub Actions فعال نگه دارید.

## امکانات
- انتشار و حذف پروژه‌های انجام‌شده و در حال توسعه
- بارگذاری تصویر و ویدئو روی R2
- دریافت سفارش و پیام از فرم تماس
- گفت‌وگوی متنی سایت با ذخیره پیام‌ها
- پنل مدیر با ورود امن و توکن ۸ ساعته
- مدیریت لینک پیام‌رسان‌ها و راه‌های ارتباطی

## نکات
- تا زمانی که D1 و R2 ساخته و به Worker متصل نشده‌اند، فرم‌ها و پنل مدیریت به‌صورت کامل کار نخواهند کرد.
- رمز مدیر و کلید امضا را در GitHub یا فایل HTML ننویسید؛ فقط در Cloudflare Secrets قرار دهید.
- محدودیت آپلود این پیاده‌سازی ۸۰ مگابایت است و ممکن است محدودیت‌های پلن Cloudflare نیز اعمال شود.


## تنظیم ورود رئیس سایت

برای فعال‌کردن ورود مالک سایت، در Cloudflare Worker این سه مقدار را به‌صورت Secret تنظیم کنید (هیچ‌کدام را داخل GitHub یا فایل‌های عمومی قرار ندهید):

- `OWNER_EMAIL`: ایمیل حساب رئیس سایت
- `ADMIN_PASSWORD`: رمز عبور حساب رئیس سایت
- `ADMIN_TOKEN_SECRET`: یک کلید تصادفی طولانی و محرمانه برای امضای نشست‌ها

ورود پنل مدیریت اکنون هم ایمیل و هم رمز عبور را بررسی می‌کند. نشست مدیریت پس از ۸ ساعت منقضی می‌شود. بعد از تغییر کد `worker.js`، نسخه جدید Worker باید در Cloudflare Deploy شود. تنظیم این مقادیر و Deploy از داخل GitHub Pages انجام نمی‌شود.


## TrendAI Aparat endpoint

A read-only endpoint for the TrendAI project was added to the existing Worker without changing the existing SAMEN STUDIO routes:

- `GET /api/trendai/aparat/trends?category=mostviewed&page=1&limit=30`

It proxies the public Aparat listing server-side and returns the upstream JSON in `data`. It does not fabricate video metrics. The endpoint is available only after this Worker revision is deployed in Cloudflare.
