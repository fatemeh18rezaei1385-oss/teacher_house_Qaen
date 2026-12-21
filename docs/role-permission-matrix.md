# ماتریس نقش‌ها و مجوزهای دسترسی (`role-permission-matrix.md`)

## سامانه مدیریت خانه معلم قائن (`khane-moallem`)

| عنوان | مقدار |
|---|---|
| **نام پروژه** | سامانه مدیریت خانه معلم قائن (مرکز آموزشی رفاهی فرهنگیان قائن) |
| **دانشجو** | فاطمه رضایی (شماره دانشجویی: `4051180013`) |
| **استاد** | آقای بنایی |
| **الگوی کنترل دسترسی** | RBAC (Role-Based Access Control) + اصل **Default Deny** |
| **وضعیت فعلی** | پروتوتایپ `standalone/` تک‌کاربره است؛ این سند مرجع پیاده‌سازی RBAC در بک‌اند (Node.js + PostgreSQL + JWT + `bcrypt`) است. |
| **اسناد مرتبط** | [`SRS.md`](SRS.md)، [`dashboard-specification.md`](dashboard-specification.md)، [`user-journey.md`](user-journey.md)، [`DATABASE-DESIGN.md`](../DATABASE-DESIGN.md)، [`backend/schema.sql`](../backend/schema.sql) |

---

## ۱. تعریف نقش‌ها

| کد نقش | عنوان فارسی | سطح اعتماد | شرح مسئولیت‌ها |
|---|---|---:|---|
| **`ADMIN`** | **مدیر** | بالا (کامل) | مالکیت عملیاتی و مالی سامانه؛ مدیریت کاربران و نقش‌ها، تنظیمات قیمت‌ها، بستن صندوق، مشاهده سود خالص و گزارش‌های ماهانه، حذف/اصلاح رکوردهای حساس، مدیریت کامل منوی نوشیدنی و انبار، و مشاهده لاگ حسابرسی (`audit_logs`). |
| **`RECEPTION`** | **پذیرش** | عملیاتی (محدود) | انجام عملیات روزمره پذیرش و اقامتگاه: مشاهده داشبورد عملیاتی، رزرو سوئیت و تغییر وضعیت نظافت، ثبت سفارش غذا و نوشیدنی، ثبت و ویرایش مراسم، صدور فاکتور و تسویه، ثبت مصرف انبار و مشاهده/چاپ گزارش روزانه. بدون دسترسی به تنظیمات قیمت‌ها، مدیریت کاربران، سود خالص، بستن صندوق و حذف آرشیو مالی. |

- **مهمان / مشتری:** هیچ حساب کاربری و نقشی در سامانه ندارد و صرفاً به‌عنوان داده (نام، شماره تماس، وضعیت فرهنگی) در رزروها، سفارش‌ها و فاکتورها ذخیره می‌شود.
- **کاربر احرازهویت‌نشده (ناشناس):** صرفاً به مسیرهای عمومی ورود (`/api/auth/login`) و فراموشی رمز (`/api/auth/forgot-password` و `/api/auth/reset-password`) دسترسی دارد.

---

## ۲. ماتریس Role-Permission (صفحه × عملیات CRUD)

راهنما:
- ✅ **مجاز** (دسترسی کامل در سرور)
- ⚠️ **مجاز مشروط** (توضیح شرط در ستون «محدودیت / شرط»)
- ❌ **غیرمجاز** (پاسخ `HTTP 403 Forbidden`)

