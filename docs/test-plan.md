# برنامه جامع تست (`test-plan.md`)

## سامانه مدیریت خانه معلم قائن (`khane-moallem`)

| عنوان | مقدار |
|---|---|
| **نام پروژه** | سامانه مدیریت خانه معلم قائن (مرکز آموزشی رفاهی فرهنگیان قائن) |
| **دانشجو** | فاطمه رضایی |
| **شماره دانشجویی** | `4051180013` |
| **استاد راهنما** | آقای بنایی |
| **دامنه تست** | کارکردی، ماتریس دسترسی (RBAC)، End-to-End (Playwright)، Backend و PostgreSQL، و امنیتی |
| **وضعیت فعلی پروژه** | پروتوتایپ `standalone/` با HTML/CSS/JS و `localStorage`؛ این سند معیار پذیرش نسخه کامل (Node.js + Express + PostgreSQL + JWT + `bcrypt`) و کنترل رگرسیون پروتوتایپ است. |
| **اسناد مرجع** | [`SRS.md`](SRS.md)، [`dashboard-specification.md`](dashboard-specification.md)، [`user-journey.md`](user-journey.md)، [`DATABASE-DESIGN.md`](../DATABASE-DESIGN.md)، [`backend/schema.sql`](../backend/schema.sql)، [`role-permission-matrix.md`](role-permission-matrix.md)، [`API-DOCUMENTATION.md`](API-DOCUMENTATION.md) |

---

## ۰. راهبرد، محیط و معیارهای پذیرش تست

### ۰.۱ محیط تست و پیش‌نیازها

- **رابط کاربری / پروتوتایپ:** مرورگر Chromium / Firefox / WebKit روی آدرس `http://127.0.0.1:3000`
- **بک‌اند هدف:** Node.js + Express با متغیرهای محیطی تست (`.env.test`) بدون هیچ رمز هاردکد در کد
- **پایگاه داده تست:** PostgreSQL اختصاصی (`khane_moallem_test`) با اجرای اسکریپت [`backend/schema.sql`](../backend/schema.sql) پیش از اجرای مجموعه تست
- **ابزارهای پیشنهادی:**
  - تست واحد و یکپارچه بک‌اند: `Vitest` یا `Jest` + `Supertest`
  - تست End-to-End: `Playwright`
  - تست پایگاه داده: `pg` / `psql` روی PostgreSQL ایزوله با `ROLLBACK` یا پاک‌سازی پس از هر تست
  - تست امنیتی پایه: اسکریپت‌های خودکار API + بررسی پیکربندی JWT/bcrypt + Payloadهای کنترل‌شده SQLi

### ۰.۲ معیارهای ورود و خروج (Entry / Exit Criteria)

| معیار | شرط |
|---|---|
| **معیار ورود (Entry)** | اجرای موفق `backend/schema.sql`، بالا بودن سرور روی محیط تست، وجود حداقل یک کاربر `ADMIN` و یک کاربر `RECEPTION` ساخته‌شده با `bcrypt` از طریق متغیر محیطی. |
| **معیار خروج (Exit)** | قبولی ۱۰۰٪ تست‌های با اولویت **بحرانی (P0)** (احراز هویت، محاسبات مالی `BIGINT`، جلوگیری از رزرو دوبل `EXCLUDE`، تراکنش اتمیک تسویه، RBAC و SQLi)، قبولی ≥۹۵٪ تست‌های **P1** و نبود باگ باز با شدت `Critical` یا `High`. |
| **قرارداد مبالغ و تاریخ** | تمام مبالغ به‌صورت عدد صحیح (`BIGINT`) به **تومان** و تمام تاریخ‌های نمایشی/ورودی در فرمت شمسی `YYYY/MM/DD` بررسی می‌شوند. |

---

## ۱. سناریوهای تست کارکردی (Functional Test Scenarios)

> **راهنما:** ستون «اولویت» با مقادیر `P0` (بحرانی)، `P1` (بالا) و `P2` (متوسط) مشخص شده است.

### ۱.۱ ورود و خروج کاربران (Authentication)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-AUTH-01` | ورود موفق مدیر (`ADMIN`) | حساب فعال با نقش `ADMIN` در دیتابیس | وارد کردن نام کاربری و رمز معتبر در `login.html` و ارسال فرم (`POST /api/auth/login`) | دریافت `200 OK`، ثبت کوکی نشست `HttpOnly`، هدایت به `dashboard.html` و نمایش نام و نقش «مدیر». | `P0` |
| `TC-AUTH-02` | ورود موفق پذیرش (`RECEPTION`) | حساب فعال با نقش `RECEPTION` | ورود با اطلاعات معتبر پذیرش | دریافت `200 OK`، هدایت به `dashboard.html` و پنهان بودن بخش‌های مخصوص مدیر (تنظیمات قیمت، سود خالص، بستن صندوق). | `P0` |
| `TC-AUTH-03` | ورود با رمز عبور اشتباه | نام کاربری معتبر | ارسال فرم با رمز نامعتبر | دریافت `401 Unauthorized` با فرمت استاندارد `{ error, statusCode, message }`، نمایش پیام خطای عمومی (بدون افشای اینکه نام کاربری وجود دارد یا نه) و عدم ایجاد نشست. | `P0` |
| `TC-AUTH-04` | ورود با حساب غیرفعال (`is_active = false`) | حساب غیرفعال‌شده | تلاش برای ورود با رمز صحیح | دریافت `401/403`، عدم صدور JWT و ثبت رویداد ناموفق در `audit_logs`. | `P1` |
| `TC-AUTH-05` | خروج از سامانه (`Logout`) | کاربر واردشده | کلیک روی دکمه خروج (`POST /api/auth/logout`) و تلاش برای باز کردن `dashboard.html` یا `GET /api/auth/me` | باطل‌سازی/پاک شدن کوکی نشست، هدایت به `login.html` و پاسخ `401` برای فراخوانی بعدی `/api/auth/me`. | `P0` |
| `TC-AUTH-06` | جلوگیری از دسترسی مستقیم بدون ورود | نشست پاک‌شده | باز کردن مستقیم `suites.html`، `invoice.html`، `settings.html` یا `reports.html` | *(در نسخه کامل)* هدایت فوری به `login.html` و برگرداندن `401` از تمام APIهای محافظت‌شده. | `P0` |

