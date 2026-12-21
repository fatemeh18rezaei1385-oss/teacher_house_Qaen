# مستندات رابط برنامه‌نویسی کاربردی (`API-DOCUMENTATION.md`)

## سامانه مدیریت خانه معلم قائن (`khane-moallem`)

| عنوان | مقدار |
|---|---|
| **نام پروژه** | سامانه مدیریت خانه معلم قائن (مرکز آموزشی رفاهی فرهنگیان قائن) |
| **دانشجو** | فاطمه رضایی (شماره دانشجویی: `4051180013`) |
| **استاد** | آقای بنایی |
| **Base URL (محیط توسعه)** | `http://localhost:3000/api` |
| **فرمت تبادل داده** | `application/json; charset=utf-8` |
| **واحد تمام مبالغ** | عدد صحیح به **تومان** (`BIGINT`) |
| **احراز هویت** | **JWT** داخل کوکی امن `HttpOnly` (`km_token`) یا هدر `Authorization: Bearer <token>` |
| **تقویم و زمان** | تاریخ‌های عملیاتی شمسی (`YYYY/MM/DD`)، مهرهای زمانی `ISO-8601 UTC` |
| **اسناد مرتبط** | [`SRS.md`](SRS.md)، [`role-permission-matrix.md`](role-permission-matrix.md)، [`DATABASE-DESIGN.md`](../DATABASE-DESIGN.md)، [`backend/schema.sql`](../backend/schema.sql) |

---

## ۰. قراردادهای عمومی و فرمت استاندارد خطاها

### ۰.۱ فرمت استاندارد خطا

تمام پاسخ‌های خطا در سراسر API از ساختار یکسان زیر پیروی می‌کنند:

```json
{
  "error": "VALIDATION_ERROR",
  "statusCode": 400,
  "message": "تاریخ خروج نباید قبل از تاریخ ورود باشد."
}
```

### ۰.۲ راهنمای کدهای وضعیت HTTP

| کد | نام / مقدار `error` | معنی |
|---:|---|---|
| `200` | — | درخواست با موفقیت انجام شد. |
| `201` | — | منبع جدید با موفقیت ایجاد شد. |
| `400` | `BAD_REQUEST` / `VALIDATION_ERROR` | پارامتر ورودی، فرمت تاریخ شمسی، شماره تماس یا مقدار عددی نامعتبر است. |
| `401` | `UNAUTHORIZED` | کاربر احراز هویت نشده، نشست منقضی شده یا نام کاربری/رمز عبور اشتباه است. |
| `403` | `FORBIDDEN` | نقش کاربر (`RECEPTION` یا `ADMIN`) مجوز انجام این عملیات را ندارد (اصل Default Deny). |
| `404` | `NOT_FOUND` | رکورد درخواستی یافت نشد. |
| `409` | `CONFLICT` | تداخل زمانی رزرو سوئیت/سالن (`EXCLUDE constraint`) یا نقض قاعده وضعیت (مثلاً آخرین مدیر فعال). |
| `500` | `INTERNAL_SERVER_ERROR` | خطای پیش‌بینی‌نشده سمت سرور. |

### ۰.۳ نمونه پاسخ خطای استاندارد

```json
{
  "error": "FORBIDDEN",
  "statusCode": 403,
  "message": "شما مجوز دسترسی به تنظیمات قیمت‌ها را ندارید."
}
```

---

## ۱. احراز هویت (`/api/auth`)

### ۱.۱ ورود به سامانه (`login`)

- **Method:** `POST`
- **Endpoint:** `/api/auth/login`
- **کارکرد:** اعتبارسنجی نام کاربری و رمز عبور با `bcrypt`، صدور JWT داخل کوکی `HttpOnly` و ثبت لاگ ورود.
- **سطح دسترسی:** عمومی (`Public`) — دارای Rate Limit (مثلاً ۵ تلاش در دقیقه).
- **ورودی‌ها:**
  - `Path`: ندارد | `Query`: ندارد
  - `Body`: `username` (رشته، الزامی)، `password` (رشته، الزامی)، `rememberMe` (بولین، اختیاری)
- **نمونه Request:**
```json
{
  "username": "rezaei1385",
  "password": "<YOUR_PASSWORD>",
  "rememberMe": true
}
```
- **نمونه Response (`200`):**
```json
{
  "user": {
    "id": "b1f2c3d4-0000-4000-8000-000000000001",
    "username": "rezaei1385",
    "fullName": "فاطمه رضایی",
    "role": "ADMIN"
  },
  "expiresIn": 28800
}
```
- **کدهای وضعیت:** `200` ورود موفق \| `400` فیلد خالی/نامعتبر \| `401` نام کاربری یا رمز اشتباه \| `500` خطای سرور.

---

### ۱.۲ خروج از سامانه (`logout`)

- **Method:** `POST`
- **Endpoint:** `/api/auth/logout`
- **کارکرد:** پاک‌سازی کوکی نشست (`km_token`) و ثبت رویداد `AUTH_LOGOUT` در `audit_logs`.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: ندارد \| `Query`: ندارد \| `Body`: ندارد
- **نمونه Request:** `{}`
- **نمونه Response (`200`):**
```json
{
  "message": "خروج با موفقیت انجام شد."
}
```
- **کدهای وضعیت:** `200` خروج موفق \| `401` نشست نامعتبر \| `500` خطای سرور.

---

### ۱.۳ دریافت اطلاعات کاربر جاری (`me`)

- **Method:** `GET`
- **Endpoint:** `/api/auth/me`
- **کارکرد:** بررسی اعتبار نشست جاری و بازگرداندن مشخصات و نقش کاربر لاگین‌شده.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: ندارد \| `Query`: ندارد \| `Body`: ندارد
- **نمونه Request:** `GET /api/auth/me`
- **نمونه Response (`200`):**
```json
{
  "id": "b1f2c3d4-0000-4000-8000-000000000001",
  "username": "rezaei1385",
  "fullName": "فاطمه رضایی",
  "role": "ADMIN",
  "isActive": true,
  "lastLoginAt": "2026-12-21T08:30:00.000Z"
}
```
- **کدهای وضعیت:** `200` موفق \| `401` توکن منقضی/نامعتبر \| `403` حساب غیرفعال \| `500` خطای سرور.