| صفحه / ماژول | نقش | مشاهده (`Read`) | ایجاد (`Create`) | ویرایش (`Update`) | حذف (`Delete`) | محدودیت / شرط |
|---|---|:---:|:---:|:---:|:---:|---|
| **داشبورد** (`dashboard.html`) | `ADMIN` | ✅ | — | ✅ | — | شامل سود خالص و دکمه «بستن صندوق» |
| **داشبورد** (`dashboard.html`) | `RECEPTION` | ⚠️ | — | ❌ | — | بدون سود خالص و بدون دکمه «بستن صندوق» |
| **سوئیت‌ها** (`suites.html`) | `ADMIN` | ✅ | ✅ | ✅ | ✅ | کامل (نرخ‌ها فقط از تنظیمات تغییر می‌کنند) |
| **سوئیت‌ها** (`suites.html`) | `RECEPTION` | ✅ | ✅ | ⚠️ | ❌ | فقط ثبت رزرو، تسویه و پایان نظافت (`cleaning → empty`) |
| **رزروها** *(نمای یکپارچه هدف)* | `ADMIN` | ✅ | ✅ | ✅ | ⚠️ | حذف فیزیکی ممنوع؛ فقط لغو (`cancelled`) با ثبت دلیل |
| **رزروها** *(نمای یکپارچه هدف)* | `RECEPTION` | ✅ | ✅ | ⚠️ | ❌ | ویرایش فقط پیش از تسویه؛ لغو فقط با دلیل و محدود به ثبت‌های همان روز |
| **غذاها** (`foods.html`) | `ADMIN` | ✅ | ✅ | ✅ | ✅ | مدیریت کامل سفارش‌ها و منو |
| **غذاها** (`foods.html`) | `RECEPTION` | ✅ | ✅ | ⚠️ | ⚠️ | ثبت سفارش آزاد؛ ویرایش/حذف فقط سفارش تسویه‌نشده همان روز |
| **مراسم** (`halls.html`) | `ADMIN` | ✅ | ✅ | ✅ | ✅ | کامل (حذف به‌صورت لغو نرم با ثبت دلیل) |
| **مراسم** (`halls.html`) | `RECEPTION` | ✅ | ✅ | ⚠️ | ❌ | ثبت و ویرایش مراسم تسویه‌نشده؛ بدون حذف نهایی |
| **پذیرایی — منوی نوشیدنی** (`catering.html`) | `ADMIN` | ✅ | ✅ | ✅ | ✅ | افزودن، ویرایش قیمت و حذف آیتم منو |
| **پذیرایی — منوی نوشیدنی** (`catering.html`) | `RECEPTION` | ✅ | ❌ | ❌ | ❌ | فقط مشاهده منو |
| **پذیرایی — سفارش نوشیدنی** (`catering.html`) | `ADMIN` | ✅ | ✅ | ✅ | ✅ | کامل |
| **پذیرایی — سفارش نوشیدنی** (`catering.html`) | `RECEPTION` | ✅ | ✅ | ⚠️ | ⚠️ | ویرایش/حذف فقط سفارش تسویه‌نشده همان روز |
| **فاکتور و تسویه** (`invoice.html`) | `ADMIN` | ✅ | ✅ | ⚠️ | ⚠️ | صدور، چاپ و تسویه؛ حذف دستی فاکتور فقط با دلیل و Audit Log |
| **فاکتور و تسویه** (`invoice.html`) | `RECEPTION` | ✅ | ✅ | ❌ | ❌ | جستجو، صدور، چاپ و تسویه (تخفیف دستی تا سقف مصوب)؛ بدون حذف فاکتور |
| **چک‌ها** (`cheques`) | `ADMIN` | ✅ | ✅ | ✅ | ❌ | ثبت چک، مشاهده هشدار، تغییر وضعیت (`cleared` / `bounced`) |
| **چک‌ها** (`cheques`) | `RECEPTION` | ✅ | ✅ | ❌ | ❌ | ثبت هنگام تسویه و مشاهده هشدار ۰–۳ روز؛ تغییر وضعیت فقط `ADMIN` |
| **هزینه‌ها** (`costs.html`) | `ADMIN` | ✅ | ✅ | ✅ | ✅ | کامل (Soft Delete با ثبت دلیل) |
| **هزینه‌ها** (`costs.html`) | `RECEPTION` | ⚠️ | ⚠️ | ❌ | ❌ | فقط ثبت هزینه روز جاری (در صورت فعال بودن سیاست)؛ بدون ویرایش/حذف |
| **انبار — کالاها** (`inventory.html`) | `ADMIN` | ✅ | ✅ | ✅ | ✅ | افزودن، ویرایش موجودی/حد هشدار و حذف کالا |
| **انبار — کالاها** (`inventory.html`) | `RECEPTION` | ✅ | ❌ | ❌ | ❌ | فقط مشاهده موجودی و هشدار کمبود |
| **انبار — مصرف/خروج** (`inventory_transactions`) | `ADMIN` | ✅ | ✅ | ❌ | ❌ | فقط‌افزودنی؛ اصلاح با رکورد `adjustment` |
| **انبار — مصرف/خروج** (`inventory_transactions`) | `RECEPTION` | ✅ | ✅ | ❌ | ❌ | ثبت مصرف روزانه با بررسی عدم منفی شدن موجودی |
| **گزارش‌ها — روزانه** (`reports.html`) | `ADMIN` | ✅ | — | — | ✅ | مشاهده، چاپ، CSV، حذف یک روز یا آرشیو (Soft Delete) |
| **گزارش‌ها — روزانه** (`reports.html`) | `RECEPTION` | ✅ | — | — | ❌ | مشاهده و چاپ گزارش روز جاری؛ بدون حذف یا پاک‌سازی تاریخچه |
| **گزارش‌ها — ماهانه** *(نسخه هدف)* | `ADMIN` | ✅ | — | — | — | گزارش تجمیعی درآمد، هزینه و سود/زیان |
| **گزارش‌ها — ماهانه** *(نسخه هدف)* | `RECEPTION` | ❌ | — | — | — | پاسخ `403 Forbidden` |
| **تنظیمات قیمت‌ها** (`settings.html`) | `ADMIN` | ✅ | ✅ | ✅ | ❌ | ویرایش نرخ سوئیت، غذا، نوشیدنی، مراسم و بازه هشدار چک |
| **تنظیمات قیمت‌ها** (`settings.html`) | `RECEPTION` | ❌ | ❌ | ❌ | ❌ | پاسخ `403 Forbidden` |
| **مدیریت کاربران** *(نسخه هدف)* | `ADMIN` | ✅ | ✅ | ✅ | ⚠️ | عدم امکان حذف/غیرفعال‌سازی آخرین `ADMIN` فعال |
| **مدیریت کاربران** *(نسخه هدف)* | `RECEPTION` | ❌ | ❌ | ❌ | ❌ | پاسخ `403 Forbidden` |
| **لاگ حسابرسی** (`audit_logs`) | `ADMIN` | ✅ | — | ❌ | ❌ | کاملاً فقط‌افزودنی (Append-only)؛ حتی مدیر هم حق ویرایش/حذف لاگ ندارد |
| **لاگ حسابرسی** (`audit_logs`) | `RECEPTION` | ❌ | — | ❌ | ❌ | پاسخ `403 Forbidden` |