### ۱.۲ ثبت رزرو سوئیت (با تاریخ شمسی و تعداد شب خودکار)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-RES-01` | محاسبه خودکار تعداد شب و قیمت (۲ خوابه بیرون — آزاد) | سوئیت شماره ۴ در وضعیت `empty` | انتخاب سوئیت ۴، تاریخ ورود `1405/09/30`، خروج `1405/10/03` (عبور از مرز ماه)، گزینه «غیرفرهنگی» | تعداد شب خودکار = **`3`**؛ مبلغ پایه = `3 × 800,000 = 2,400,000` تومان؛ تخفیف فرهنگی = `0`؛ مبلغ نهایی = **`2,400,000`** تومان. | `P0` |
| `TC-RES-02` | اعمال تخفیف فرهنگی (۲۰۰٬۰۰۰ تومان/شب) | سوئیت شماره ۲ (۲ خوابه داخل، `empty`) | انتخاب ورود `1405/10/01`، خروج `1405/10/03`، تیک «فرهنگی» | تعداد شب = `2`؛ مبلغ پایه = `1,800,000`؛ تخفیف فرهنگی = `2 × 200,000 = 400,000`؛ مبلغ نهایی = **`1,400,000`** تومان. | `P0` |
| `TC-RES-03` | بررسی تعرفه تیپ‌های ۳ خوابه و ۴ خوابه VIP | سوئیت‌های ۶ (۳ خوابه) و ۱۲ (۴ خوابه VIP) در وضعیت `empty` | ثبت رزرو ۱ شبه فرهنگی برای هر دو سوئیت | سوئیت ۶: `1,300,000 - 200,000 = 1,100,000` تومان؛ سوئیت ۱۲ (VIP): `1,500,000 - 200,000 = 1,300,000` تومان. | `P0` |
| `TC-RES-04` | تغییر وضعیت خودکار سوئیت پس از ثبت رزرو | سوئیت در وضعیت `empty` | ثبت رزرو معتبر (`POST /api/reservations`) | تغییر وضعیت سوئیت به `occupied` و نمایش نام مهمان و تاریخ خروج روی کارت سوئیت. | `P0` |
| `TC-RES-05` | رد تاریخ خروج مساوی یا قبل از تاریخ ورود | سوئیت `empty` | وارد کردن ورود `1405/10/05` و خروج `1405/10/05` یا `1405/10/03` | خطای اعتبارسنجی (`400 Bad Request`) و جلوگیری از ثبت رزرو. | `P1` |
| `TC-RES-06` | جلوگیری از رزرو دوبل (هم‌پوشانی تاریخ) | سوئیت ۴ از `1405/10/01` تا `1405/10/04` رزرو است | ثبت رزرو جدید برای سوئیت ۴ از `1405/10/03` تا `1405/10/06` | رد درخواست با `409 Conflict` و پیام واضح «تداخل تاریخ با رزرو فعال». | `P0` |
| `TC-RES-07` | مجاز بودن رزرو پشت‌سرهم (Back-to-Back) | رزرو اول سوئیت ۴ از `1405/10/01` تا `1405/10/04` | ثبت رزرو دوم برای سوئیت ۴ از `1405/10/04` تا `1405/10/06` | ثبت موفق (`201 Created`) به دلیل بازه نیمه‌باز `[check_in, check_out)`. | `P1` |

### ۱.۳ سفارش غذا (`food_orders`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-FOOD-01` | ثبت سفارش غذا بدون تخفیف فرهنگی | منوی ۴ غذا بارگذاری شده | ثبت سفارش `2` پرس «چلوکباب» (`600,000`) و `1` پرس «وزیری» (`700,000`) برای مشتری غیرفرهنگی | مبلغ چلوکباب = `1,200,000`؛ وزیری = `700,000`؛ جمع کل = **`1,900,000`** تومان. | `P0` |
| `TC-FOOD-02` | ثبت سفارش غذا با تخفیف فرهنگی ۱۰٪ | مشتری دارای رزرو فرهنگی یا تیک فرهنگی | ثبت سفارش `3` پرس «جوجه‌کباب» (`500,000`) با تخفیف فرهنگی | مبلغ پایه = `1,500,000`؛ تخفیف ۱۰٪ = `150,000`؛ مبلغ نهایی = **`1,350,000`** تومان. | `P0` |
| `TC-FOOD-03` | بررسی تعرفه «چلو مرغ» | — | ثبت `4` پرس «چلو مرغ» (`400,000`) فرهنگی | مبلغ پایه = `1,600,000`؛ تخفیف = `160,000`؛ مبلغ نهایی = **`1,440,000`** تومان. | `P1` |
| `TC-FOOD-04` | جلوگیری از تعداد صفر یا منفی | — | ارسال `quantity = 0` یا `-2` به `POST /api/food-orders` | دریافت `400 Bad Request` و عدم درج رکورد در دیتابیس. | `P1` |
| `TC-FOOD-05` | حذف سفارش تسویه‌نشده | سفارش با `is_settled = false` | حذف سفارش از لیست (`DELETE /api/food-orders/:id`) | حذف موفق (`200 OK`) و حذف آیتم از پیش‌نمایش فاکتور یکپارچه مشتری. | `P1` |

### ۱.۴ ثبت مراسم (`ceremonies`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-HALL-01` | مراسم شادی/عزا **بدون غذا** (غیرفرهنگی) | سالن در بازه زمانی آزاد | نوع `wedding` (یا `mourning`)، مدت `4` ساعت، `100` مهمان، `withFood = false` | هزینه سالن = `4 × 2,500,000 = 10,000,000`؛ پذیرایی = `100 × 30,000 = 3,000,000`؛ جمع کل = **`13,000,000`** تومان. | `P0` |
| `TC-HALL-02` | مراسم شادی/عزا **با غذا** (فرهنگی) | سالن آزاد | نوع `wedding`، مدت `4` ساعت، `100` مهمان، `withFood = true`، غذا: «چلو مرغ» (`400,000`)، تیک فرهنگی | هزینه ساعتی سالن = **`0`**؛ پذیرایی = `100 × 50,000 = 5,000,000`؛ غذا = `100 × 400,000 = 40,000,000`؛ پایه = `45,000,000`؛ تخفیف ۱۰٪ = `4,500,000`؛ نهایی = **`40,500,000`** تومان. | `P0` |
| `TC-HALL-03` | جلسه اداری (`meeting`) بدون غذا | سالن آزاد | نوع `meeting`، مدت `3` ساعت، `40` نفر، `withFood = false` | هزینه ساعتی = `3 × 1,000,000 = 3,000,000`؛ پذیرایی = `40 × 30,000 = 1,200,000`؛ جمع کل = **`4,200,000`** تومان. | `P1` |
| `TC-HALL-04` | تداخل ساعتی سالن مراسم | مراسمی در بازه `14:00` تا `18:00` ثبت است | ثبت مراسم جدید از `16:00` تا `20:00` در همان روز | رد با `409 Conflict` به دلیل `excl_ceremonies_no_overlap`. | `P0` |
| `TC-HALL-05` | یادآور مراسم امروز و فردا | ثبت یک مراسم برای امروز و یک مراسم برای فردا | فراخوانی `GET /api/ceremonies/reminders` و بررسی داشبورد | نمایش دقیق هر دو مراسم در بخش یادآورها و عدم نمایش مراسم دیروز یا پس‌فردا. | `P1` |

