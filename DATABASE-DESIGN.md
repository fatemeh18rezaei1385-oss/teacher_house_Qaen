# طراحی پایگاه داده (`DATABASE-DESIGN.md`)

## سامانه مدیریت خانه معلم قائن (`khane-moallem`)

| عنوان | مقدار |
|---|---|
| **نام پروژه** | سامانه مدیریت خانه معلم قائن (مرکز آموزشی رفاهی فرهنگیان قائن) |
| **دانشجو** | فاطمه رضایی (شماره دانشجویی: `4051180013`) |
| **استاد** | آقای بنایی |
| **پایگاه داده هدف** | **PostgreSQL 14+** (با افزونه‌های `pgcrypto` و `btree_gist`) |
| **واحد مبالغ** | تمامی مبالغ به **تومان** و از نوع **`BIGINT`** (نامنفی) |
| **زمان و تقویم** | `created_at` و `updated_at` از نوع `TIMESTAMPTZ` (ذخیره UTC)؛ تاریخ‌های شمسی با فرمت `YYYY/MM/DD` |
| **فایل DDL کامل** | [`backend/schema.sql`](backend/schema.sql) |
| **اسناد مرتبط** | [`docs/SRS.md`](docs/SRS.md)، [`docs/dashboard-specification.md`](docs/dashboard-specification.md)، [`docs/user-journey.md`](docs/user-journey.md) |

---

## ۱. اصول و قراردادهای کلی طراحی

1. **یکپارچگی مالی:** هیچ مبلغی با نوع اعشاری (`FLOAT`/`DOUBLE`) ذخیره نمی‌شود؛ تمام ستون‌های پولی به صورت **`BIGINT`** به **تومان** هستند و با قیدهای `CHECK` نامنفی بودن و تطابق فرمول (`total = GREATEST(base - discount, 0)`) تضمین می‌شوند.
2. **ستون‌های زمانی مشترک:** هر ۱۶ جدول دارای `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` و `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` هستند و از طریق تریگر مشترک `set_updated_at()` به‌صورت خودکار به‌روز می‌شوند.
3. **حفظ Snapshot قیمت:** هنگام ثبت رزرو، سفارش، مراسم یا صدور فاکتور، نام و قیمت واحد آن لحظه در جدول ذخیره می‌شود تا تغییرات آتی در `settings` روی سوابق و فاکتورهای قبلی اثر نگذارد.
4. **نگهداری تاریخچه:** رکوردهای مالی/اقامتی پس از تسویه حذف فیزیکی نمی‌شوند (Soft Delete / تغییر وضعیت به `settled` یا ثبت `invoice_id`).
5. **عدم نگهداری رمز متنی:** رمزهای عبور کاربران صرفاً به‌صورت هش‌شده با `bcrypt` در ستون `users.password_hash` ذخیره می‌شوند.

---

## ۲. نمودار روابط موجودیت‌ها (ERD — Mermaid)