---

## ۳. ماتریس User-Role (نگاشت کاربران و نقش‌ها)

| شناسه / نام کاربری | عنوان / جایگاه | نقش (`users.role`) | وضعیت | توضیح مهاجرت از پروتوتایپ به بک‌اند |
|---|---|---|---|---|
| `rezaei1385` | فاطمه رضایی — مدیر اصلی اولیه (حساب موجود در پروتوتایپ فعلی) | **`ADMIN`** | فعال | در نسخه بک‌اند، رمز متنی هاردکد در `login.html` به‌طور کامل حذف شده و فقط هش `bcrypt` آن از طریق اسکریپت seed امن در `users.password_hash` ذخیره می‌شود. |
| `admin_backup` *(پیشنهادی)* | مدیریت مجموعه (جناب آقای رضا صفاری) | **`ADMIN`** | برنامه‌ریزی‌شده | مدیر دوم برای جلوگیری از تک‌نقطه شکست (Single Point of Failure) در دسترسی مدیریتی. |
| `reception_morning` *(نمونه)* | کاربر پذیرش شیفت صبح | **`RECEPTION`** | برنامه‌ریزی‌شده | پس از راه‌اندازی پنل مدیریت کاربران توسط `ADMIN` ایجاد می‌شود. |
| `reception_evening` *(نمونه)* | کاربر پذیرش شیفت عصر | **`RECEPTION`** | برنامه‌ریزی‌شده | حساب مجزا برای تفکیک مسئولیت و ردیابی دقیق در `audit_logs`. |