### ۱.۵ ثبت پذیرایی / نوشیدنی (`catering_items` و `catering_orders`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-CAT-01` | ثبت سفارش نوشابه و آب معدنی | منوی فعال (`نوشابه 55,000`، `آب معدنی 40,000`) | ثبت `5` عدد نوشابه و `10` عدد آب معدنی به نام مشتری دارای رزرو | جمع نوشابه = `275,000`؛ آب معدنی = `400,000`؛ جمع کل = **`675,000`** تومان (در صورت عدم انتخاب تخفیف). | `P0` |
| `TC-CAT-02` | اتصال سفارش نوشیدنی به حساب مشتری | مشتری با شماره موبایل `09151234567` | ثبت سفارش با همان شماره موبایل | نمایش خودکار آیتم در پیش‌نمایش فاکتور یکپارچه همان مشتری. | `P0` |
| `TC-CAT-03` | اعتبارسنجی تعداد و آیتم نامعتبر | — | ارسال `quantity = -1` یا `cateringItemId` ناموجود | دریافت `400` یا `404` و عدم درج سفارش. | `P1` |

### ۱.۶ ثبت هزینه‌ها (`costs`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-COST-01` | ثبت هزینه در دسته‌های استاندارد | دسترسی `ADMIN` (یا `RECEPTION` طبق سیاست) | ثبت هزینه «قبض برق» به مبلغ `1,500,000` تومان در تاریخ شمسی روز | ذخیره در جدول `costs` (`201 Created`) و بازتاب آن در جمع هزینه‌های گزارش روزانه و کاهش سود خالص. | `P0` |
| `TC-COST-02` | پشتیبانی از هر ۱۰ دسته هزینه | — | بررسی مقادیر دسته (قبض آب، برق، گاز، تلفن، حقوق پرسنل، تعمیرات، ضایعات و حمل، بیمه، لوازم مصرفی، سایر) | پذیرش همه ۱۰ دسته و رد دسته نامعتبر یا مبلغ صفر/منفی (`400 Bad Request`). | `P1` |
| `TC-COST-03` | ویرایش و حذف هزینه توسط مدیر | هزینه ثبت‌شده قبلی | ویرایش مبلغ به `1,800,000` و سپس حذف نرم | به‌روزرسانی دقیق جمع هزینه‌ها و ثبت رویداد در `audit_logs`. | `P1` |

### ۱.۷ مدیریت انبار (`inventory_items` و `inventory_transactions`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-INV-01` | ثبت ورود کالا (`in`) | کالای «برنج» (واحد `کیسه`، موجودی `5`، حد هشدار `2`) | ثبت تراکنش ورود به مقدار `3` | افزایش اتمیک موجودی به **`8`** کیسه و ثبت رکورد در `inventory_transactions`. | `P0` |
| `TC-INV-02` | ثبت خروج/مصرف کالا (`out`) و فعال‌شدن هشدار کمبود | کالای «برنج» با موجودی `5` و `min_stock = 2` | ثبت تراکنش خروج به مقدار `3` | کاهش موجودی به **`2`**، نمایش وضعیت هشدار کمبود (`stock <= minStock`) در صفحه انبار و داشبورد. | `P0` |
| `TC-INV-03` | جلوگیری از خروج بیش از موجودی | موجودی فعلی `2` کیسه | ثبت تراکنش خروج به مقدار `5` | رد درخواست با `400 Bad Request` (یا `409`)، عدم تغییر موجودی و نبود موجودی منفی. | `P0` |
| `TC-INV-04` | بررسی واحدهای مجاز | — | افزودن کالاهای نمونه با واحدهای `کیلو`، `کیسه` و `دبه` | ثبت موفق همه واحدها و نمایش صحیح آن‌ها در جدول و فرم تراکنش. | `P2` |

### ۱.۸ فاکتور یکپارچه (`invoices/search` و `invoices/preview`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-INV-UNI-01` | تجمیع ۴ نوع قلم در یک فاکتور | مشتری `09151234567` (فرهنگی) دارای: سوئیت ۴ (۲ شب: `1,200,000`)، ۱ چلوکباب (`540,000`)، مراسم جلسه اداری ۲ ساعته برای ۱۰ نفر بدون غذا (`2,070,000`)، ۲ نوشابه (`110,000`) | جستجو با نام/تلفن در `invoice.html` و فراخوانی `GET /api/invoices/preview` | نمایش یکپارچه هر ۴ گروه اقلام، محاسبه دقیق جمع پایه، تخفیف‌ها و جمع نهایی قابل پرداخت = **`3,920,000`** تومان بدون دوباره‌شماری. | `P0` |
| `TC-INV-UNI-02` | تفکیک حساب دو مشتری مختلف | دو مشتری با شماره‌های موبایل متفاوت | پیش‌نمایش فاکتور مشتری اول | نمایش فقط اقلام مشتری اول و عدم نشت اقلام مشتری دوم. | `P0` |
| `TC-INV-UNI-03` | مشتری بدون حساب باز | شماره موبایل بدون سفارش تسویه‌نشده | جستجو و پیش‌نمایش | بازگرداندن لیست خالی یا `404` با پیام مناسب «مورد تسویه‌نشده‌ای یافت نشد». | `P1` |