```mermaid
erDiagram
    users ||--o{ reservations : "creates"
    users ||--o{ food_orders : "creates"
    users ||--o{ catering_orders : "creates"
    users ||--o{ ceremonies : "creates"
    users ||--o{ costs : "records"
    users ||--o{ inventory_transactions : "records"
    users ||--o{ invoices : "settles"
    users ||--o{ cheques : "records"
    users ||--o{ settings : "updates"
    users ||--o{ audit_logs : "acts"

    suites ||--o{ reservations : "booked_in"
    reservations ||--o{ food_orders : "has"
    reservations ||--o{ catering_orders : "has"

    foods ||--o{ food_orders : "ordered_as"
    catering_items ||--o{ catering_orders : "ordered_as"

    invoices ||--o{ invoice_items : "contains"
    invoices ||--o{ cheques : "paid_by"
    invoices ||--o{ reservations : "settles"
    invoices ||--o{ food_orders : "settles"
    invoices ||--o{ catering_orders : "settles"
    invoices ||--o{ ceremonies : "settles"

    inventory_items ||--o{ inventory_transactions : "tracks"

    users {
        uuid id PK
        varchar username UK
        text password_hash
        varchar full_name
        enum role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    suites {
        smallint id PK
        varchar name UK
        smallint beds
        enum bath_location
        boolean is_vip
        enum status
        bigint free_rate
        bigint cultural_rate
        timestamptz created_at
        timestamptz updated_at
    }
    reservations {
        uuid id PK
        smallint suite_id FK
        uuid invoice_id FK
        uuid created_by FK
        varchar customer_name
        varchar phone
        char check_in_jalali
        char check_out_jalali
        date check_in_gregorian
        date check_out_gregorian
        int nights
        bigint total_price
        enum status
        timestamptz created_at
        timestamptz updated_at
    }
    foods {
        uuid id PK
        varchar slug UK
        varchar name UK
        bigint price
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    food_orders {
        uuid id PK
        uuid food_id FK
        uuid reservation_id FK
        uuid invoice_id FK
        int quantity
        bigint total_price
        boolean is_settled
        timestamptz created_at
        timestamptz updated_at
    }
    catering_items {
        uuid id PK
        varchar slug UK
        varchar name
        bigint price
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    catering_orders {
        uuid id PK
        uuid catering_item_id FK
        uuid reservation_id FK
        uuid invoice_id FK
        int quantity
        bigint total_price
        boolean is_settled
        timestamptz created_at
        timestamptz updated_at
    }
    ceremonies {
        uuid id PK
        uuid invoice_id FK
        enum event_type
        boolean has_food
        timestamptz start_at
        timestamptz end_at
        int guests_count
        bigint total_price
        enum status
        timestamptz created_at
        timestamptz updated_at
    }
    costs {
        uuid id PK
        uuid created_by FK
        varchar cost_type
        text description
        bigint amount
        char cost_date_jalali
        timestamptz created_at
        timestamptz updated_at
    }
    inventory_items {
        uuid id PK
        varchar name
        varchar unit
        numeric stock_qty
        numeric min_stock
        timestamptz created_at
        timestamptz updated_at
    }
    inventory_transactions {
        uuid id PK
        uuid item_id FK
        uuid created_by FK
        enum tx_type
        numeric quantity
        char tx_date_jalali
        timestamptz created_at
        timestamptz updated_at
    }
    invoices {
        uuid id PK
        varchar invoice_number UK
        uuid settled_by FK
        varchar customer_name
        bigint base_amount
        bigint discount_amount
        bigint total_amount
        enum payment_method
        enum status
        timestamptz created_at
        timestamptz updated_at
    }
    invoice_items {
        uuid id PK
        uuid invoice_id FK
        enum kind
        bigint unit_price
        bigint discount_amount
        bigint total_price
        timestamptz created_at
        timestamptz updated_at
    }
    cheques {
        uuid id PK
        uuid invoice_id FK
        varchar cheque_number
        varchar bank_name
        date due_date_gregorian
        bigint amount
        enum status
        timestamptz created_at
        timestamptz updated_at
    }
    settings {
        uuid id PK
        varchar setting_key UK
        bigint amount_value
        numeric numeric_value
        int version
        timestamptz created_at
        timestamptz updated_at
    }
    audit_logs {
        uuid id PK
        uuid actor_user_id FK
        varchar action
        varchar entity_type
        varchar entity_id
        jsonb before_json
        jsonb after_json
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## ۳. شرح کامل ۱۶ جدول پایگاه داده

### ۳.۱ جدول `users` (کاربران سامانه)

- **هدف:** نگهداری حساب مدیر (`ADMIN`) و پذیرش (`RECEPTION`) با رمز عبور هش‌شده (`bcrypt`).
- **کلید اصلی (PK):** `id` (`UUID`)
- **کلید خارجی (FK):** ندارد.
- **ایندکس‌ها:** `idx_users_role_active (role, is_active)`
- **Constraintها:** `uq_users_username` روی `username`، `chk_users_username_nonempty` (`length(trim(username)) >= 3`).

| ستون | نوع داده | Nullable | پیش‌فرض | توضیح |
|---|---|:---:|---|---|
| `id` | `UUID` | خیر | `gen_random_uuid()` | کلید اصلی |
| `username` | `VARCHAR(64)` | خیر | — | نام کاربری یکتا |
| `password_hash` | `TEXT` | خیر | — | هش `bcrypt` رمز عبور (هرگز متن ساده ذخیره نمی‌شود) |
| `full_name` | `VARCHAR(120)` | خیر | — | نام و نام خانوادگی |
| `role` | `user_role` | خیر | `'RECEPTION'` | `ADMIN` یا `RECEPTION` |
| `is_active` | `BOOLEAN` | خیر | `TRUE` | فعال/غیرفعال بودن حساب |
| `last_login_at` | `TIMESTAMPTZ` | بله | — | زمان آخرین ورود |
| `created_at` | `TIMESTAMPTZ` | خیر | `NOW()` | زمان ایجاد |
| `updated_at` | `TIMESTAMPTZ` | خیر | `NOW()` | زمان آخرین تغییر |

---

### ۳.۲ جدول `suites` (۱۳ سوئیت اقامتی)

- **هدف:** نگهداری مشخصات ثابت، نرخ آزاد/فرهنگی و وضعیت جاری هر ۱۳ سوئیت.
- **کلید اصلی (PK):** `id` (`SMALLINT` بین ۱ تا ۱۳)
- **ایندکس‌ها:** `idx_suites_status (status)`
- **Constraintها:** `chk_suites_id_range (1..13)`، `chk_suites_beds_range (2..4)`، `chk_suites_free_rate_pos`، `chk_suites_cultural_rate_pos`، `chk_suites_cultural_lte_free`، `uq_suites_name`.

| ستون | نوع داده | Nullable | پیش‌فرض | توضیح |
|---|---|:---:|---|---|
| `id` | `SMALLINT` | خیر | — | شماره سوئیت (۱ تا ۱۳) |
| `name` | `VARCHAR(64)` | خیر | — | نام نمایشی (`سوئیت ۱` تا `سوئیت ۱۳`) |
| `beds` | `SMALLINT` | خیر | — | ظرفیت خواب (۲، ۳ یا ۴) |
| `bath_location` | `suite_bath_location` | خیر | — | `inside` یا `outside` (سوئیت‌های ۴ و ۵ بیرون) |
| `category` | `VARCHAR(32)` | خیر | — | اقتصادی / متوسط / VIP |
| `description` | `VARCHAR(160)` | بله | — | توضیح کوتاه سوئیت |
| `is_vip` | `BOOLEAN` | خیر | `FALSE` | پرچم VIP (۱۲ و ۱۳ در کد فعلی) |
| `status` | `suite_status` | خیر | `'empty'` | چرخه: `empty` / `occupied` / `cleaning` |
| `free_rate` | `BIGINT` | خیر | — | نرخ آزاد هر شب (تومان) |
| `cultural_rate` | `BIGINT` | خیر | — | نرخ فرهنگی هر شب (تومان) |
| `created_at` | `TIMESTAMPTZ` | خیر | `NOW()` | زمان ایجاد |
| `updated_at` | `TIMESTAMPTZ` | خیر | `NOW()` | زمان آخرین تغییر |

---

### ۳.۳ جدول `reservations` (رزرو سوئیت‌ها)

- **هدف:** ذخیره کامل رزروها با تاریخ شمسی و میلادی (برای بازه‌یابی و `EXCLUDE`)، تعداد شب، تخفیف‌ها و مبلغ نهایی.
- **کلید اصلی (PK):** `id` (`UUID`)
- **کلید خارجی (FK):** `suite_id → suites(id)` (`RESTRICT`)، `invoice_id → invoices(id)` (`SET NULL`)، `created_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_reservations_suite_status`، `idx_reservations_dates`، `idx_reservations_phone`، `idx_reservations_invoice` (جزئی).
- **Constraintها:** اعتبار فرمت شمسی و تلفن، `check_out_gregorian > check_in_gregorian`، `nights >= 1`، `manual_discount_percent BETWEEN 0 AND 100`، تطابق مالی `chk_res_total_reconcile`، و **`excl_reservations_no_overlap` (GiST EXCLUDE)**.

| ستون | نوع داده | Nullable | پیش‌فرض | توضیح |
|---|---|:---:|---|---|
| `id` | `UUID` | خیر | `gen_random_uuid()` | کلید اصلی |
| `suite_id` | `SMALLINT` | خیر | — | ارجاع به سوئیت |
| `customer_name` | `VARCHAR(120)` | خیر | — | نام مشتری |
| `phone` | `VARCHAR(20)` | خیر | — | شماره تماس نرمال‌شده |
| `is_cultural` | `BOOLEAN` | خیر | `FALSE` | مشمول تخفیف فرهنگی (۲۰۰,۰۰۰ تومان/شب) |
| `check_in_jalali` | `CHAR(10)` | خیر | — | تاریخ ورود شمسی (`YYYY/MM/DD`) |
| `check_out_jalali` | `CHAR(10)` | خیر | — | تاریخ خروج شمسی (`YYYY/MM/DD`) |
| `check_in_gregorian` | `DATE` | خیر | — | معادل میلادی ورود (برای `daterange` و ایندکس) |
| `check_out_gregorian` | `DATE` | خیر | — | معادل میلادی خروج |
| `check_in_time` / `check_out_time` | `TIME` | خیر | `14:00` / `12:00` | ساعت ورود و خروج |
| `nights` | `INTEGER` | خیر | — | تعداد شب اقامت (`>= 1`) |
| `unit_free_rate_snapshot` | `BIGINT` | خیر | — | نرخ آزاد لحظه رزرو (تومان) |
| `base_price` | `BIGINT` | خیر | — | مبلغ پایه (`unit_free_rate_snapshot × nights`) |
| `cultural_discount` | `BIGINT` | خیر | `0` | تخفیف فرهنگی (تومان) |
| `manual_discount_percent` | `NUMERIC(5,2)` | خیر | `0` | درصد تخفیف دستی (۰ تا ۱۰۰) |
| `manual_discount_amount` | `BIGINT` | خیر | `0` | مبلغ تخفیف دستی (تومان) |
| `total_price` | `BIGINT` | خیر | — | مبلغ نهایی (تومان) |
| `status` | `reservation_status` | خیر | `'active'` | `active` / `checked_out` / `settled` / `cancelled` |
| `cancel_reason` / `notes` | `TEXT` | بله | — | دلیل لغو یا یادداشت |
| `invoice_id` | `UUID` | بله | — | فاکتور متصل پس از تسویه |
| `checked_out_at` / `settled_at` / `cleaned_at` | `TIMESTAMPTZ` | بله | — | مهر زمانی مراحل چرخه |
| `created_by` | `UUID` | بله | — | کاربر ثبت‌کننده |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | خیر | `NOW()` | زمان ایجاد و ویرایش |

---

### ۳.۴ جدول `foods` (منوی غذاها)

- **هدف:** ذخیره اقلام غذایی اصلی (چلوکباب ۶۰۰k، چلو مرغ ۴۰۰k، جوجه‌کباب ۵۰۰k، وزیری ۷۰۰k).
- **PK:** `id` (`UUID`) | **FK:** ندارد | **ایندکس:** `idx_foods_active`
- **Constraintها:** `uq_foods_slug`، `uq_foods_name`، `chk_foods_price_pos (price > 0)`.

| ستون | نوع داده | توضیح |
|---|---|---|
| `id` | `UUID` | کلید اصلی |
| `slug` | `VARCHAR(64)` | شناسه یکتای سیستمی (`chelo-kabab`، ...) |
| `name` | `VARCHAR(120)` | نام فارسی غذا |
| `price` | `BIGINT` | قیمت واحد آزاد (تومان) |
| `is_active` | `BOOLEAN` | فعال بودن در منو |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | زمان ایجاد و ویرایش |

---

### ۳.۵ جدول `food_orders` (سفارش غذا)

- **هدف:** ثبت سفارش غذا به‌صورت متصل به یک رزرو سوئیت (`reservation_id`) یا مستقل.
- **PK:** `id` (`UUID`) | **FK:** `food_id → foods(id)` (`RESTRICT`)، `reservation_id → reservations(id)` (`SET NULL`)، `invoice_id → invoices(id)` (`SET NULL`)، `created_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_food_orders_reservation`، `idx_food_orders_invoice`، `idx_food_orders_date_settled`، `idx_food_orders_phone`.
- **Constraintها:** `quantity >= 1`، فرمت تلفن و تاریخ شمسی، درصد تخفیف دستی ۰ تا ۱۰۰، تطابق `total_price = GREATEST(base_price - cultural_discount - manual_discount_amount, 0)`.

---

### ۳.۶ جدول `catering_items` (نوشیدنی‌ها و اقلام پذیرایی)

- **هدف:** منوی پویای نوشیدنی‌ها (پیش‌فرض: نوشابه ۵۵,۰۰۰ / آب معدنی ۴۰,۰۰۰ تومان).
- **PK:** `id` (`UUID`) | **FK:** ندارد | **ایندکس:** `idx_catering_items_active`
- **Constraintها:** `uq_catering_items_slug`، `chk_catering_items_price_pos (price > 0)`.

---

### ۳.۷ جدول `catering_orders` (سفارش نوشیدنی و پذیرایی)

- **هدف:** ثبت سفارش‌های نوشیدنی/پذیرایی (متصل به رزرو یا مستقل) با Snapshot نام و قیمت.
- **PK:** `id` (`UUID`) | **FK:** `catering_item_id → catering_items(id)` (`RESTRICT`)، `reservation_id → reservations(id)` (`SET NULL`)، `invoice_id → invoices(id)` (`SET NULL`)، `created_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_catering_orders_reservation`، `idx_catering_orders_invoice`، `idx_catering_orders_date_settled`، `idx_catering_orders_phone`.
- **Constraintها:** `quantity >= 1`، اعتبارسنجی تلفن و تاریخ شمسی، تطابق مبلغ نهایی (همه ستون‌های مبلغ `BIGINT`).

---

### ۳.۸ جدول `ceremonies` (سالن مراسم)

- **هدف:** مدیریت مراسم‌های شادی/عزا (`ceremony` / `mourning`: ۲,۵۰۰,۰۰۰/ساعت) و جلسه اداری (`meeting`: ۱,۰۰۰,۰۰۰/ساعت) با حالت با غذا (نرخ ساعتی صفر + پذیرایی ۵۰k/نفر) یا بدون غذا (پذیرایی ۳۰k/نفر) و تخفیف فرهنگی ۱۰٪ روی کل.
- **PK:** `id` (`UUID`) | **FK:** `invoice_id → invoices(id)` (`SET NULL`)، `created_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_ceremonies_date_status`، `idx_ceremonies_phone`، `idx_ceremonies_invoice`.
- **Constraintها:** `end_at > start_at`، `duration_hours > 0`، `guests_count >= 1`، **قید `chk_ceremonies_with_food_zero_hourly`** (در حالت `has_food = TRUE` هزینه ساعتی باید صفر باشد)، تطابق فرمول مالی و **`excl_ceremonies_no_overlap` (GiST EXCLUDE)**.

---

### ۳.۹ جدول `costs` (هزینه‌های جاری)

- **هدف:** ثبت هزینه‌ها با ۱۰ دسته‌بندی (قبض آب/برق/گاز/تلفن، حقوق پرسنل، تعمیرات، ضایعات و حمل، بیمه، لوازم مصرفی، سایر) جهت محاسبه سود خالص روزانه.
- **PK:** `id` (`UUID`) | **FK:** `created_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_costs_date` (روی رکوردهای حذف‌نشده)، `idx_costs_type`.
- **Constraintها:** `amount > 0` (`BIGINT`)، فرمت تاریخ شمسی، غیرخالی بودن توضیحات. پشتیبانی از Soft Delete با `deleted_at`.

---

### ۳.۱۰ جدول `inventory_items` (مواد اولیه انبار)

- **هدف:** نگهداری کالاهای انبار با واحد (`کیلو`/`کیسه`/`دبه`)، موجودی فعلی و حد هشدار کمبود.
- **PK:** `id` (`UUID`) | **FK:** ندارد.
- **ایندکس‌ها:** ایندکس جزئی `idx_inventory_items_low_stock` روی کالاهای فعال با `stock_qty <= min_stock`.
- **Constraintها:** `stock_qty >= 0` و `min_stock >= 0`.

---

### ۳.۱۱ جدول `inventory_transactions` (تراکنش‌های ورود/خروج انبار)

- **هدف:** تاریخچه تغییرناپذیر ورود (`in`)، خروج/مصرف (`out`) و اصلاح موجودی (`adjustment`).
- **PK:** `id` (`UUID`) | **FK:** `item_id → inventory_items(id)` (`SET NULL` تا در صورت حذف کالا، تاریخچه حفظ شود)، `created_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_inv_tx_item (item_id, tx_date_jalali)`، `idx_inv_tx_date`.
- **Constraintها:** `quantity > 0`، فرمت تاریخ شمسی.

---

### ۳.۱۲ جدول `invoices` (فاکتورهای تسویه‌شده و باز)

- **هدف:** هدر فاکتور یکپارچه با شماره یکتا، جمع پایه، جمع تخفیف، مبلغ نهایی (`BIGINT`)، روش پرداخت (`cash` / `card_to_card` / `cheque` / `gateway_demo`) و وضعیت (`pending` / `paid` / `cancelled`).
- **PK:** `id` (`UUID`) | **FK:** `settled_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_invoices_status_date`، `idx_invoices_phone`، `idx_invoices_paid_at`.
- **Constraintها:** `uq_invoices_number`، `base_amount >= 0`، `discount_amount >= 0`، `total_amount = GREATEST(base_amount - discount_amount, 0)`، فرمت تاریخ شمسی.

---

### ۳.۱۳ جدول `invoice_items` (اقلام فاکتور)

- **هدف:** نگهداری Snapshot دقیق و تغییرناپذیر هر قلم فاکتور (سوئیت، غذا، مراسم، نوشیدنی).
- **PK:** `id` (`UUID`) | **FK:** `invoice_id → invoices(id)` (`CASCADE`).
- **ایندکس‌ها:** `idx_invoice_items_invoice`، `idx_invoice_items_kind`.
- **Constraintها:** نامنفی بودن `unit_price`، `discount_amount` و `total_price` (همگی `BIGINT`).

---

### ۳.۱۴ جدول `cheques` (چک‌های دریافتی)

- **هدف:** ذخیره شماره چک، نام بانک، تاریخ سررسید شمسی و میلادی، مبلغ (`BIGINT`) و وضعیت (`pending` / `cleared` / `bounced`) جهت نمایش هشدار چک‌های نزدیک سررسید (۰ تا ۳ روز آینده).
- **PK:** `id` (`UUID`) | **FK:** `invoice_id → invoices(id)` (`RESTRICT`)، `created_by → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_cheques_invoice`، ایندکس جزئی `idx_cheques_due_pending` روی `due_date_gregorian` برای چک‌های `pending`.
- **Constraintها:** `amount > 0`، فقط عددی بودن `cheque_number` (`^\d+$`)، فرمت تاریخ شمسی.

---

### ۳.۱۵ جدول `settings` (تنظیمات قیمت‌ها)

- **هدف:** ذخیره متمرکز نرخ‌های سالن، درصد تخفیف‌های فرهنگی، مبلغ تخفیف ثابت شبانه سوئیت و بازه هشدار چک.
- **PK:** `id` (`UUID`) | **FK:** `updated_by → users(id)` (`SET NULL`).
- **Constraintها:** `uq_settings_key`، `amount_value IS NULL OR amount_value >= 0` (`BIGINT`).

---

### ۳.۱۶ جدول `audit_logs` (لاگ فعالیت‌ها)

- **هدف:** ثبت ممیزی تغییرناپذیر (Append-only) برای ورود/خروج، تغییر قیمت، تسویه، بستن صندوق، حذف دستی و تغییرات حساس.
- **PK:** `id` (`UUID`) | **FK:** `actor_user_id → users(id)` (`SET NULL`).
- **ایندکس‌ها:** `idx_audit_logs_actor_time`، `idx_audit_logs_entity`، `idx_audit_logs_action`.
- **نکته امنیتی:** رمز عبور، هش رمز، توکن JWT و اطلاعات حساس هرگز در `before_json` / `after_json` ذخیره نمی‌شوند.

---

## ۴. جلوگیری قطعی از رزرو دوبل با `btree_gist` و `EXCLUDE`

برای جلوگیری از **Race Condition** و ثبت دو رزرو هم‌زمان روی یک سوئیت یا سالن مراسم حتی در شرایط درخواست‌های موازی (Concurrency)، از افزونه `btree_gist` و قید `EXCLUDE USING gist` در سطح موتور PostgreSQL استفاده می‌شود:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- در جدول reservations:
CONSTRAINT excl_reservations_no_overlap EXCLUDE USING gist (
    suite_id WITH =,
    daterange(check_in_gregorian, check_out_gregorian, '[)') WITH &&
) WHERE (status IN ('active', 'checked_out'));

-- در جدول ceremonies:
CONSTRAINT excl_ceremonies_no_overlap EXCLUDE USING gist (
    tstzrange(start_at, end_at, '[)') WITH &&
) WHERE (status IN ('scheduled', 'active'));
```