> **اصل امنیتی:** به‌جای اشتراک‌گذاری یک رمز بین چند نفر، هر کاربر پذیرش باید حساب کاربری مستقل با نام کاربری یکتا و رمز عبور هش‌شده (`bcrypt`) داشته باشد.

---

## ۴. قواعد مالکیت داده (Data Ownership Rules)

1. **مالکیت سازمانی:** تمام داده‌های اقامتی، سفارش‌ها، مراسم‌ها، فاکتورها، چک‌ها، هزینه‌ها و انبار متعلق به **مجموعه خانه معلم قائن** هستند و نه حساب کاربری فردی؛ بنابراین حذف یا غیرفعال‌سازی یک کاربر (`users.is_active = FALSE`) هیچ رکورد تاریخی را حذف نمی‌کند (`ON DELETE SET NULL` در `backend/schema.sql`).
2. **ردیابی سازنده و تسویه‌کننده:**
   - `created_by`: مشخص می‌کند کدام کاربر رزرو، سفارش، مراسم، هزینه، چک یا تراکنش انبار را ثبت کرده است.
   - `settled_by`: مشخص می‌کند کدام کاربر فاکتور را تسویه و دریافت وجه را تأیید کرده است.
   - `updated_by`: مشخص می‌کند کدام مدیر آخرین بار `settings` را تغییر داده است.
   - `actor_user_id`: عامل انجام هر رویداد حساس در `audit_logs`.
3. **قواعد دسترسی سطح رکورد (Record-level Ownership):**
   - `RECEPTION` مجاز است **فقط سفارش‌های تسویه‌نشده‌ای را که در همان روز جاری** ثبت شده‌اند ویرایش/لغو کند (و ترجیحاً همان‌هایی که خودش با `created_by = req.user.id` ثبت کرده، یا با ثبت یادداشت دلیل در شیفت).
   - تغییر، ابطال یا اصلاح رکوردهای **تسویه‌شده (`is_settled = TRUE` / `invoices.status = 'paid'`)** یا رکوردهای روزهای قبل منحصراً در اختیار **`ADMIN`** است.
   - هر کاربر (`ADMIN` یا `RECEPTION`) فقط مجاز به تغییر رمز عبور حساب **خودش** (`user.id === req.user.id`) است؛ بازنشانی رمز کاربران دیگر منحصراً در اختیار `ADMIN` است.
4. **محدودیت مالکیت در `audit_logs` و `inventory_transactions`:** هیچ کاربری (حتی `ADMIN`) مالک ویرایش یا حذف لاگ‌های حسابرسی و تراکنش‌های ثبت‌شده انبار نیست؛ هر اصلاح انبار فقط با ثبت یک تراکنش جدید از نوع `adjustment` انجام می‌شود.

---

## ۵. کنترل دسترسی در Backend

پنهان کردن دکمه یا لینک در رابط کاربری فقط برای بهبود تجربه کاربری است و **معیار امنیت نیست**. تمام مجوزها باید در سمت سرور (Node.js / Express) به‌صورت چندلایه اعمال شوند:

1. **لایه ۱ — احراز هویت (`requireAuth`):**
   - خواندن توکن **JWT** از **HTTP-only Cookie** (با فلگ‌های `HttpOnly`, `SameSite=Lax`, `Secure` در HTTPS).
   - بررسی امضا، انقضا (`exp`)، فعال بودن کاربر در دیتابیس (`is_active = TRUE`) و تطابق نسخه نشست/نقش (تا تغییر نقش یا غیرفعال‌سازی فوراً اعمال شود).
   - در صورت نبود یا نامعتبر بودن توکن ← **`HTTP 401 Unauthorized`**.