### ۱.۹ تسویه فاکتور (`invoices/settle`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-PAY-01` | تسویه نقدی (`cash`) | پیش‌نمایش فاکتور یکپارچه معتبر | انتخاب روش «نقدی» و ثبت تسویه (`POST /api/invoices/settle`) | ثبت فاکتور با وضعیت `paid` و شماره یکتا (`INV-...`)، علامت‌گذاری همه سفارش‌ها به `is_settled = true`، تغییر وضعیت سوئیت متصل به **`cleaning`** و پاسخ `201`. | `P0` |
| `TC-PAY-02` | تسویه کارت‌به‌کارت (`card_to_card`) | فاکتور باز | انتخاب کارت‌به‌کارت با شماره پیگیری و ثبت تسویه | ثبت `payment_method = 'card_to_card'`، ذخیره یادداشت پیگیری و تغییر وضعیت سوئیت به `cleaning`. | `P0` |
| `TC-PAY-03` | تسویه با چک (`cheque`) و هشدار سررسید ۰–۳ روز | فاکتور باز به مبلغ `655,000` | انتخاب روش «چک»، وارد کردن شماره چک عددی، بانک «ملی»، تاریخ سررسید ۲ روز بعد و مبلغ `655,000` | ثبت موفق چک در جدول `cheques` با وضعیت `pending`، صدور فاکتور `paid` و نمایش هشدار چک نزدیک سررسید در داشبورد. | `P0` |
| `TC-PAY-04` | رد چک با اطلاعات ناقص | فاکتور باز | انتخاب روش «چک» بدون شماره چک یا با مبلغ صفر | دریافت `400 Bad Request` و عدم صدور فاکتور یا تغییر وضعیت سوئیت. | `P0` |
| `TC-PAY-05` | تسویه با درگاه دمو (`gateway_demo`) | فاکتور باز | انتخاب «درگاه پرداخت (دمو)» و تکمیل فرآیند شبیه‌سازی | نمایش واضح برچسب «دمو»، تأیید تسویه و تغییر وضعیت فاکتور به `paid` و سوئیت به `cleaning`. | `P1` |
| `TC-PAY-06` | جلوگیری از تسویه دوبل همان فاکتور | فاکتور قبلاً تسویه شده | ارسال مجدد `POST /api/invoices/settle` با همان `customerKey` | دریافت `404` یا `409 Conflict` و عدم ایجاد فاکتور دوم یا دوباره‌شماری درآمد. | `P0` |

### ۱.۱۰ پایان نظافت سوئیت (`end-cleaning`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-CLN-01` | اتمام نظافت و آزادسازی سوئیت | سوئیت شماره ۴ در وضعیت `cleaning` | کلیک روی «پایان نظافت» (`POST /api/suites/4/end-cleaning`) | تغییر وضعیت سوئیت به **`empty`**، نمایش در لیست سوئیت‌های قابل رزرو و ثبت در `audit_logs`. | `P0` |
| `TC-CLN-02` | رد پایان نظافت روی سوئیت غیرنظافتی | سوئیت در وضعیت `occupied` یا `empty` | ارسال مستقیم `POST /api/suites/:id/end-cleaning` | دریافت `400/409` و عدم تغییر وضعیت سوئیت. | `P1` |

### ۱.۱۱ گزارش روزانه (`reports/daily`)

| شناسه | عنوان سناریو | پیش‌شرط | گام‌های اجرا | نتیجه مورد انتظار | اولویت |
|---|---|---|---|---|---:|
| `TC-REP-01` | تطابق جمع درآمد، هزینه و سود خالص | در یک روز ۲ فاکتور (`655,000` و `1,345,000`) و ۱ هزینه (`500,000`) ثبت شده | مشاهده گزارش روزانه با نقش `ADMIN` (`GET /api/reports/daily?date=...`) | `revenue = 2,000,000`، `costs = 500,000`، `netProfit = 1,500,000`، `settledGuestsCount = 2`. | `P0` |
| `TC-REP-02` | نمایش وضعیت سوئیت‌ها در گزارش | یک سوئیت `occupied` و یک سوئیت `cleaning` | بررسی لیست‌های گزارش روزانه | نمایش صحیح مهمانان در حال اقامت و سوئیت‌های در حال نظافت. | `P1` |
| `TC-REP-03` | خروجی چاپ و حذف گزارش یک روز توسط `ADMIN` | وجود داده در تاریخ تست | بررسی نمایش چاپی (`print`) و سپس اجرای `DELETE /api/reports/daily?date=...` توسط مدیر | چاپ خوانا (RTL) بدون نمایش دکمه‌های اضافی؛ حذف نرم موفق با ثبت دلیل در `audit_logs`. | `P1` |

---

## ۲. تست ماتریس دسترسی (RBAC) برای نقش‌های `ADMIN` و `RECEPTION`

> مطابق سند [`role-permission-matrix.md`](role-permission-matrix.md)، اصل **Default Deny** اعمال می‌شود: هر مسیری که صراحتاً برای نقش مجاز نشده باشد باید **`HTTP 403 Forbidden`** برگرداند.