### مزایای این روش

- **بازه نیمه‌باز `[start, end)`:** اگر مهمان اول در تاریخ `۱۴۰۵/۰۹/۲۲` خروج کند و مهمان دوم در همان تاریخ `۱۴۰۵/۰۹/۲۲` ورود داشته باشد، هم‌پوشانی محسوب **نمی‌شود** و رزرو پشت‌سرهم (Back-to-Back) مجاز است.
- **نادیده گرفتن رزروهای لغوشده و تسویه‌شده:** بند `WHERE (status IN ...)` باعث می‌شود پس از لغو یا تسویه، بازه دوباره آزاد شود و تاریخچه حفظ گردد.
- **پاسخ استاندارد بک‌اند:** هنگام نقض قید `EXCLUDE`، PostgreSQL خطای `23P01` (`exclusion_violation`) برمی‌گرداند که API آن را به پاسخ **`HTTP 409 Conflict`** با پیام فارسی مناسب تبدیل می‌کند.

---

## ۵. نحوه اجرای اسکریپت DDL (`backend/schema.sql`)

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/schema.sql
```

> اسکریپت `backend/schema.sql` به‌صورت **Idempotent** نوشته شده است (از `IF NOT EXISTS`، بلوک‌های ایمن برای `ENUM`ها و `ON CONFLICT DO NOTHING` برای داده‌های پایه استفاده می‌کند).