2. **لایه ۲ — کنترل نقش و مجوز (`requirePermission` / `requireRole`):**
   - هر Route دقیقاً مجوز مورد نیاز خود را اعلام می‌کند (مثلاً `pricing:update`، `users:manage`، `invoices:delete`).
   - اگر نقش کاربر مجوز لازم را نداشت ← **`HTTP 403 Forbidden`** و ثبت رویداد `ACCESS_DENIED` در `audit_logs`.
3. **لایه ۳ — اعتبارسنجی دامنه و مالکیت (Service Layer):**
   - بررسی وضعیت مجاز چرخه‌ها (مثلاً سوئیت در وضعیت `occupied` قابل رزرو مجدد نیست).
   - جلوگیری از Mass Assignment: فیلدهایی مانند `role`, `is_active`, `total_price`, `created_by`, `settled_by` هیچ‌گاه مستقیم از `req.body` پذیرفته نمی‌شوند و فقط سمت سرور تعیین/محاسبه می‌گردند.
   - محاسبه مجدد تمام قیمت‌ها، تخفیف فرهنگی و دستی روی سرور (مبالغ `BIGINT` به تومان).
4. **لایه ۴ — قیدهای پایگاه داده (PostgreSQL):**
   - `EXCLUDE USING gist` برای جلوگیری از رزرو دوبل سوئیت و سالن (`409 Conflict`).
   - `CHECK` constraintها برای جلوگیری از موجودی منفی انبار، مبالغ منفی و مغایرت جمع فاکتور.

---

## ۶. اصل Default Deny (عدم دسترسی پیش‌فرض)

بر اساس اصل **Default Deny** (هر چیزی که صراحتاً مجاز نشده، ممنوع است):

- تمام مسیرهای `/api/*` و صفحات داخلی پنل **به‌طور پیش‌فرض نیازمند احراز هویت و مجوز صریح** هستند؛ تنها مسیرهای فهرست سفید (Whitelist) مثل `POST /api/auth/login` و `POST /api/auth/forgot-password` عمومی‌اند.
- اگر یک Endpoint جدید ایجاد شود و سهواً مجوز آن در جدول سیاست‌ها تعریف نشده باشد، میان‌افزار به‌طور خودکار دسترسی را رد کرده و `403 Forbidden` برمی‌گرداند.
- اگر نقشی ناشناخته یا `undefined` در توکن باشد، هیچ مجوزی دریافت نمی‌کند.

### الگوی نمونه پیاده‌سازی در Express (Node.js)

```js
const ROLE_PERMISSIONS = {
  ADMIN: new Set([
    'dashboard:read', 'dashboard:profit', 'cashbox:close',
    'suites:read', 'suites:reserve', 'suites:settle', 'suites:clean',
    'reservations:read', 'reservations:write', 'reservations:cancel',
    'foods:read', 'foods:order', 'foods:manage',
    'ceremonies:read', 'ceremonies:write', 'ceremonies:delete',
    'catering:read', 'catering:order', 'catering:menu:manage',
    'invoices:read', 'invoices:settle', 'invoices:delete',
    'cheques:read', 'cheques:update',
    'costs:read', 'costs:create', 'costs:update', 'costs:delete',
    'inventory:read', 'inventory:consume', 'inventory:manage',
    'reports:daily', 'reports:monthly', 'reports:delete',
    'settings:manage', 'users:manage', 'audit:read'
  ]),
  RECEPTION: new Set([
    'dashboard:read',
    'suites:read', 'suites:reserve', 'suites:settle', 'suites:clean',
    'reservations:read', 'reservations:write',
    'foods:read', 'foods:order',
    'ceremonies:read', 'ceremonies:write',
    'catering:read', 'catering:order',
    'invoices:read', 'invoices:settle',
    'cheques:read',
    'costs:read', 'costs:create',
    'inventory:read', 'inventory:consume',
    'reports:daily'
  ])
};

// Default Deny: اگر مجوز یا نقش در لیست صریح نباشد، دسترسی مسدود است.
export function requirePermission(permission) {
  return (req, res, next) => {
    const role = req.user?.role;
    const perms = ROLE_PERMISSIONS[role];
    if (!perms || !perms.has(permission)) {
      return res.status(403).json({ error: 'دسترسی غیرمجاز' });
    }
    next();
  };
}
```