| شناسه | Endpoint / عملیات | بدون ورود (Anon) | `RECEPTION` | `ADMIN` | نکته راستی‌آزمایی |
|---|---|:---:|:---:|:---:|---|
| `TC-RBAC-01` | `GET /api/auth/me` | `401` | `200` | `200` | بازگرداندن فقط اطلاعات کاربر جاری بدون `password_hash` |
| `TC-RBAC-02` | `GET /api/suites` | `401` | `200` | `200` | مشاهده لیست ۱۳ سوئیت |
| `TC-RBAC-03` | `POST /api/suites/:id/end-cleaning` | `401` | `200` | `200` | تغییر مجاز `cleaning → empty` |
| `TC-RBAC-04` | `PATCH /api/suites/:id/status` (تغییر دلخواه/دستی خارج از جریان) | `401` | `403` | `200` | پذیرش فقط مجاز به تغییر وضعیت در چرخه استاندارد است |
| `TC-RBAC-05` | `POST /api/reservations` | `401` | `201` | `201` | ثبت رزرو جدید |
| `TC-RBAC-06` | `DELETE /api/reservations/:id` (رزرو روز قبل یا تسویه‌شده) | `401` | `403` | `200` | مدیر فقط لغو نرم (`cancelled`) با ثبت دلیل |
| `TC-RBAC-07` | `POST /api/foods` و `PUT/DELETE /api/foods/:id` | `401` | `403` | `200/201` | مدیریت منوی غذا منحصراً در اختیار `ADMIN` |
| `TC-RBAC-08` | `POST /api/food-orders` | `401` | `201` | `201` | ثبت سفارش غذا |
| `TC-RBAC-09` | `POST/PUT/DELETE /api/catering-items` | `401` | `403` | `200/201` | پذیرش فقط خواندن منوی نوشیدنی را دارد (`GET` → `200`) |
| `TC-RBAC-10` | `POST /api/catering-orders` | `401` | `201` | `201` | ثبت سفارش نوشیدنی |
| `TC-RBAC-11` | `DELETE /api/ceremonies/:id` | `401` | `403` | `200` | حذف/لغو نهایی مراسم فقط توسط مدیر |
| `TC-RBAC-12` | `PUT/DELETE /api/costs/:id` | `401` | `403` | `200` | پذیرش حق ویرایش/حذف هزینه‌ها را ندارد |
| `TC-RBAC-13` | `POST/PUT/DELETE /api/inventory` (مدیریت کالاها) | `401` | `403` | `200/201` | پذیرش فقط مشاهده کالا (`GET`) و ثبت خروج/مصرف روزانه دارد |
| `TC-RBAC-14` | `POST /api/inventory/transactions` (`type = 'out'`) | `401` | `201` | `201` | جلوگیری از منفی شدن موجودی در هر دو نقش |
| `TC-RBAC-15` | `POST /api/invoices/settle` | `401` | `201` | `201` | صدور و تسویه فاکتور |
| `TC-RBAC-16` | `GET /api/reports/daily` | `401` | `200` *(بدون `netProfit`)* | `200` *(کامل)* | راستی‌آزمایی فیلتر شدن فیلد `netProfit` در پاسخ `RECEPTION` |
| `TC-RBAC-17` | `GET /api/reports/monthly` | `401` | `403` | `200` | گزارش ماهانه فقط برای مدیر |
| `TC-RBAC-18` | `DELETE /api/reports/daily` | `401` | `403` | `200` | جلوگیری از پاک‌سازی آرشیو مالی توسط پذیرش |
| `TC-RBAC-19` | `GET` و `PUT /api/settings` | `401` | `403` | `200` | تغییر نرخ‌های پایه منحصراً برای مدیر |
| `TC-RBAC-20` | `GET /api/audit-logs` | `401` | `403` | `200` | و تأیید ثبت رویداد `ACCESS_DENIED` برای خطاهای `403` بالا |
| `TC-RBAC-21` | `PUT/DELETE /api/audit-logs/:id` | `401` | `403` | `403/405` | فقط‌افزودنی بودن لاگ حسابرسی حتی در برابر مدیر |
| `TC-RBAC-22` | حذف / تنزل نقش آخرین `ADMIN` فعال | `401` | `403` | `409/400` | جلوگیری از قفل شدن مدیریتی سامانه |
| `TC-RBAC-23` | مسیر ناشناخته یا فاقد تعریف مجوز (Default Deny) | `401` | `403` | `403/404` | هیچ Route جدیدی نباید به‌صورت پیش‌فرض باز بماند |

---

## ۳. تست‌های End-to-End با Playwright (چرخه کامل رزرو تا تسویه)

### ۳.۱ سناریوهای E2E

1. **`E2E-01` — چرخه کامل مهمان (Happy Path):** ورود کاربر ← رزرو سوئیت ۴ (فرهنگی، ۱ شب) ← ثبت سفارش غذا (چلوکباب) ← ثبت مراسم (جلسه اداری) ← ثبت سفارش نوشیدنی (نوشابه) ← جستجو و پیش‌نمایش فاکتور یکپارچه ← تسویه ← تغییر وضعیت سوئیت به `cleaning` ← پایان نظافت ← بازگشت سوئیت به `empty` ← تأیید در گزارش روزانه ← خروج.
2. **`E2E-02` — جلوگیری از رزرو دوبل:** تلاش برای رزرو مجدد همان سوئیت در تاریخ هم‌پوشان و مشاهده خطای تداخل در UI و پاسخ `409`.
3. **`E2E-03` — محدودیت نقش پذیرش در UI و API:** ورود با `RECEPTION`، عدم نمایش تنظیمات و سود خالص در منو/داشبورد، و دریافت `403` در درخواست مستقیم به `/api/settings`.
4. **`E2E-04` — چک نزدیک سررسید و هشدار موجودی کم:** تسویه با چک با سررسید ۲ روز بعد + خروج کالا تا حد `min_stock` و مشاهده هر دو هشدار روی داشبورد.

### ۳.۲ نمونه ساختار تست Playwright (`tests/e2e/full-booking-cycle.spec.ts`)

> اطلاعات ورود تست فقط از متغیرهای محیطی (`process.env`) خوانده می‌شوند و هیچ رمز عبوری در فایل تست ذخیره نمی‌شود.