---

## ۲. سوئیت‌ها (`/api/suites`)

### ۲.۱ لیست ۱۳ سوئیت (`list`)

- **Method:** `GET`
- **Endpoint:** `/api/suites`
- **کارکرد:** دریافت لیست تمام ۱۳ سوئیت همراه با وضعیت لحظه‌ای و در صورت اشغال/نظافت، خلاصه رزرو مرتبط.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:**
  - `Query` (اختیاری): `status` (`empty` \| `occupied` \| `cleaning`)، `beds` (`2` \| `3` \| `4`)، `bathLocation` (`inside` \| `outside`)
- **نمونه Request:** `GET /api/suites?status=empty`
- **نمونه Response (`200`):**
```json
{
  "items": [
    {
      "id": 4,
      "name": "سوئیت ۴",
      "beds": 2,
      "bathLocation": "outside",
      "category": "اقتصادی",
      "isVip": false,
      "status": "empty",
      "freeRate": 800000,
      "culturalRate": 600000,
      "activeReservation": null
    }
  ],
  "total": 1
}
```
- **کدهای وضعیت:** `200` موفق \| `400` مقدار فیلتر نامعتبر \| `401` عدم احراز هویت \| `403` عدم دسترسی \| `500` خطای سرور.

---

### ۲.۲ دریافت جزئیات یک سوئیت (`get`)

- **Method:** `GET`
- **Endpoint:** `/api/suites/:id`
- **کارکرد:** دریافت اطلاعات کامل یک سوئیت خاص و رزرو فعال/در حال نظافت آن.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: `id` (عدد صحیح `1..13`)
- **نمونه Request:** `GET /api/suites/4`
- **نمونه Response (`200`):**
```json
{
  "id": 4,
  "name": "سوئیت ۴",
  "beds": 2,
  "bathLocation": "outside",
  "category": "اقتصادی",
  "description": "ارزان‌ترین سوئیت",
  "isVip": false,
  "status": "occupied",
  "freeRate": 800000,
  "culturalRate": 600000,
  "activeReservation": {
    "id": "r-101",
    "customerName": "علی محمدی",
    "phone": "09151234567",
    "checkInJalali": "1405/09/30",
    "checkOutJalali": "1405/10/01",
    "totalPrice": 600000
  }
}
```
- **کدهای وضعیت:** `200` موفق \| `400` شناسه نامعتبر \| `401` \| `403` \| `404` سوئیت یافت نشد \| `500`.

---

### ۲.۳ تغییر وضعیت سوئیت (`update status`)

- **Method:** `PUT`
- **Endpoint:** `/api/suites/:id/status`
- **کارکرد:** تغییر دستی وضعیت سوئیت با رعایت چرخه مجاز (`empty → occupied → cleaning → empty`).
- **سطح دسترسی:** `ADMIN` (برای بازنشانی دستی)؛ `RECEPTION` صرفاً از طریق اندپوینت‌های رزرو، تسویه و `end-cleaning`.
- **ورودی‌ها:**
  - `Path`: `id` (`1..13`)
  - `Body`: `status` (`empty` \| `occupied` \| `cleaning`)، `reason` (رشته، اختیاری)
- **نمونه Request:**
```json
{
  "status": "cleaning",
  "reason": "آماده‌سازی پس از خروج مهمان"
}
```
- **نمونه Response (`200`):**
```json
{
  "id": 4,
  "status": "cleaning",
  "updatedAt": "2026-12-21T10:15:00.000Z"
}
```
- **کدهای وضعیت:** `200` موفق \| `400` وضعیت نامعتبر \| `401` \| `403` \| `404` سوئیت یافت نشد \| `409` انتقال وضعیت غیرمجاز \| `500`.

---

### ۲.۴ پایان نظافت سوئیت (`end-cleaning`)

- **Method:** `POST`
- **Endpoint:** `/api/suites/:id/end-cleaning`
- **کارکرد:** تأیید پایان نظافت و تغییر وضعیت سوئیت از `cleaning` به `empty` همراه با ثبت `cleaned_at` و لاگ حسابرسی.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: `id` (`1..13`) \| `Body`: ندارد
- **نمونه Request:** `POST /api/suites/4/end-cleaning`
- **نمونه Response (`200`):**
```json
{
  "id": 4,
  "name": "سوئیت ۴",
  "status": "empty",
  "cleanedAt": "2026-12-21T11:00:00.000Z",
  "message": "سوئیت ۴ آماده تحویل شد."
}
```
- **کدهای وضعیت:** `200` موفق \| `400` شناسه نامعتبر \| `401` \| `403` \| `404` سوئیت یافت نشد \| `409` سوئیت در وضعیت `cleaning` نیست \| `500`.

---

## ۳. رزروها (`/api/reservations`)

### ۳.۱ لیست رزروها (`list`)

- **Method:** `GET`
- **Endpoint:** `/api/reservations`
- **کارکرد:** دریافت لیست رزروهای سوئیت با فیلتر وضعیت، سوئیت، تاریخ و جستجوی مشتری.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:**
  - `Query` (اختیاری): `suiteId`، `status` (`active` \| `checked_out` \| `settled` \| `cancelled`)، `q` (نام/تلفن)، `fromDate` (شمسی)، `toDate` (شمسی)، `page`، `limit`