---

## ۷. ثبت لاگ حسابرسی (Audit Log)

تمام عملیات حساس در جدول `audit_logs` (تعریف‌شده در `backend/schema.sql`) با سیاست **فقط‌افزودنی (Append-only)** ثبت می‌شوند:

### ۷.۱ فیلدهای کلیدی هر رکورد لاگ

`actor_user_id`، `action`، `entity_type`، `entity_id`، `before_json`، `after_json`، `ip_address`، `user_agent`، `created_at`.

### ۷.۲ رویدادهای اجباری جهت ثبت

| دسته | کد عملیات (`action`) |
|---|---|
| احراز هویت | `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_LOGOUT`, `AUTH_PASSWORD_RESET` |
| دسترسی | `ACCESS_DENIED` (تلاش برای ورود به مسیرهای غیرمجاز مثل تنظیمات یا مدیریت کاربران) |
| کاربران و نقش‌ها | `USER_CREATED`, `USER_UPDATED`, `USER_ROLE_CHANGED`, `USER_DEACTIVATED`, `USER_PASSWORD_CHANGED` |
| اقامت و مراسم | `RESERVATION_CREATED`, `RESERVATION_CANCELLED`, `SUITE_CLEANING_FINISHED`, `CEREMONY_CREATED`, `CEREMONY_UPDATED`, `CEREMONY_DELETED` |
| مالی و فاکتور | `INVOICE_SETTLED`, `INVOICE_DELETED`, `CASHBOX_CLOSED`, `CHEQUE_STATUS_CHANGED`, `MANUAL_DISCOUNT_APPLIED` |
| تنظیمات و انبار | `PRICING_UPDATED`, `COST_CREATED`, `COST_UPDATED`, `COST_DELETED`, `INVENTORY_ITEM_UPDATED`, `INVENTORY_CONSUMED` |
| گزارش‌ها | `REPORT_DAY_CLEARED`, `REPORT_ARCHIVE_CLEARED` |

> **قانون حریم خصوصی و امنیت لاگ:** مقادیر `password`, `password_hash`, توکن JWT، و کوکی‌ها **هرگز** نباید در `before_json` یا `after_json` ذخیره شوند.

---

## ۸. جلوگیری از حذف آخرین مدیر اصلی

برای اینکه سامانه هرگز بدون مدیر (`ADMIN`) باقی نماند و دچار قفل مدیریتی (Lockout) نشود، قواعد زیر هم در منطق بک‌اند و هم درون تراکنش PostgreSQL اعمال می‌شوند:

1. **ممنوعیت حذف، غیرفعال‌سازی یا تنزل نقش آخرین `ADMIN` فعال:**
   - هر عملیات `DELETE /api/users/:id`، تغییر `is_active = FALSE` یا تغییر نقش `ADMIN → RECEPTION` باید داخل یک تراکنش اجرا شود.
   - ابتدا ردیف‌های مدیران فعال با `SELECT id FROM users WHERE role = 'ADMIN' AND is_active = TRUE FOR UPDATE` قفل می‌شوند (جلوگیری از Race Condition زمانی که دو مدیر هم‌زمان سعی در حذف یکدیگر دارند).
   - اگر تعداد مدیران فعال `<= 1` باشد و هدف همان مدیر است، تراکنش `ROLLBACK` شده و پاسخ **`HTTP 409 Conflict`** با پیام «امکان حذف یا تنزل نقش آخرین مدیر فعال وجود ندارد.» برمی‌گردد.
2. **ممنوعیت خودحذفی مدیر جاری:** مدیر نمی‌تواند حساب فعال خودش را از طریق همان نشست حذف یا غیرفعال کند.
3. **حذف نرم به‌جای حذف فیزیکی:** برای حفظ `audit_logs` و کلیدهای خارجی (`created_by`, `settled_by`)، کاربران به‌جای `DELETE` فیزیکی با `is_active = FALSE` غیرفعال می‌شوند.