```typescript
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3000';
const TEST_USER = process.env.TEST_RECEPTION_USER ?? '';
const TEST_PASS = process.env.TEST_RECEPTION_PASS ?? '';

test.describe('چرخه کامل رزرو تا تسویه و پایان نظافت', () => {
  test('E2E-01: ورود ← رزرو ← غذا ← مراسم ← نوشیدنی ← فاکتور یکپارچه ← تسویه ← پایان نظافت ← گزارش روزانه', async ({ page }) => {
    const guestName = 'مهمان تست خودکار';
    const guestPhone = '09159990001';

    // ۱. ورود به سامانه
    await page.goto(`${BASE_URL}/login.html`);
    await page.getByLabel(/نام کاربری/).fill(TEST_USER);
    await page.getByLabel(/رمز عبور/).fill(TEST_PASS);
    await page.getByRole('button', { name: /ورود/ }).click();
    await expect(page).toHaveURL(/dashboard\.html/);

    // ۲. ثبت رزرو سوئیت ۴ (۲ خوابه بیرون - فرهنگی: ۶۰۰,۰۰۰ تومان)
    await page.goto(`${BASE_URL}/suites.html`);
    await page.getByTestId('suite-card-4').click();
    await page.getByTestId('res-customer-name').fill(guestName);
    await page.getByTestId('res-phone').fill(guestPhone);
    await page.getByTestId('res-check-in').fill('1405/09/30');
    await page.getByTestId('res-check-out').fill('1405/10/01');
    await page.getByTestId('res-cultural').check();
    await expect(page.getByTestId('res-nights')).toHaveValue('1');
    await page.getByTestId('res-submit').click();
    await expect(page.getByTestId('suite-card-4')).toContainText('اشغال');

    // ۳. ثبت سفارش غذا (۱ چلوکباب فرهنگی: ۵۴۰,۰۰۰ تومان)
    await page.goto(`${BASE_URL}/foods.html`);
    await page.getByTestId('food-customer-name').fill(guestName);
    await page.getByTestId('food-phone').fill(guestPhone);
    await page.getByTestId('food-select').selectOption('chelo-kabab');
    await page.getByTestId('food-qty').fill('1');
    await page.getByTestId('food-cultural').check();
    await page.getByTestId('food-submit').click();

    // ۴. ثبت مراسم (جلسه اداری ۲ ساعته، ۱۰ نفر، بدون غذا، فرهنگی)
    await page.goto(`${BASE_URL}/halls.html`);
    await page.getByTestId('hall-customer-name').fill(guestName);
    await page.getByTestId('hall-phone').fill(guestPhone);
    await page.getByTestId('hall-type').selectOption('meeting');
    await page.getByTestId('hall-duration').fill('2');
    await page.getByTestId('hall-guests').fill('10');
    await page.getByTestId('hall-cultural').check();
    await page.getByTestId('hall-submit').click();

    // ۵. ثبت سفارش نوشیدنی (۲ نوشابه: ۱۱۰,۰۰۰ تومان)
    await page.goto(`${BASE_URL}/catering.html`);
    await page.getByTestId('cat-customer-name').fill(guestName);
    await page.getByTestId('cat-phone').fill(guestPhone);
    await page.getByTestId('cat-item').selectOption('drink-soda');
    await page.getByTestId('cat-qty').fill('2');
    await page.getByTestId('cat-submit').click();

    // ۶. پیش‌نمایش فاکتور یکپارچه و راستی‌آزمایی جمع کل
    await page.goto(`${BASE_URL}/invoice.html`);
    await page.getByTestId('invoice-search').fill(guestPhone);
    await page.getByTestId('invoice-search-btn').click();
    await expect(page.getByTestId('invoice-items')).toContainText('سوئیت ۴');
    await expect(page.getByTestId('invoice-items')).toContainText('چلوکباب');
    await expect(page.getByTestId('invoice-items')).toContainText('نوشابه');
    await expect(page.getByTestId('invoice-total')).toContainText('3,320,000'); // ۶۰۰k + ۵۴۰k + ۲,۰۷۰k + ۱۱۰k

    // ۷. تسویه نقدی و انتقال سوئیت به cleaning
    await page.getByTestId('payment-method').selectOption('cash');
    await page.getByTestId('settle-btn').click();
    await expect(page.getByTestId('settle-success')).toBeVisible();

    // ۸. پایان نظافت و بازگشت به empty
    await page.goto(`${BASE_URL}/suites.html`);
    await expect(page.getByTestId('suite-card-4')).toContainText('نظافت');
    await page.getByTestId('end-cleaning-4').click();
    await expect(page.getByTestId('suite-card-4')).toContainText('خالی');

    // ۹. بررسی گزارش روزانه
    await page.goto(`${BASE_URL}/reports.html`);
    await expect(page.getByTestId('daily-report-table')).toContainText(guestName);
  });
});
```

> **نکته:** ویژگی‌های `data-testid` در مثال بالا قرارداد پیشنهادی برای زمان اتصال تست Playwright به نسخه نهایی فرانت‌اند هستند (بدون تغییر دیزاین فعلی HTML/CSS). همچنین برای اجرای مستقل از وضعیت قبلی، هر تست باید پیش از شروع در دیتابیس تست یک محیط پاک (Seed جدید) داشته باشد.

### ۳.۳ دستور اجرای تست‌ها در CI/CD

```bash
TEST_BASE_URL=http://127.0.0.1:3000 \
TEST_RECEPTION_USER=reception_test \
TEST_RECEPTION_PASS="$TEST_RECEPTION_PASSWORD" \
npx playwright test tests/e2e/full-booking-cycle.spec.ts --reporter=html
```

---

## ۴. تست‌های Backend و Database (PostgreSQL)

### ۴.۱ صحت عملیات CRUD

| شناسه | جدول / ماژول | سناریوی تست | نتیجه مورد انتظار |
|---|---|---|---|
| `TC-DB-CRUD-01` | `suites` | خواندن ۱۳ سوئیت اولیه پس از Seed | وجود دقیقاً ۱۳ رکورد (`id` از `1` تا `13`) با نرخ‌های آزاد/فرهنگی مطابق SRS و `is_vip = true` فقط برای سوئیت‌های ۱۲ و ۱۳. |
| `TC-DB-CRUD-02` | `reservations` | `Create → Read → Update → Cancel` | ذخیره تمام مبالغ به‌صورت عدد صحیح (`BIGINT`)، بازخوانی دقیق تاریخ شمسی/میلادی، ویرایش موفق، و لغو نرم (`status = 'cancelled'`) بدون حذف فیزیکی. |
| `TC-DB-CRUD-03` | `foods` و `food_orders` | درج، ویرایش قیمت منو، ثبت سفارش | تغییر قیمت در `foods` نباید روی `unit_price` سفارش‌های قبلاً ثبت‌شده در `food_orders` اثر بگذارد. |
| `TC-DB-CRUD-04` | `ceremonies` | ثبت هر ۳ نوع مراسم (`wedding`, `mourning`, `meeting`) | ذخیره و بازیابی صحیح `with_food`, `hourly_rate`, `catering_fee`, `food_cost`, `total_price`. |
| `TC-DB-CRUD-05` | `costs` و `inventory_*` | ثبت هزینه و ورود/خروج انبار | محاسبه دقیق جمع هزینه‌ها و همگام بودن `inventory_items.stock_qty` با تراکنش‌ها. |
| `TC-DB-CRUD-06` | `invoices`, `invoice_items`, `cheques` | صدور فاکتور یکپارچه و خواندن آرشیو | بازیابی کامل تمام اقلام فاکتور و چک متصل با `JOIN` بدون رکورد یتیم (Orphan). |

### ۴.۲ تست Constraintهای PostgreSQL