- **نمونه Request:** `GET /api/reservations?status=active&page=1&limit=20`
- **نمونه Response (`200`):**
```json
{
  "items": [
    {
      "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "suiteId": 4,
      "suiteName": "سوئیت ۴",
      "customerName": "علی محمدی",
      "phone": "09151234567",
      "isCultural": true,
      "checkInJalali": "1405/09/30",
      "checkOutJalali": "1405/10/01",
      "nights": 1,
      "basePrice": 800000,
      "culturalDiscount": 200000,
      "manualDiscountPercent": 0,
      "manualDiscountAmount": 0,
      "totalPrice": 600000,
      "status": "active"
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `500`.

---

### ۳.۲ ثبت رزرو جدید (`create`)

- **Method:** `POST`
- **Endpoint:** `/api/reservations`
- **کارکرد:** ثبت رزرو سوئیت با محاسبه قطعی سمت سرور (تخفیف فرهنگی ۲۰۰,۰۰۰ تومان/شب + تخفیف دستی درصدی) و جلوگیری از تداخل با `EXCLUDE USING gist`.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:**
  - `Body`: `suiteId`, `customerName`, `phone`, `checkInJalali`, `checkOutJalali`, `checkInTime` (اختیاری)، `checkOutTime` (اختیاری)، `isCultural` (بولین)، `manualDiscountPercent` (`0..100`)، `notes` (اختیاری)
- **نمونه Request:**
```json
{
  "suiteId": 4,
  "customerName": "علی محمدی",
  "phone": "09151234567",
  "checkInJalali": "1405/09/30",
  "checkOutJalali": "1405/10/01",
  "checkInTime": "14:00",
  "checkOutTime": "12:00",
  "isCultural": true,
  "manualDiscountPercent": 0
}
```
- **نمونه Response (`201`):**
```json
{
  "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "suiteId": 4,
  "nights": 1,
  "basePrice": 800000,
  "culturalDiscount": 200000,
  "manualDiscountAmount": 0,
  "totalPrice": 600000,
  "status": "active",
  "createdAt": "2026-12-21T09:00:00.000Z"
}
```
- **کدهای وضعیت:** `201` ثبت موفق \| `400` تاریخ/تلفن/درصد نامعتبر \| `401` \| `403` \| `404` سوئیت یافت نشد \| `409` تداخل تاریخ یا سوئیت اشغال/در حال نظافت \| `500`.

---

### ۳.۳ جزئیات یک رزرو (`get`)

- **Method:** `GET`
- **Endpoint:** `/api/reservations/:id`
- **کارکرد:** دریافت جزئیات کامل یک رزرو به‌همراه سفارش‌های غذا و نوشیدنی متصل به آن.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: `id` (`UUID`)
- **نمونه Request:** `GET /api/reservations/a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11`
- **نمونه Response (`200`):**
```json
{
  "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "suiteId": 4,
  "customerName": "علی محمدی",
  "phone": "09151234567",
  "nights": 1,
  "totalPrice": 600000,
  "status": "active",
  "foodOrders": [],
  "cateringOrders": []
}
```
- **کدهای وضعیت:** `200` \| `400` UUID نامعتبر \| `401` \| `403` \| `404` رزرو یافت نشد \| `500`.

---

### ۳.۴ ویرایش رزرو (`update`)

- **Method:** `PUT`
- **Endpoint:** `/api/reservations/:id`
- **کارکرد:** ویرایش اطلاعات رزرو باز (تاریخ، مهمان، وضعیت فرهنگی، تخفیف) با بازمحاسبه قیمت در سرور و بررسی مجدد تداخل.
- **سطح دسترسی:** `ADMIN` (کامل) \| `RECEPTION` (فقط رزروهای تسویه‌نشده).
- **ورودی‌ها:** `Path`: `id` (`UUID`) \| `Body`: فیلدهای قابل ویرایش (`customerName`, `phone`, `checkInJalali`, `checkOutJalali`, `isCultural`, `manualDiscountPercent`, `notes`)
- **نمونه Request:**
```json
{
  "checkOutJalali": "1405/10/02",
  "isCultural": true,
  "manualDiscountPercent": 0
}
```
- **نمونه Response (`200`):**
```json
{
  "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "nights": 2,
  "basePrice": 1600000,
  "culturalDiscount": 400000,
  "totalPrice": 1200000,
  "updatedAt": "2026-12-21T09:30:00.000Z"
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `409` تداخل تاریخ جدید \| `500`.

---

### ۳.۵ لغو / حذف رزرو (`delete`)

- **Method:** `DELETE`
- **Endpoint:** `/api/reservations/:id`
- **کارکرد:** لغو نرم رزرو (`status = 'cancelled'`)، ثبت دلیل لغو و آزادسازی ظرفیت سوئیت با حفظ تاریخچه.
- **سطح دسترسی:** `ADMIN` (رزروهای فعال) \| `RECEPTION` فقط رزروهای همان روز با ثبت دلیل.
- **ورودی‌ها:** `Path`: `id` (`UUID`) \| `Body`: `{ "reason": "انصراف مهمان" }`
- **نمونه Request:**
```json
{
  "reason": "انصراف تلفنی مهمان"
}
```
- **نمونه Response (`200`):**
```json
{
  "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "status": "cancelled",
  "cancelReason": "انصراف تلفنی مهمان"
}
```
- **کدهای وضعیت:** `200` \| `400` نبود دلیل لغو \| `401` \| `403` \| `404` \| `409` رزرو قبلاً تسویه شده است \| `500`.

---

### ۳.۶ ثبت ورود مهمان (`check-in`)

- **Method:** `POST`
- **Endpoint:** `/api/reservations/:id/check-in`
- **کارکرد:** ثبت ورود رسمی مهمان، فعال‌سازی رزرو (`active`) و تغییر وضعیت سوئیت به `occupied`.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: `id` (`UUID`) \| `Body`: `{ "checkInTime": "14:10" }` (اختیاری)
- **نمونه Request:** `{ "checkInTime": "14:10" }`
- **نمونه Response (`200`):**
```json
{
  "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "suiteId": 4,
  "status": "active",
  "suiteStatus": "occupied"
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `409` سوئیت در حال نظافت یا اشغال است \| `500`.

---

### ۳.۷ ثبت خروج مهمان (`check-out`)

- **Method:** `POST`
- **Endpoint:** `/api/reservations/:id/check-out`
- **کارکرد:** ثبت خروج مهمان (`checked_out`)، ثبت `checked_out_at` و تغییر وضعیت سوئیت به `cleaning`.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: `id` (`UUID`) \| `Body`: `{ "checkOutTime": "11:45" }` (اختیاری)
- **نمونه Request:** `{ "checkOutTime": "11:45" }`
- **نمونه Response (`200`):**
```json
{
  "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "status": "checked_out",
  "suiteStatus": "cleaning",
  "checkedOutAt": "2026-12-22T08:15:00.000Z"
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `409` رزرو در وضعیت `active` نیست \| `500`.

---

## ۴. غذاها (`/api/foods`)

### ۴.۱ لیست منوی غذا (`list`)

- **Method:** `GET`
- **Endpoint:** `/api/foods`
- **کارکرد:** دریافت منوی غذاهای فعال همراه با قیمت آزاد (تومان).
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query` (اختیاری): `includeInactive` (`true` \| `false`)
- **نمونه Request:** `GET /api/foods`
- **نمونه Response (`200`):**
```json
{
  "items": [
    { "id": "f1", "slug": "chelo-kabab", "name": "چلوکباب", "price": 600000, "isActive": true },
    { "id": "f2", "slug": "chelo-morgh", "name": "چلو مرغ", "price": 400000, "isActive": true },
    { "id": "f3", "slug": "joojeh-kabab", "name": "جوجه‌کباب", "price": 500000, "isActive": true },
    { "id": "f4", "slug": "vaziri", "name": "وزیری", "price": 700000, "isActive": true }
  ]
}
```
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `500`.

### ۴.۲ افزودن غذا (`create`)

- **Method:** `POST`
- **Endpoint:** `/api/foods`
- **کارکرد:** افزودن غذای جدید به منو.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Body`: `slug`, `name`, `price` (`BIGINT > 0`)
- **نمونه Request:** `{ "slug": "ghormeh-sabzi", "name": "قورمه سبزی", "price": 380000 }`
- **نمونه Response (`201`):** `{ "id": "f5", "slug": "ghormeh-sabzi", "name": "قورمه سبزی", "price": 380000, "isActive": true }`
- **کدهای وضعیت:** `201` \| `400` \| `401` \| `403` \| `409` نام یا slug تکراری \| `500`.

### ۴.۳ ویرایش غذا (`update`)

- **Method:** `PUT`
- **Endpoint:** `/api/foods/:id`
- **کارکرد:** تغییر نام، قیمت یا وضعیت فعال/غیرفعال یک غذا.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id` \| `Body`: `name`, `price`, `isActive`
- **نمونه Request:** `{ "price": 650000 }`
- **نمونه Response (`200`):** `{ "id": "f1", "name": "چلوکباب", "price": 650000, "isActive": true }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `500`.

### ۴.۴ حذف / غیرفعال‌سازی غذا (`delete`)

- **Method:** `DELETE`
- **Endpoint:** `/api/foods/:id`
- **کارکرد:** غیرفعال‌سازی غذا (`is_active = false`) جهت حفظ یکپارچگی سفارش‌های قبلی.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id`
- **نمونه Request:** `DELETE /api/foods/f5`
- **نمونه Response (`200`):** `{ "id": "f5", "isActive": false, "message": "غذا از منوی فعال حذف شد." }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `404` \| `500`.

---

## ۵. سفارش غذا (`/api/food-orders`)

### ۵.۱ ثبت سفارش غذا (`create`)

- **Method:** `POST`
- **Endpoint:** `/api/food-orders`
- **کارکرد:** ثبت سفارش غذا (متصل به رزرو یا مستقل) با اعمال تخفیف فرهنگی ۱۰٪ و تخفیف دستی در سرور.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Body`: `foodId`, `reservationId` (اختیاری), `customerName`, `phone`, `quantity` (`>= 1`), `isCultural`, `manualDiscountPercent` (`0..100`)
- **نمونه Request:**
```json
{
  "foodId": "f1",
  "reservationId": null,
  "customerName": "علی محمدی",
  "phone": "09151234567",
  "quantity": 2,
  "isCultural": true,
  "manualDiscountPercent": 0
}
```
- **نمونه Response (`201`):**
```json
{
  "id": "fo-101",
  "foodName": "چلوکباب",
  "quantity": 2,
  "basePrice": 1200000,
  "culturalDiscount": 120000,
  "manualDiscountAmount": 0,
  "totalPrice": 1080000,
  "isSettled": false
}
```
- **کدهای وضعیت:** `201` \| `400` \| `401` \| `403` \| `404` غذا یافت نشد \| `500`.

### ۵.۲ حذف سفارش غذا (`delete`)

- **Method:** `DELETE`
- **Endpoint:** `/api/food-orders/:id`
- **کارکرد:** حذف سفارش غذای تسویه‌نشده (سفارش‌های تسویه‌شده قابل حذف نیستند).
- **سطح دسترسی:** `ADMIN` \| `RECEPTION` (فقط سفارش‌های تسویه‌نشده همان روز)
- **ورودی‌ها:** `Path`: `id`
- **نمونه Request:** `DELETE /api/food-orders/fo-101`
- **نمونه Response (`200`):** `{ "id": "fo-101", "deleted": true, "message": "سفارش غذا حذف شد." }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `404` \| `409` سفارش قبلاً تسویه شده \| `500`.

---

## ۶. نوشیدنی‌ها و سفارش‌ها (`/api/catering-items` و `/api/catering-orders`)

### ۶.۱ لیست نوشیدنی‌ها (`catering_items — list`)

- **Method:** `GET` \| **Endpoint:** `/api/catering-items`
- **کارکرد:** دریافت منوی نوشیدنی و پذیرایی (نوشابه ۵۵,۰۰۰، آب معدنی ۴۰,۰۰۰ و آیتم‌های سفارشی).
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query` (اختیاری): `includeInactive`
- **نمونه Request:** `GET /api/catering-items`
- **نمونه Response (`200`):**
```json
{
  "items": [
    { "id": "c1", "slug": "drink-soda", "name": "نوشابه", "price": 55000, "isActive": true },
    { "id": "c2", "slug": "drink-water", "name": "آب معدنی", "price": 40000, "isActive": true }
  ]
}
```
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `500`.

### ۶.۲ افزودن آیتم نوشیدنی (`catering_items — create`)

- **Method:** `POST` \| **Endpoint:** `/api/catering-items`
- **کارکرد:** افزودن نوشیدنی/اقلام پذیرایی جدید به منو.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Body`: `slug`, `name`, `price` (`BIGINT > 0`)
- **نمونه Request:** `{ "slug": "drink-doogh", "name": "دوغ", "price": 45000 }`
- **نمونه Response (`201`):** `{ "id": "c3", "slug": "drink-doogh", "name": "دوغ", "price": 45000, "isActive": true }`
- **کدهای وضعیت:** `201` \| `400` \| `401` \| `403` \| `409` \| `500`.

### ۶.۳ ویرایش آیتم نوشیدنی (`catering_items — update`)

- **Method:** `PUT` \| **Endpoint:** `/api/catering-items/:id`
- **کارکرد:** ویرایش نام، قیمت یا وضعیت آیتم منو.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id` \| `Body`: `name`, `price`, `isActive`
- **نمونه Request:** `{ "price": 60000 }`
- **نمونه Response (`200`):** `{ "id": "c1", "name": "نوشابه", "price": 60000, "isActive": true }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `500`.

### ۶.۴ حذف آیتم نوشیدنی (`catering_items — delete`)

- **Method:** `DELETE` \| **Endpoint:** `/api/catering-items/:id`
- **کارکرد:** غیرفعال‌سازی آیتم از منوی نوشیدنی.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id`
- **نمونه Request:** `DELETE /api/catering-items/c3`
- **نمونه Response (`200`):** `{ "id": "c3", "isActive": false }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `404` \| `500`.

### ۶.۵ لیست سفارش‌های نوشیدنی (`catering_orders — list`)

- **Method:** `GET` \| **Endpoint:** `/api/catering-orders`
- **کارکرد:** دریافت سفارش‌های نوشیدنی (پیش‌فرض روز جاری).
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query`: `date` (شمسی)، `isSettled`
- **نمونه Request:** `GET /api/catering-orders?date=1405/09/30`
- **نمونه Response (`200`):** `{ "items": [ { "id": "co-1", "itemName": "نوشابه", "quantity": 1, "totalPrice": 55000 } ] }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `500`.

### ۶.۶ ثبت سفارش نوشیدنی (`catering_orders — create`)

- **Method:** `POST` \| **Endpoint:** `/api/catering-orders`
- **کارکرد:** ثبت سفارش نوشیدنی/پذیرایی (متصل به رزرو یا مستقل).
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Body`: `cateringItemId`, `reservationId` (اختیاری), `customerName`, `phone`, `quantity`, `isCultural`, `manualDiscountPercent`
- **نمونه Request:**
```json
{
  "cateringItemId": "c1",
  "customerName": "علی محمدی",
  "phone": "09151234567",
  "quantity": 1,
  "isCultural": false,
  "manualDiscountPercent": 0
}
```
- **نمونه Response (`201`):**
```json
{
  "id": "co-1",
  "itemName": "نوشابه",
  "unitPrice": 55000,
  "quantity": 1,
  "basePrice": 55000,
  "culturalDiscount": 0,
  "totalPrice": 55000
}
```
- **کدهای وضعیت:** `201` \| `400` \| `401` \| `403` \| `404` \| `500`.

### ۶.۷ حذف سفارش نوشیدنی (`catering_orders — delete`)

- **Method:** `DELETE` \| **Endpoint:** `/api/catering-orders/:id`
- **کارکرد:** حذف سفارش نوشیدنی تسویه‌نشده.
- **سطح دسترسی:** `ADMIN` \| `RECEPTION` (همان روز و تسویه‌نشده)
- **ورودی‌ها:** `Path`: `id`
- **نمونه Request:** `DELETE /api/catering-orders/co-1`
- **نمونه Response (`200`):** `{ "id": "co-1", "deleted": true }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `404` \| `409` تسویه‌شده \| `500`.

---

## ۷. مراسم (`/api/ceremonies`)

### ۷.۱ لیست مراسم‌ها (`list`)

- **Method:** `GET` \| **Endpoint:** `/api/ceremonies`
- **کارکرد:** دریافت لیست رزروهای سالن مراسم.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query`: `eventType` (`ceremony` \| `mourning` \| `meeting`), `date`, `status`
- **نمونه Request:** `GET /api/ceremonies?status=scheduled`
- **نمونه Response (`200`):**
```json
{
  "items": [
    {
      "id": "ce-1",
      "eventType": "ceremony",
      "eventLabel": "عقد / عروسی / شادی",
      "hasFood": true,
      "customerName": "رضا کریمی",
      "eventDateJalali": "1405/10/01",
      "startAt": "2026-12-22T14:30:00.000Z",
      "endAt": "2026-12-22T18:30:00.000Z",
      "guestsCount": 100,
      "totalPrice": 58500000,
      "status": "scheduled"
    }
  ]
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `500`.

### ۷.۲ ثبت مراسم (`create`)

- **Method:** `POST` \| **Endpoint:** `/api/ceremonies`
- **کارکرد:** ثبت مراسم با محاسبه خودکار قیمت (با غذا: ساعتی صفر + پذیرایی ۵۰k/نفر + غذا؛ بدون غذا: نرخ ساعتی + پذیرایی ۳۰k/نفر؛ فرهنگی ۱۰٪ روی کل) و کنترل تداخل `EXCLUDE`.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Body`: `eventType`, `hasFood`, `foods` (`[{ foodId, quantity }]`), `customerName`, `phone`, `eventDateJalali`, `startTime`, `durationHours`, `guestsCount`, `isCultural`, `manualDiscountPercent`
- **نمونه Request:**
```json
{
  "eventType": "ceremony",
  "hasFood": true,
  "foods": [{ "foodId": "f1", "quantity": 100 }],
  "customerName": "رضا کریمی",
  "phone": "09159876543",
  "eventDateJalali": "1405/10/01",
  "startTime": "18:00",
  "durationHours": 4,
  "guestsCount": 100,
  "isCultural": true,
  "manualDiscountPercent": 0
}
```
- **نمونه Response (`201`):**
```json
{
  "id": "ce-1",
  "hourlyCost": 0,
  "cateringCost": 5000000,
  "foodCost": 60000000,
  "basePrice": 65000000,
  "culturalDiscount": 6500000,
  "totalPrice": 58500000,
  "status": "scheduled"
}
```
- **کدهای وضعیت:** `201` \| `400` نبود غذا در حالت با غذا/مقدار نامعتبر \| `401` \| `403` \| `409` تداخل زمانی سالن \| `500`.

### ۷.۳ ویرایش مراسم (`update`)

- **Method:** `PUT` \| **Endpoint:** `/api/ceremonies/:id`
- **کارکرد:** ویرایش اطلاعات، غذاها یا زمان مراسم تسویه‌نشده با بررسی مجدد تداخل.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Path`: `id` \| `Body`: فیلدهای مراسم
- **نمونه Request:** `{ "guestsCount": 120 }`
- **نمونه Response (`200`):** `{ "id": "ce-1", "guestsCount": 120, "cateringCost": 6000000, "totalPrice": 59400000 }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `409` تداخل زمانی یا تسویه‌شده \| `500`.

### ۷.۴ حذف / لغو مراسم (`delete`)

- **Method:** `DELETE` \| **Endpoint:** `/api/ceremonies/:id`
- **کارکرد:** لغو نرم مراسم (`status = 'cancelled'`) و آزادسازی سالن.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id` \| `Body`: `{ "reason": "لغو توسط میزبان" }`
- **نمونه Request:** `{ "reason": "تغییر تاریخ توسط مشتری" }`
- **نمونه Response (`200`):** `{ "id": "ce-1", "status": "cancelled" }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `404` \| `409` \| `500`.

### ۷.۵ یادآوری مراسم امروز و فردا (`reminders`)

- **Method:** `GET` \| **Endpoint:** `/api/ceremonies/reminders`
- **کارکرد:** دریافت مراسم‌های امروز و فردا جهت نمایش بنر یادآوری در داشبورد.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query`: ندارد (بر اساس تاریخ روز `Asia/Tehran`)
- **نمونه Request:** `GET /api/ceremonies/reminders`
- **نمونه Response (`200`):**
```json
{
  "today": [],
  "tomorrow": [
    { "id": "ce-1", "eventLabel": "عقد / عروسی / شادی", "customerName": "رضا کریمی", "guestsCount": 100, "eventDateJalali": "1405/10/01" }
  ]
}
```
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `500`.

---

## ۸. هزینه‌ها (`/api/costs`)

### ۸.۱ لیست هزینه‌ها (`list`)

- **Method:** `GET` \| **Endpoint:** `/api/costs`
- **کارکرد:** دریافت لیست هزینه‌ها به‌همراه جمع کل بازه یا روز انتخابی.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query`: `date` (شمسی)، `costType`، `fromDate`، `toDate`
- **نمونه Request:** `GET /api/costs?date=1405/09/30`
- **نمونه Response (`200`):** `{ "items": [ { "id": "ct-1", "costType": "قبض برق", "description": "قبض آذر", "amount": 1500000, "costDateJalali": "1405/09/30" } ], "totalAmount": 1500000 }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `500`.

### ۸.۲ ثبت هزینه (`create`)

- **Method:** `POST` \| **Endpoint:** `/api/costs`
- **کارکرد:** ثبت هزینه جدید (تومان، `BIGINT`).
- **سطح دسترسی:** `ADMIN` \| `RECEPTION` (فقط هزینه روز جاری طبق سیاست)
- **ورودی‌ها:** `Body`: `costType`, `description`, `amount` (`> 0`), `costDateJalali`
- **نمونه Request:** `{ "costType": "قبض برق", "description": "قبض برق آذر", "amount": 1500000, "costDateJalali": "1405/09/30" }`
- **نمونه Response (`201`):** `{ "id": "ct-1", "costType": "قبض برق", "amount": 1500000, "costDateJalali": "1405/09/30" }`
- **کدهای وضعیت:** `201` \| `400` \| `401` \| `403` \| `500`.

### ۸.۳ ویرایش هزینه (`update`)

- **Method:** `PUT` \| **Endpoint:** `/api/costs/:id`
- **کارکرد:** اصلاح مشخصات یک هزینه ثبت‌شده.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id` \| `Body`: `costType`, `description`, `amount`, `costDateJalali`
- **نمونه Request:** `{ "amount": 1650000 }`
- **نمونه Response (`200`):** `{ "id": "ct-1", "amount": 1650000 }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `500`.

### ۸.۴ حذف هزینه (`delete`)

- **Method:** `DELETE` \| **Endpoint:** `/api/costs/:id`
- **کارکرد:** حذف نرم هزینه (`deleted_at = NOW()`) و ثبت در `audit_logs`.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id`
- **نمونه Request:** `DELETE /api/costs/ct-1`
- **نمونه Response (`200`):** `{ "id": "ct-1", "deleted": true }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `404` \| `500`.

---

## ۹. انبار (`/api/inventory`)

### ۹.۱ لیست کالاهای انبار (`list`)

- **Method:** `GET` \| **Endpoint:** `/api/inventory`
- **کارکرد:** دریافت موجودی کالاها و وضعیت هشدار کمبود (`stockQty <= minStock`).
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query`: `lowStockOnly` (`true` \| `false`)
- **نمونه Request:** `GET /api/inventory?lowStockOnly=true`
- **نمونه Response (`200`):** `{ "items": [ { "id": "inv-1", "name": "برنج", "unit": "کیسه", "stockQty": 2, "minStock": 2, "isLowStock": true } ] }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `500`.

### ۹.۲ افزودن کالا (`create`)

- **Method:** `POST` \| **Endpoint:** `/api/inventory`
- **کارکرد:** ثبت کالای جدید در انبار.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Body`: `name`, `unit`, `stockQty` (`>= 0`), `minStock` (`>= 0`)
- **نمونه Request:** `{ "name": "برنج", "unit": "کیسه", "stockQty": 10, "minStock": 2 }`
- **نمونه Response (`201`):** `{ "id": "inv-1", "name": "برنج", "unit": "کیسه", "stockQty": 10, "minStock": 2, "isLowStock": false }`
- **کدهای وضعیت:** `201` \| `400` \| `401` \| `403` \| `500`.

### ۹.۳ ویرایش کالا (`update`)

- **Method:** `PUT` \| **Endpoint:** `/api/inventory/:id`
- **کارکرد:** ویرایش نام، واحد، موجودی یا حد هشدار کالا (بدون تغییر در `inventory_transactions`).
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id` \| `Body`: `name`, `unit`, `stockQty`, `minStock`
- **نمونه Request:** `{ "stockQty": 12, "minStock": 3 }`
- **نمونه Response (`200`):** `{ "id": "inv-1", "stockQty": 12, "minStock": 3, "isLowStock": false }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `500`.

### ۹.۴ حذف کالا (`delete`)

- **Method:** `DELETE` \| **Endpoint:** `/api/inventory/:id`
- **کارکرد:** حذف/غیرفعال‌سازی کالا از انبار با حفظ تاریخچه مصرف.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`: `id`
- **نمونه Request:** `DELETE /api/inventory/inv-1`
- **نمونه Response (`200`):** `{ "id": "inv-1", "deleted": true }`
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `404` \| `500`.

### ۹.۵ دریافت و ثبت تراکنش‌های انبار (`transactions`)

- **دریافت تاریخچه:** `GET /api/inventory/transactions` (`Query`: `itemId`, `txType`, `date`) — دسترسی: `ADMIN`, `RECEPTION`
- **ثبت ورود/خروج/اصلاح:** `POST /api/inventory/transactions` — دسترسی: `ADMIN` (`in`/`out`/`adjustment`) \| `RECEPTION` (`out`)
- **ورودی‌ها (`POST Body`):** `itemId`, `txType` (`in` \| `out` \| `adjustment`), `quantity` (`> 0`), `txDateJalali`, `description`
- **نمونه Request:**
```json
{
  "itemId": "inv-1",
  "txType": "out",
  "quantity": 2,
  "txDateJalali": "1405/09/30",
  "description": "مصرف مراسم عروسی"
}
```
- **نمونه Response (`201`):**
```json
{
  "id": "tx-1",
  "itemId": "inv-1",
  "txType": "out",
  "quantity": 2,
  "newStockQty": 8,
  "isLowStock": false
}
```
- **کدهای وضعیت:** `200`/`201` \| `400` موجودی ناکافی (مقدار مصرف بیشتر از موجودی) \| `401` \| `403` \| `404` \| `500`.

---

## ۱۰. فاکتور و تسویه (`/api/invoices`)

### ۱۰.۱ جستجوی مشتریان دارای حساب باز (`search`)

- **Method:** `GET` \| **Endpoint:** `/api/invoices/search`
- **کارکرد:** جستجو بر اساس نام یا شماره تماس و بازگرداندن مشتریان دارای سوابق باز (سوئیت، غذا، مراسم، نوشیدنی).
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query`: `q` (الزامی)
- **نمونه Request:** `GET /api/invoices/search?q=09151234567`
- **نمونه Response (`200`):**
```json
{
  "items": [
    { "customerKey": "p:09151234567", "customerName": "علی محمدی", "phone": "09151234567", "recordsCount": 2, "totalAmount": 655000 }
  ]
}
```
- **کدهای وضعیت:** `200` \| `400` عبارت جستجو خالی \| `401` \| `403` \| `500`.

### ۱۰.۲ پیش‌نمایش فاکتور یکپارچه (`preview`)

- **Method:** `GET` \| **Endpoint:** `/api/invoices/preview`
- **کارکرد:** تجمیع اقلام باز چهار بخش (سوئیت + غذا + مراسم + نوشیدنی) برای یک مشتری بدون ثبت تسویه.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Query`: `customerKey` (مثلاً `p:09151234567`)
- **نمونه Request:** `GET /api/invoices/preview?customerKey=p:09151234567`
- **نمونه Response (`200`):**
```json
{
  "customerName": "علی محمدی",
  "phone": "09151234567",
  "isCultural": true,
  "items": [
    { "kind": "suite", "description": "سوئیت ۴ — ۱ شب", "unitPrice": 800000, "discountAmount": 200000, "totalPrice": 600000 },
    { "kind": "catering", "description": "نوشابه × ۱", "unitPrice": 55000, "discountAmount": 0, "totalPrice": 55000 }
  ],
  "baseAmount": 855000,
  "discountAmount": 200000,
  "totalAmount": 655000
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` حساب باز یافت نشد \| `500`.

### ۱۰.۳ تسویه کامل فاکتور (`settle`)

- **Method:** `POST` \| **Endpoint:** `/api/invoices/settle`
- **کارکرد:** ثبت فاکتور یکپارچه به‌صورت تراکنشی (`paid`)، ثبت چک (در صورت روش `cheque`)، انتقال سوئیت‌های متصل به `cleaning` و علامت‌گذاری سفارش‌ها به‌عنوان تسویه‌شده.
- **سطح دسترسی:** `ADMIN`, `RECEPTION`
- **ورودی‌ها:** `Body`: `customerKey`, `paymentMethod` (`cash` \| `card_to_card` \| `cheque` \| `gateway_demo`), `paymentNote` (اختیاری)، `cheque` (`{ chequeNumber, bankName, dueDateJalali, amount }` الزامی در روش چک)
- **نمونه Request:**
```json
{
  "customerKey": "p:09151234567",
  "paymentMethod": "cheque",
  "cheque": {
    "chequeNumber": "123456",
    "bankName": "بانک ملی",
    "dueDateJalali": "1405/10/02",
    "amount": 655000
  }
}
```
- **نمونه Response (`201`):**
```json
{
  "id": "inv-9001",
  "invoiceNumber": "INV-14050930-001",
  "status": "paid",
  "totalAmount": 655000,
  "paymentMethod": "cheque",
  "suitesMovedToCleaning": [4]
}
```
- **کدهای وضعیت:** `201` \| `400` اطلاعات چک ناقص/نامعتبر \| `401` \| `403` \| `404` حساب باز یافت نشد \| `500`.

### ۱۰.۴ لیست فاکتورهای تسویه‌شده (`paid`)

- **Method:** `GET` \| **Endpoint:** `/api/invoices/paid`
- **کارکرد:** دریافت آرشیو فاکتورهای تسویه‌شده با قابلیت فیلتر تاریخ شمسی و روش پرداخت.
- **سطح دسترسی:** `ADMIN`, `RECEPTION` (فقط خواندنی)
- **ورودی‌ها:** `Query`: `date` (شمسی)، `paymentMethod`
- **نمونه Request:** `GET /api/invoices/paid?date=1405/09/30`
- **نمونه Response (`200`):** `{ "items": [ { "id": "inv-9001", "invoiceNumber": "INV-14050930-001", "customerName": "علی محمدی", "totalAmount": 655000, "paymentMethod": "cheque", "status": "paid" } ], "totalRevenue": 655000 }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `500`.

---

## ۱۱. گزارش‌ها (`/api/reports`)

### ۱۱.۱ گزارش روزانه (`daily`)

- **Method:** `GET` \| **Endpoint:** `/api/reports/daily`
- **کارکرد:** دریافت خلاصه مالی و عملیاتی یک روز شامل فاکتورهای تسویه‌شده، مهمانان در حال اقامت، سوئیت‌های در حال نظافت، هزینه‌ها و سود خالص.
- **سطح دسترسی:** `ADMIN` (کامل) \| `RECEPTION` (بدون فیلد سود خالص)
- **ورودی‌ها:** `Query`: `date` (شمسی، پیش‌فرض امروز)
- **نمونه Request:** `GET /api/reports/daily?date=1405/09/30`
- **نمونه Response (`200`):**
```json
{
  "dateJalali": "1405/09/30",
  "revenue": 655000,
  "costs": 1500000,
  "netProfit": -845000,
  "settledGuestsCount": 1,
  "occupiedSuitesCount": 0,
  "cleaningSuitesCount": 1,
  "paidInvoices": [],
  "activeStays": [],
  "cleaningSuites": []
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `500`.

### ۱۱.۲ گزارش ماهانه (`monthly`)

- **Method:** `GET` \| **Endpoint:** `/api/reports/monthly`
- **کارکرد:** دریافت تجمیع ماهانه درآمد، هزینه‌ها، سود خالص و تفکیک درآمد به ازای هر بخش.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Query`: `year` (مثلاً `1405`), `month` (`1..12`)
- **نمونه Request:** `GET /api/reports/monthly?year=1405&month=9`
- **نمونه Response (`200`):**
```json
{
  "year": 1405,
  "month": 9,
  "totalRevenue": 85000000,
  "totalCosts": 22000000,
  "netProfit": 63000000,
  "breakdown": { "suite": 35000000, "food": 12000000, "ceremony": 36000000, "catering": 2000000 }
}
```
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `500`.

### ۱۱.۳ حذف گزارش یک روز یا فاکتور آرشیو (`delete`)

- **Method:** `DELETE` \| **Endpoint:** `/api/reports/daily`
- **کارکرد:** حذف نرم فاکتورهای تسویه‌شده یک تاریخ مشخص (یا حذف یک فاکتور خاص از آرشیو با `invoiceId`) همراه با ثبت در `audit_logs`.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Query`: `date` (شمسی، الزامی) یا `invoiceId` (اختیاری) \| `Body`: `{ "reason": "اصلاح اشتباه ثبتی" }`
- **نمونه Request:** `DELETE /api/reports/daily?date=1405/09/30`
- **نمونه Response (`200`):** `{ "dateJalali": "1405/09/30", "archivedRemovedCount": 1, "message": "گزارش روز موردنظر با موفقیت حذف نرم شد." }`
- **کدهای وضعیت:** `200` \| `400` \| `401` \| `403` \| `404` \| `500`.

---

## ۱۲. تنظیمات (`/api/settings`)

### ۱۲.۱ دریافت تنظیمات قیمت‌ها (`get`)

- **Method:** `GET` \| **Endpoint:** `/api/settings`
- **کارکرد:** دریافت نرخ‌های ۱۳ سوئیت، ۴ غذا، نوشیدنی‌ها، نرخ‌های ساعتی و سرانه سالن مراسم، تخفیف فرهنگی و بازه هشدار چک.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Path`/`Query`/`Body`: ندارد
- **نمونه Request:** `GET /api/settings`
- **نمونه Response (`200`):**
```json
{
  "suites": { "4": { "freeRate": 800000, "culturalRate": 600000 } },
  "foods": { "chelo-kabab": 600000, "chelo-morgh": 400000, "joojeh-kabab": 500000, "vaziri": 700000 },
  "cateringItems": { "drink-soda": 55000, "drink-water": 40000 },
  "hall": {
    "ceremonyHourlyRate": 2500000,
    "meetingHourlyRate": 1000000,
    "cateringWithFoodPerPerson": 50000,
    "cateringWithoutFoodPerPerson": 30000
  },
  "discounts": {
    "suiteCulturalPerNight": 200000,
    "foodCulturalPercent": 10,
    "ceremonyCulturalPercent": 10
  },
  "chequeAlertDays": 3
}
```
- **کدهای وضعیت:** `200` \| `401` \| `403` \| `500`.

### ۱۲.۲ به‌روزرسانی تنظیمات قیمت‌ها (`update`)

- **Method:** `PUT` \| **Endpoint:** `/api/settings`
- **کارکرد:** به‌روزرسانی اتمی نرخ‌های پایه (بدون تغییر روی فاکتورهای قبلی) همراه با افزایش نسخه `version` و ثبت `PRICING_UPDATED` در `audit_logs`.
- **سطح دسترسی:** `ADMIN`
- **ورودی‌ها:** `Body`: ساختار هم‌شکل با خروجی `GET /api/settings` (تمام مبالغ عدد صحیح مثبت به تومان)
- **نمونه Request:**
```json
{
  "hall": {
    "ceremonyHourlyRate": 2700000,
    "meetingHourlyRate": 1100000,
    "cateringWithFoodPerPerson": 55000,
    "cateringWithoutFoodPerPerson": 35000
  }
}
```
- **نمونه Response (`200`):**
```json
{
  "message": "تنظیمات با موفقیت ذخیره شد.",
  "version": 2,
  "updatedAt": "2026-12-21T13:00:00.000Z"
}
```
- **کدهای وضعیت:** `200` \| `400` قیمت غیرمثبت/نامعتبر \| `401` \| `403` \| `500`.