```sql
-- الگوی بررسی امن درون تراکنش تغییر نقش / غیرفعال‌سازی
BEGIN;

SELECT id
FROM users
WHERE role = 'ADMIN' AND is_active = TRUE
FOR UPDATE;

-- اگر تعداد سطرهای برگردانده‌شده <= 1 و کاربر هدف همان مدیر است:
-- ROLLBACK و بازگرداندن HTTP 409 Conflict
-- در غیر این صورت:
UPDATE users SET is_active = FALSE WHERE id = $1;

COMMIT;
```

---

## ۹. سناریوی اضافه کردن کاربر جدید و تغییر نقش

```mermaid
sequenceDiagram
    autonumber
    actor Admin as "مدیر (ADMIN)"
    participant API as "Backend API (Node.js)"
    participant Auth as "bcrypt & JWT Middleware"
    participant DB as "PostgreSQL (users / audit_logs)"

    Admin->>API: POST /api/users (username, full_name, temp_password, role='RECEPTION')
    API->>Auth: requireAuth + requirePermission('users:manage')
    Auth-->>API: تأیید نقش ADMIN
    API->>API: اعتبارسنجی ورودی (نام کاربری یکتا، قدرت رمز، نقش مجاز)
    API->>Auth: هش کردن رمز با bcrypt (cost >= 10)
    Auth-->>API: password_hash
    API->>DB: INSERT INTO users (...) + INSERT INTO audit_logs ('USER_CREATED')
    DB-->>API: کاربر جدید ثبت شد
    API-->>Admin: 201 Created (بدون برگرداندن password_hash)

    Note over Admin,DB: سناریوی تغییر نقش (مثلاً RECEPTION -> ADMIN یا برعکس)
    Admin->>API: PATCH /api/users/:id/role (new_role)
    API->>Auth: requireAuth + requirePermission('users:manage')
    Auth-->>API: تأیید نقش ADMIN
    API->>DB: BEGIN + SELECT مدیران فعال FOR UPDATE
    alt تنزل نقش آخرین مدیر فعال
        DB-->>API: تعداد مدیران فعال = 1
        API->>DB: ROLLBACK
        API-->>Admin: 409 Conflict (امکان تنزل آخرین مدیر وجود ندارد)
    else تغییر نقش مجاز است
        API->>DB: UPDATE users SET role = new_role + INSERT INTO audit_logs ('USER_ROLE_CHANGED')
        API->>DB: COMMIT
        API->>Auth: ابطال نشست/توکن قبلی کاربر هدف (مجبور به ورود مجدد)
        API-->>Admin: 200 OK (نقش با موفقیت به‌روزرسانی شد)
    end
```

### گام‌های اجرایی سناریو

1. **افزودن کاربر جدید (`POST /api/users`):**
   - فقط کاربر با نقش `ADMIN` و مجوز `users:manage` می‌تواند کاربر بسازد.
   - رمز عبور اولیه با سیاست پیچیدگی اعتبارسنجی و با `bcrypt` هش می‌شود (هیچ رمز متنی ذخیره یا در لاگ/پاسخ API برگردانده نمی‌شود).
   - کاربر به‌طور پیش‌فرض با نقش کمترین دسترسی (`RECEPTION`) ایجاد می‌شود مگر مدیر صراحتاً `ADMIN` انتخاب کند.
   - رویداد `USER_CREATED` در `audit_logs` ثبت می‌شود.
2. **تغییر نقش کاربر (`PATCH /api/users/:id/role`):**
   - اگر تغییر از `ADMIN` به `RECEPTION` باشد، قید بخش ۸ (حفظ حداقل یک مدیر فعال با `FOR UPDATE`) بررسی می‌شود.
   - پس از ثبت موفق در دیتابیس، توکن/نشست فعال کاربر هدف نامعتبر می‌شود تا مجبور به ورود مجدد با مجوزهای جدید شود.
   - رویداد `USER_ROLE_CHANGED` با ثبت نقش قبلی و جدید در `before_json` / `after_json` داخل `audit_logs` ذخیره می‌گردد.