| شناسه | نام Constraint در `backend/schema.sql` | داده تست نامعتبر | نتیجه مورد انتظار از PostgreSQL |
|---|---|---|---|
| `TC-DB-CON-01` | `uq_users_username` | درج دو کاربر با `username` تکراری | خطای `23505` (`unique_violation`) |
| `TC-DB-CON-02` | `chk_suites_id_range` / `chk_suites_cultural_lte_free` | درج سوئیت با `id = 14` یا `cultural_rate > free_rate` | خطای `23514` (`check_violation`) |
| `TC-DB-CON-03` | `chk_res_date_order` / `chk_res_nights_pos` | `check_out_gregorian <= check_in_gregorian` یا `nights = 0` | خطای `23514` |
| `TC-DB-CON-04` | `chk_res_jalali_in` / `chk_res_phone_fmt` | تاریخ شمسی `1405-9-1` یا تلفن `12345` | خطای `23514` |
| `TC-DB-CON-05` | `chk_res_total_reconcile` | دست‌کاری دستی `total_price` مغایر با `GREATEST(base - cultural - manual, 0)` | خطای `23514` |
| `TC-DB-CON-06` | `chk_ceremonies_with_food_zero_hourly` | درج مراسم `with_food = true` با `hourly_rate = 2500000` | خطای `23514` |
| `TC-DB-CON-07` | `chk_inv_items_stock_nonneg` | `UPDATE inventory_items SET stock_qty = -1` | خطای `23514` |
| `TC-DB-CON-08` | `chk_invoices_total_reconcile` | درج فاکتور با `total_amount` نامتطابق با `base_amount - discount_amount` | خطای `23514` |
| `TC-DB-CON-09` | `chk_cheques_amount_pos` / `chk_cheques_number_digits` | مبلغ چک `0` یا شماره چک دارای حروف `ABC123` | خطای `23514` |
| `TC-DB-CON-10` | کلید خارجی `users` (`ON DELETE SET NULL`) | غیرفعال/حذف کاربر ثبت‌کننده رزرو | باقی ماندن رکورد رزرو و فاکتورهای تاریخی بدون از دست رفتن اطلاعات مالی |

### ۴.۳ تست `EXCLUDE USING gist` برای جلوگیری از رزرو دوبل

```sql
-- سناریو TC-DB-EXCL-01: تداخل تاریخ روی یک سوئیت (باید با کد 23P01 رد شود)
INSERT INTO reservations (suite_id, customer_name, phone, check_in_jalali, check_out_jalali, check_in_gregorian, check_out_gregorian, nights, status, base_price, cultural_discount, manual_discount_amount, total_price)
VALUES (4, 'مهمان اول', '09151111111', '1405/10/01', '1405/10/04', '2026-12-22', '2026-12-25', 3, 'active', 2400000, 0, 0, 2400000);

-- انتظار: خطای PostgreSQL با SQLSTATE = 23P01 (exclusion_violation روی excl_reservations_no_overlap)
INSERT INTO reservations (suite_id, customer_name, phone, check_in_jalali, check_out_jalali, check_in_gregorian, check_out_gregorian, nights, status, base_price, cultural_discount, manual_discount_amount, total_price)
VALUES (4, 'مهمان دوم', '09152222222', '1405/10/03', '1405/10/06', '2026-12-24', '2026-12-27', 3, 'active', 2400000, 0, 0, 2400000);

-- سناریو TC-DB-EXCL-02: خروج و ورود هم‌روز (back-to-back) — باید موفق شود
INSERT INTO reservations (suite_id, customer_name, phone, check_in_jalali, check_out_jalali, check_in_gregorian, check_out_gregorian, nights, status, base_price, cultural_discount, manual_discount_amount, total_price)
VALUES (4, 'مهمان سوم', '09153333333', '1405/10/04', '1405/10/06', '2026-12-25', '2026-12-27', 2, 'active', 1600000, 0, 0, 1600000);
```

- **`TC-DB-EXCL-03` (هم‌زمانی / Concurrency):** ارسال ۲ درخواست هم‌زمان `Promise.all` برای رزرو سوئیت ۴ در یک بازه زمانی یکسان ← دقیقاً یکی `201 Created` و دیگری `409 Conflict` برگرداند.
- **`TC-DB-EXCL-04` (رزرو لغوشده):** پس از تغییر `status = 'cancelled'` روی رزرو اول، ثبت رزرو جدید در همان تاریخ باید موفق شود (شرط `WHERE (status IN ('active', 'checked_out'))`).
- **`TC-DB-EXCL-05` (سالن مراسم):** تکرار تست تداخل بازه ساعتی روی `excl_ceremonies_no_overlap` (`tstzrange(start_at, end_at, '[)')`) با همان انتظار خطای `23P01` و `409 Conflict` در API.

### ۴.۴ تست تریگرهای `updated_at`

- **`TC-DB-TRG-01`:** بررسی وجود تریگر `trg_<table>_set_updated_at` روی هر ۱۶ جدول تعریف‌شده در `backend/schema.sql` (`users`, `suites`, `reservations`, `foods`, `food_orders`, `catering_items`, `catering_orders`, `ceremonies`, `costs`, `inventory_items`, `inventory_transactions`, `invoices`, `invoice_items`, `cheques`, `settings`, `audit_logs`).
- **`TC-DB-TRG-02`:** ذخیره مقدار اولیه `updated_at` پس از `INSERT`، مکث کوتاه (مثلاً `50ms`)، اجرای `UPDATE` و تأیید شرط `new_updated_at > old_updated_at` و ثابت ماندن `created_at`.

### ۴.۵ تست تراکنش اتمیک تسویه (`BEGIN / COMMIT / ROLLBACK`)

| شناسه | سناریو | نحوه تزریق خطا | نتیجه مورد انتظار |
|---|---|---|---|
| `TC-DB-TX-01` | موفقیت کامل تراکنش تسویه | تسویه عادی با چک معتبر | ثبت هم‌زمان ردیف در `invoices`، همه اقلام در `invoice_items`، رکورد در `cheques`، به‌روزرسانی `is_settled = true` روی رزرو/سفارش‌ها، و تغییر وضعیت سوئیت به `cleaning`. |
| `TC-DB-TX-02` | شکست در میانه تراکنش (خطای چک) | ارسال شماره چک نامعتبر یا شکست عمدی در `INSERT INTO cheques` | اجرای کامل `ROLLBACK`: هیچ فاکتوری در `invoices` ایجاد نشود، هیچ سفارش/رزروی `is_settled = true` نشود، و وضعیت سوئیت همچنان `occupied` باقی بماند. |
| `TC-DB-TX-03` | شکست در `UPDATE suites` | قفل‌شدن یا خطای شبیه‌سازی‌شده در مرحله تغییر وضعیت سوئیت | بازگشت کامل فاکتور، اقلام فاکتور و چک و پاسخ خطای `500` با فرمت استاندارد (بدون افشای جزئیات SQL). |

---

## ۵. تست‌های امنیتی (Security Testing)

### ۵.۱ تست‌های JWT

