# گزارش تست — Milestone 1 (نسخه ۲۰۲۶-۱۲-۲۴)

## محیط تست
- Node v24.23.0 · TypeScript ~6.0.3 · Chromium (Playwright) — همان پیکربندی ورک‌فلوی GitHub Actions

## نتایج

| دسته | تعداد | نتیجه |
|---|---|---|
| تست‌های شبیه‌سازی (node --test) | ۶۴ | ✅ همه پاس |
| — آرنا/مبارزه | ۱۷ | ✅ |
| — داده و ترجمه | ۲ | ✅ |
| — مراحل داستان ۱..۳۲ + باس‌ها | ۴۱ | ✅ |
| — ذخیره‌سازی خراب | ۱ | ✅ |
| — شبکه LAN جاوا (LanTest) | ۱ | ✅ در CI |
| تست مرورگر UI (Chromium + لمس واقعی) | ۱ سناریو کامل | ✅ PASSED |
| تست دوئل LAN دو-تب | ۱ سناریو کامل | ✅ PASSED |

## پوشش قابلیت‌های جدید

| قابلیت | تست | وضعیت |
|---|---|---|
| PUNCH/KICK/HEAVY در رینج و خارج رینج | `a punch in range…`, `kick hits from further…` | ✅ |
| BLOCK چیپ ۲۰٪ | `block reduces damage…` | ✅ |
| Perfect Block → گیجی مهاجم، صفر آسیب | `a perfect block stuns…` | ✅ |
| Guard Break با HEAVY | `block reduces…` (بخش دوم) | ✅ |
| GRAB از میان گارد | `grab beats block…` | ✅ |
| کمبوی نام‌دار TRIPLE EDGE | `punch punch kick chains…` | ✅ |
| ضدتکرار سه‌ضربه | `three of the same move resets…` | ✅ |
| ULTIMATE: بدون شارژ ممنوع / انفجار یک‌باره / دفاع=۱۲ | `the ultimate needs charge…` | ✅ |
| ۴ درجه AI: شمارنده‌های یکنواخت + حمله در رینج | `the AI returns valid monotonic…` | ✅ |
| برد کامل AI خبره در مسابقه واقعی | `an expert AI can win…` | ✅ |
| مسابقه ۳ راند و ریکمت | `best of three…` | ✅ |
| مرز آرنا و کف | `fighters stay on the floor…` | ✅ |
| پد ۹ دکمه‌ای در UI واقعی + دکمه ULT | browser.mjs بخش ARENA | ✅ |
| توقف/ادامه آرنا | browser.mjs | ✅ |
| چند-لمس هم‌زمان (دویدن+پرش) | CDP touchStart دوباره | ✅ |
| دوئل LAN: ورودی مهمان/آسیب/ریکمت/خروج | duel.browser.mjs | ✅ |
| ذخیره قدیمی بدون خرابی (merge additive) | sim.test + ساختار defaults | ✅ |

## محدودیت‌های باقی‌مانده (شفاف)
1. **تست روی گوشی واقعی انجام نشده** — لمس، فریم‌ریت، ویبره و دکمه Back اندروید باید با APK روی دستگاه آزمایش شود (نیاز به نصب APK DEBUG از Actions).
2. **LAN بین دو گوشی واقعی تست نشده** — فقط شبیه‌سازی دو-تب مرورگر؛ باید روی دو دستگاه با یک هات‌اسپات آزمایش شود.
3. بالانس آسیب/سختی AI بر اساس پارامترهاست؛ بعد از بازی واقعی قابل تنظیم است.
4. صداها سنتزی هستند (طبق انتخاب «ترکیبی»، فایل‌های موسیقی CC0 در فاز صداگذاری اضافه می‌شود).

## اجرای تست‌ها
```
npm install
npm test                # ۶۴ تست شبیه‌سازی
npm run test:browser    # مرورگر + دوئل (نیاز به playwright)
```