| شناسه | سناریو | ورودی / اقدام | نتیجه مورد انتظار |
|---|---|---|---|
| `TC-SEC-JWT-01` | درخواست بدون توکن | فراخوانی `GET /api/reservations` بدون کوکی/هدر `Authorization` | پاسخ `401 Unauthorized` |
| `TC-SEC-JWT-02` | دست‌کاری امضا یا Payload | تغییر `role` داخل Payload از `RECEPTION` به `ADMIN` بدون کلید امضا | رد امضا و پاسخ `401 Unauthorized` |
| `TC-SEC-JWT-03` | توکن منقضی‌شده (`exp`) | ارسال توکن با تاریخ انقضای گذشته | پاسخ `401 Unauthorized` |
| `TC-SEC-JWT-04` | حمله الگوریتم `none` | ارسال JWT با هدر `{ "alg": "none" }` | رد قطعی با `401 Unauthorized` |
| `TC-SEC-JWT-05` | ویژگی‌های کوکی نشست | بررسی هدر `Set-Cookie` پس از `POST /api/auth/login` | وجود فلگ‌های `HttpOnly`، `SameSite=Lax` (یا `Strict`) و `Secure` در محیط HTTPS؛ نبود توکن در `localStorage`. |
| `TC-SEC-JWT-06` | ابطال فوری پس از تغییر نقش/غیرفعال‌سازی | غیرفعال‌سازی کاربر توسط `ADMIN` و ارسال درخواست با توکن قبلی همان کاربر | پاسخ `401` به دلیل استعلام وضعیت `is_active` از دیتابیس. |

### ۵.۲ تست‌های هش رمز عبور (`bcrypt`)

| شناسه | سناریو | روش بررسی | نتیجه مورد انتظار |
|---|---|---|---|
| `TC-SEC-PWD-01` | ذخیره نشدن رمز متنی | کوئری مستقیم `SELECT password_hash FROM users` | مقدار هرگز برابر رمز ورودی نیست و با الگوی `$2a$` یا `$2b$` و طول ۶۰ کاراکتر ذخیره می‌شود. |
| `TC-SEC-PWD-02` | یکتایی Salt | ساخت دو کاربر تست با رمز یکسان | `password_hash` دو کاربر باید کاملاً متفاوت باشد. |
| `TC-SEC-PWD-03` | ضریب هزینه (`cost factor`) | بررسی بخش سوم هش (`$2b$10$...` یا بالاتر) | `cost >= 10` (پیشنهادی `12`). |
| `TC-SEC-PWD-04` | عدم نشت هش در API | بررسی پاسخ‌های `/api/auth/me` و `/api/users` | فیلد `password_hash` در هیچ پاسخ JSON وجود ندارد. |

### ۵.۳ تست‌های دسترسی غیرمجاز و سوءاستفاده از منطق تجاری

| شناسه | سناریو | روش حمله شبیه‌سازی‌شده | نتیجه مورد انتظار |
|---|---|---|---|
| `TC-SEC-AUTHZ-01` | ارتقای نقش و Mass Assignment | ارسال `role: "ADMIN"`، `is_active: true` یا `totalPrice: 0` در بدنه `POST/PUT` | نادیده گرفته شدن فیلدهای حساس؛ محاسبه تمام مبالغ فقط روی سرور؛ کاربر همچنان `RECEPTION` باقی بماند. |
| `TC-SEC-AUTHZ-02` | دور زدن UI | فراخوانی مستقیم `PUT /api/settings` و `DELETE /api/reports/daily` با `curl` و نشست `RECEPTION` | پاسخ `403 Forbidden` و ثبت `ACCESS_DENIED` در `audit_logs`. |
| `TC-SEC-AUTHZ-03` | تست Brute-force ورود | ارسال ۱۰ درخواست پیاپی ورود ناموفق از یک IP/کاربر | فعال شدن Rate Limit و برگرداندن `429 Too Many Requests`. |
| `TC-SEC-AUTHZ-04` | تغییر رمز کاربر دیگر (IDOR) | کاربر `RECEPTION` درخواست تغییر رمز کاربر `ADMIN` را می‌فرستد | پاسخ `403 Forbidden`. |

### ۵.۴ تست‌های SQL Injection

| شناسه | نقطه ورود | Payload تست کنترل‌شده | نتیجه مورد انتظار |
|---|---|---|---|
| `TC-SEC-SQLI-01` | `POST /api/auth/login` (`username`) | `' OR '1'='1' --` | پاسخ `401 Unauthorized` (ورود غیرمجاز مسدود است). |
| `TC-SEC-SQLI-02` | `GET /api/invoices/search?q=` | `%' OR 1=1 --` | جستجو به‌صورت داده متنی امن (Parameterized Query) انجام می‌شود؛ هیچ فاکتور غیرمرتبطی برگردانده نمی‌شود. |
| `TC-SEC-SQLI-03` | `GET /api/reservations?suiteId=` | `1; DROP TABLE reservations; --` | پاسخ `400 Bad Request` و دست‌نخورده ماندن جدول `reservations`. |
| `TC-SEC-SQLI-04` | `GET /api/reports/daily?date=` | `1405/09/30' UNION SELECT password_hash FROM users --` | رد اعتبارسنجی فرمت تاریخ شمسی (`400 Bad Request`) و عدم افشای پیام خطای خام یا Stack Trace PostgreSQL. |
| `TC-SEC-SQLI-05` | بررسی کد بک‌اند (Static Check) | بازبینی تمام کوئری‌های پایگاه داده | استفاده ۱۰۰٪ از Queryهای پارامتری (`$1, $2, ...`) و عدم ترکیب رشته‌ای مستقیم ورودی کاربر در SQL. |

---

## ۶. چک‌لیست اجرای نهایی (Sign-off Summary)

| دسته تست | تعداد سناریو | ابزار اجرا | وضعیت هدف |
|---|---:|---|---|
| تست کارکردی (۱۱ ماژول) | ۴۷ | دستی / `Supertest` | ☐ اجرا نشده |
| تست ماتریس دسترسی (RBAC) | ۲۳ | `Supertest` | ☐ اجرا نشده |
| تست End-to-End | ۴ | `Playwright` | ☐ اجرا نشده |
| تست Backend و PostgreSQL | ۲۶ | `Vitest` + `psql` | ☐ اجرا نشده |
| تست امنیتی (JWT / bcrypt / AuthZ / SQLi) | ۱۹ | `Supertest` + بررسی کد | ☐ اجرا نشده |
