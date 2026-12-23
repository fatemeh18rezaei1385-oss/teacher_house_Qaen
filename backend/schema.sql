-- =============================================================================
-- سامانه مدیریت خانه معلم قائن (khane-moallem)
-- PostgreSQL Database Schema (DDL)
-- واحد تمام مبالغ: تومان (BIGINT، نامنفی)
-- زمان‌ها: TIMESTAMPTZ (ذخیره UTC، نمایش در منطقه زمانی Asia/Tehran)
-- =============================================================================

-- فعال‌سازی افزونه‌های مورد نیاز
-- pgcrypto برای تولید UUID استاندارد (gen_random_uuid)
-- btree_gist برای پشتیبانی از EXCLUDE constraint روی بازه‌های تاریخ/زمان همراه با برابری suite_id
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- =============================================================================
-- انواع داده شمارشی (ENUM Types)
-- =============================================================================

DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('ADMIN', 'RECEPTION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE suite_bath_location AS ENUM ('inside', 'outside');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE suite_status AS ENUM ('empty', 'occupied', 'cleaning');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE reservation_status AS ENUM ('active', 'checked_out', 'settled', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE ceremony_type AS ENUM ('ceremony', 'mourning', 'meeting');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE ceremony_status AS ENUM ('scheduled', 'active', 'settled', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE payment_method_type AS ENUM ('cash', 'card_to_card', 'cheque', 'gateway_demo');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE invoice_status AS ENUM ('pending', 'paid', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE invoice_item_kind AS ENUM ('suite', 'food', 'ceremony', 'catering');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE cheque_status AS ENUM ('pending', 'cleared', 'bounced');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE inventory_tx_type AS ENUM ('in', 'out', 'adjustment');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =============================================================================
-- تابع و تریگر خودکار برای به‌روزرسانی ستون updated_at در تمام جداول
-- =============================================================================

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- ۱. users — کاربران سامانه (مدیر و پذیرش با رمز عبور هش‌شده bcrypt)
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username        VARCHAR(64) NOT NULL,
    password_hash   TEXT NOT NULL,
    full_name       VARCHAR(120) NOT NULL,
    role            user_role NOT NULL DEFAULT 'RECEPTION',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_users_username UNIQUE (username),
    CONSTRAINT chk_users_username_nonempty CHECK (length(trim(username)) >= 3)
);

CREATE INDEX IF NOT EXISTS idx_users_role_active ON users (role, is_active);

-- =============================================================================
-- ۲. suites — ۱۳ سوئیت اقامتی با نرخ‌های آزاد/فرهنگی و وضعیت
-- =============================================================================

CREATE TABLE IF NOT EXISTS suites (
    id              SMALLINT PRIMARY KEY,
    name            VARCHAR(64) NOT NULL,
    beds            SMALLINT NOT NULL,
    bath_location   suite_bath_location NOT NULL,
    category        VARCHAR(32) NOT NULL,
    description     VARCHAR(160),
    is_vip          BOOLEAN NOT NULL DEFAULT FALSE,
    status          suite_status NOT NULL DEFAULT 'empty',
    free_rate       BIGINT NOT NULL,
    cultural_rate   BIGINT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_suites_id_range CHECK (id BETWEEN 1 AND 13),
    CONSTRAINT chk_suites_beds_range CHECK (beds BETWEEN 2 AND 4),
    CONSTRAINT chk_suites_free_rate_pos CHECK (free_rate > 0),
    CONSTRAINT chk_suites_cultural_rate_pos CHECK (cultural_rate > 0),
    CONSTRAINT chk_suites_cultural_lte_free CHECK (cultural_rate <= free_rate),
    CONSTRAINT uq_suites_name UNIQUE (name)
);

CREATE INDEX IF NOT EXISTS idx_suites_status ON suites (status);

-- =============================================================================
-- ۱۲. invoices — پیش‌تعریف فاکتورهای تسویه‌شده/باز (برای کلید خارجی در سفارش‌ها)
-- =============================================================================

CREATE TABLE IF NOT EXISTS invoices (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number      VARCHAR(32) NOT NULL,
    customer_name       VARCHAR(120) NOT NULL,
    phone               VARCHAR(20),
    is_cultural         BOOLEAN NOT NULL DEFAULT FALSE,
    base_amount         BIGINT NOT NULL DEFAULT 0,
    discount_amount     BIGINT NOT NULL DEFAULT 0,
    total_amount        BIGINT NOT NULL DEFAULT 0,
    payment_method      payment_method_type,
    payment_note        TEXT,
    status              invoice_status NOT NULL DEFAULT 'pending',
    issued_date_jalali  CHAR(10) NOT NULL,
    issued_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at             TIMESTAMPTZ,
    settled_by          UUID REFERENCES users (id) ON DELETE SET NULL,
    deleted_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_invoices_number UNIQUE (invoice_number),
    CONSTRAINT chk_invoices_amounts_nonneg CHECK (
        base_amount >= 0 AND discount_amount >= 0 AND total_amount >= 0
    ),
    CONSTRAINT chk_invoices_total_reconcile CHECK (
        total_amount = GREATEST(base_amount - discount_amount, 0)
    ),
    CONSTRAINT chk_invoices_jalali_fmt CHECK (issued_date_jalali ~ '^\d{4}/\d{2}/\d{2}$')
);

CREATE INDEX IF NOT EXISTS idx_invoices_status_date ON invoices (status, issued_date_jalali);
CREATE INDEX IF NOT EXISTS idx_invoices_phone ON invoices (phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_paid_at ON invoices (paid_at DESC) WHERE paid_at IS NOT NULL;

-- =============================================================================
-- ۳. reservations — رزرو سوئیت‌ها با تاریخ شمسی و جلوگیری از رزرو دوبل (EXCLUDE)
-- =============================================================================

CREATE TABLE IF NOT EXISTS reservations (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    suite_id                SMALLINT NOT NULL REFERENCES suites (id) ON DELETE RESTRICT,
    customer_name           VARCHAR(120) NOT NULL,
    phone                   VARCHAR(20) NOT NULL,
    is_cultural             BOOLEAN NOT NULL DEFAULT FALSE,
    check_in_jalali         CHAR(10) NOT NULL,
    check_out_jalali        CHAR(10) NOT NULL,
    check_in_gregorian      DATE NOT NULL,
    check_out_gregorian     DATE NOT NULL,
    check_in_time           TIME NOT NULL DEFAULT '14:00',
    check_out_time          TIME NOT NULL DEFAULT '12:00',
    nights                  INTEGER NOT NULL,
    unit_free_rate_snapshot BIGINT NOT NULL,
    base_price              BIGINT NOT NULL,
    cultural_discount       BIGINT NOT NULL DEFAULT 0,
    manual_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    manual_discount_amount  BIGINT NOT NULL DEFAULT 0,
    total_price             BIGINT NOT NULL,
    status                  reservation_status NOT NULL DEFAULT 'active',
    cancel_reason           TEXT,
    notes                   TEXT,
    invoice_id              UUID REFERENCES invoices (id) ON DELETE SET NULL,
    checked_out_at          TIMESTAMPTZ,
    settled_at              TIMESTAMPTZ,
    cleaned_at              TIMESTAMPTZ,
    created_by              UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_res_jalali_in CHECK (check_in_jalali ~ '^\d{4}/\d{2}/\d{2}$'),
    CONSTRAINT chk_res_jalali_out CHECK (check_out_jalali ~ '^\d{4}/\d{2}/\d{2}$'),
    CONSTRAINT chk_res_date_order CHECK (check_out_gregorian > check_in_gregorian),
    CONSTRAINT chk_res_nights_pos CHECK (nights >= 1),
    CONSTRAINT chk_res_phone_fmt CHECK (phone ~ '^0?\d{10}$'),
    CONSTRAINT chk_res_manual_pct CHECK (manual_discount_percent BETWEEN 0 AND 100),
    CONSTRAINT chk_res_amounts_nonneg CHECK (
        unit_free_rate_snapshot >= 0
        AND base_price >= 0
        AND cultural_discount >= 0
        AND manual_discount_amount >= 0
        AND total_price >= 0
    ),
    CONSTRAINT chk_res_total_reconcile CHECK (
        total_price = GREATEST(base_price - cultural_discount - manual_discount_amount, 0)
    ),
    -- جلوگیری قطعی از رزرو دوبل / هم‌پوشانی بازه اقامت روی یک سوئیت (نیمه‌باز [check_in, check_out))
    -- خروج و ورود هم‌روز (back-to-back) مجاز است.
    CONSTRAINT excl_reservations_no_overlap EXCLUDE USING gist (
        suite_id WITH =,
        daterange(check_in_gregorian, check_out_gregorian, '[)') WITH &&
    ) WHERE (status IN ('active', 'checked_out'))
);

CREATE INDEX IF NOT EXISTS idx_reservations_suite_status ON reservations (suite_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_dates ON reservations (check_in_gregorian, check_out_gregorian);
CREATE INDEX IF NOT EXISTS idx_reservations_phone ON reservations (phone);
CREATE INDEX IF NOT EXISTS idx_reservations_invoice ON reservations (invoice_id) WHERE invoice_id IS NOT NULL;

-- =============================================================================
-- ۴. foods — منوی غذاها
-- =============================================================================

CREATE TABLE IF NOT EXISTS foods (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        VARCHAR(64) NOT NULL,
    name        VARCHAR(120) NOT NULL,
    price       BIGINT NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_foods_slug UNIQUE (slug),
    CONSTRAINT uq_foods_name UNIQUE (name),
    CONSTRAINT chk_foods_price_pos CHECK (price > 0)
);

CREATE INDEX IF NOT EXISTS idx_foods_active ON foods (is_active);

-- =============================================================================
-- ۵. food_orders — سفارش غذا (متصل به رزرو یا مستقل)
-- =============================================================================

CREATE TABLE IF NOT EXISTS food_orders (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    food_id                 UUID NOT NULL REFERENCES foods (id) ON DELETE RESTRICT,
    reservation_id          UUID REFERENCES reservations (id) ON DELETE SET NULL,
    invoice_id              UUID REFERENCES invoices (id) ON DELETE SET NULL,
    food_name_snapshot      VARCHAR(120) NOT NULL,
    unit_price_snapshot     BIGINT NOT NULL,
    customer_name           VARCHAR(120) NOT NULL,
    phone                   VARCHAR(20) NOT NULL,
    quantity                INTEGER NOT NULL,
    is_cultural             BOOLEAN NOT NULL DEFAULT FALSE,
    base_price              BIGINT NOT NULL,
    cultural_discount       BIGINT NOT NULL DEFAULT 0,
    manual_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    manual_discount_amount  BIGINT NOT NULL DEFAULT 0,
    total_price             BIGINT NOT NULL,
    order_date_jalali       CHAR(10) NOT NULL,
    is_settled              BOOLEAN NOT NULL DEFAULT FALSE,
    created_by              UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_food_orders_qty_pos CHECK (quantity >= 1),
    CONSTRAINT chk_food_orders_phone CHECK (phone ~ '^0?\d{10}$'),
    CONSTRAINT chk_food_orders_manual_pct CHECK (manual_discount_percent BETWEEN 0 AND 100),
    CONSTRAINT chk_food_orders_jalali CHECK (order_date_jalali ~ '^\d{4}/\d{2}/\d{2}$'),
    CONSTRAINT chk_food_orders_amounts CHECK (
        unit_price_snapshot >= 0
        AND base_price >= 0
        AND cultural_discount >= 0
        AND manual_discount_amount >= 0
        AND total_price >= 0
        AND total_price = GREATEST(base_price - cultural_discount - manual_discount_amount, 0)
    )
);

CREATE INDEX IF NOT EXISTS idx_food_orders_reservation ON food_orders (reservation_id) WHERE reservation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_food_orders_invoice ON food_orders (invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_food_orders_date_settled ON food_orders (order_date_jalali, is_settled);
CREATE INDEX IF NOT EXISTS idx_food_orders_phone ON food_orders (phone);

-- =============================================================================
-- ۶. catering_items — منوی نوشیدنی‌ها و اقلام پذیرایی
-- =============================================================================

CREATE TABLE IF NOT EXISTS catering_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        VARCHAR(64) NOT NULL,
    name        VARCHAR(120) NOT NULL,
    price       BIGINT NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_catering_items_slug UNIQUE (slug),
    CONSTRAINT chk_catering_items_price_pos CHECK (price > 0)
);

CREATE INDEX IF NOT EXISTS idx_catering_items_active ON catering_items (is_active);

-- =============================================================================
-- ۷. catering_orders — سفارش نوشیدنی و پذیرایی
-- =============================================================================

CREATE TABLE IF NOT EXISTS catering_orders (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    catering_item_id        UUID NOT NULL REFERENCES catering_items (id) ON DELETE RESTRICT,
    reservation_id          UUID REFERENCES reservations (id) ON DELETE SET NULL,
    invoice_id              UUID REFERENCES invoices (id) ON DELETE SET NULL,
    item_name_snapshot      VARCHAR(120) NOT NULL,
    unit_price_snapshot     BIGINT NOT NULL,
    customer_name           VARCHAR(120) NOT NULL,
    phone                   VARCHAR(20) NOT NULL,
    quantity                INTEGER NOT NULL,
    is_cultural             BOOLEAN NOT NULL DEFAULT FALSE,
    base_price              BIGINT NOT NULL,
    cultural_discount       BIGINT NOT NULL DEFAULT 0,
    manual_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    manual_discount_amount  BIGINT NOT NULL DEFAULT 0,
    total_price             BIGINT NOT NULL,
    order_date_jalali       CHAR(10) NOT NULL,
    is_settled              BOOLEAN NOT NULL DEFAULT FALSE,
    created_by              UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_catering_orders_qty_pos CHECK (quantity >= 1),
    CONSTRAINT chk_catering_orders_phone CHECK (phone ~ '^0?\d{10}$'),
    CONSTRAINT chk_catering_orders_manual_pct CHECK (manual_discount_percent BETWEEN 0 AND 100),
    CONSTRAINT chk_catering_orders_jalali CHECK (order_date_jalali ~ '^\d{4}/\d{2}/\d{2}$'),
    CONSTRAINT chk_catering_orders_amounts CHECK (
        unit_price_snapshot >= 0
        AND base_price >= 0
        AND cultural_discount >= 0
        AND manual_discount_amount >= 0
        AND total_price >= 0
        AND total_price = GREATEST(base_price - cultural_discount - manual_discount_amount, 0)
    )
);

CREATE INDEX IF NOT EXISTS idx_catering_orders_reservation ON catering_orders (reservation_id) WHERE reservation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_catering_orders_invoice ON catering_orders (invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_catering_orders_date_settled ON catering_orders (order_date_jalali, is_settled);
CREATE INDEX IF NOT EXISTS idx_catering_orders_phone ON catering_orders (phone);

-- =============================================================================
-- ۸. ceremonies — رزرو سالن مراسم با جلوگیری از تداخل ساعتی (EXCLUDE)
-- =============================================================================

CREATE TABLE IF NOT EXISTS ceremonies (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type              ceremony_type NOT NULL,
    event_label             VARCHAR(80) NOT NULL,
    has_food                BOOLEAN NOT NULL DEFAULT FALSE,
    foods_json              JSONB NOT NULL DEFAULT '[]'::jsonb,
    customer_name           VARCHAR(120) NOT NULL,
    phone                   VARCHAR(20) NOT NULL,
    event_date_jalali       CHAR(10) NOT NULL,
    start_at                TIMESTAMPTZ NOT NULL,
    end_at                  TIMESTAMPTZ NOT NULL,
    duration_hours          NUMERIC(5, 2) NOT NULL,
    guests_count            INTEGER NOT NULL,
    is_cultural             BOOLEAN NOT NULL DEFAULT FALSE,
    hourly_rate_snapshot    BIGINT NOT NULL DEFAULT 0,
    hourly_cost             BIGINT NOT NULL DEFAULT 0,
    catering_rate_snapshot  BIGINT NOT NULL DEFAULT 0,
    catering_cost           BIGINT NOT NULL DEFAULT 0,
    food_cost               BIGINT NOT NULL DEFAULT 0,
    base_price              BIGINT NOT NULL,
    cultural_discount       BIGINT NOT NULL DEFAULT 0,
    manual_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    manual_discount_amount  BIGINT NOT NULL DEFAULT 0,
    total_price             BIGINT NOT NULL,
    status                  ceremony_status NOT NULL DEFAULT 'scheduled',
    is_settled              BOOLEAN NOT NULL DEFAULT FALSE,
    cancel_reason           TEXT,
    invoice_id              UUID REFERENCES invoices (id) ON DELETE SET NULL,
    created_by              UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_ceremonies_time_order CHECK (end_at > start_at),
    CONSTRAINT chk_ceremonies_duration_pos CHECK (duration_hours > 0),
    CONSTRAINT chk_ceremonies_guests_pos CHECK (guests_count >= 1),
    CONSTRAINT chk_ceremonies_phone CHECK (phone ~ '^0?\d{10}$'),
    CONSTRAINT chk_ceremonies_jalali CHECK (event_date_jalali ~ '^\d{4}/\d{2}/\d{2}$'),
    CONSTRAINT chk_ceremonies_manual_pct CHECK (manual_discount_percent BETWEEN 0 AND 100),
    CONSTRAINT chk_ceremonies_with_food_zero_hourly CHECK (
        (has_food = FALSE) OR (hourly_rate_snapshot = 0 AND hourly_cost = 0)
    ),
    CONSTRAINT chk_ceremonies_amounts CHECK (
        hourly_rate_snapshot >= 0
        AND hourly_cost >= 0
        AND catering_rate_snapshot >= 0
        AND catering_cost >= 0
        AND food_cost >= 0
        AND base_price >= 0
        AND cultural_discount >= 0
        AND manual_discount_amount >= 0
        AND total_price >= 0
        AND total_price = GREATEST(base_price - cultural_discount - manual_discount_amount, 0)
    ),
    -- جلوگیری از رزرو هم‌زمان سالن مراسم (نیمه‌باز [start_at, end_at))
    CONSTRAINT excl_ceremonies_no_overlap EXCLUDE USING gist (
        tstzrange(start_at, end_at, '[)') WITH &&
    ) WHERE (status IN ('scheduled', 'active'))
);

CREATE INDEX IF NOT EXISTS idx_ceremonies_date_status ON ceremonies (event_date_jalali, status);
CREATE INDEX IF NOT EXISTS idx_ceremonies_phone ON ceremonies (phone);
CREATE INDEX IF NOT EXISTS idx_ceremonies_invoice ON ceremonies (invoice_id) WHERE invoice_id IS NOT NULL;

-- =============================================================================
-- ۹. costs — هزینه‌های جاری خانه معلم
-- =============================================================================

CREATE TABLE IF NOT EXISTS costs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cost_type           VARCHAR(64) NOT NULL,
    description         TEXT NOT NULL,
    amount              BIGINT NOT NULL,
    cost_date_jalali    CHAR(10) NOT NULL,
    cost_date_gregorian DATE,
    created_by          UUID REFERENCES users (id) ON DELETE SET NULL,
    deleted_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_costs_amount_pos CHECK (amount > 0),
    CONSTRAINT chk_costs_jalali CHECK (cost_date_jalali ~ '^\d{4}/\d{2}/\d{2}$'),
    CONSTRAINT chk_costs_desc_nonempty CHECK (length(trim(description)) >= 1)
);

CREATE INDEX IF NOT EXISTS idx_costs_date ON costs (cost_date_jalali) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_costs_type ON costs (cost_type);

-- =============================================================================
-- ۱۰. inventory_items — مواد اولیه انبار
-- =============================================================================

CREATE TABLE IF NOT EXISTS inventory_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(120) NOT NULL,
    unit        VARCHAR(32) NOT NULL,
    stock_qty   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    min_stock   NUMERIC(12, 2) NOT NULL DEFAULT 2,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_inv_items_stock_nonneg CHECK (stock_qty >= 0),
    CONSTRAINT chk_inv_items_min_nonneg CHECK (min_stock >= 0)
);

CREATE INDEX IF NOT EXISTS idx_inventory_items_low_stock
    ON inventory_items (is_active)
    WHERE stock_qty <= min_stock AND is_active = TRUE;

-- =============================================================================
-- ۱۱. inventory_transactions — تراکنش‌های ورود و خروج (مصرف) انبار
-- =============================================================================

CREATE TABLE IF NOT EXISTS inventory_transactions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id             UUID REFERENCES inventory_items (id) ON DELETE SET NULL,
    item_name_snapshot  VARCHAR(120) NOT NULL,
    unit_snapshot       VARCHAR(32) NOT NULL,
    tx_type             inventory_tx_type NOT NULL DEFAULT 'out',
    quantity            NUMERIC(12, 2) NOT NULL,
    tx_date_jalali      CHAR(10) NOT NULL,
    description         TEXT,
    created_by          UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_inv_tx_qty_pos CHECK (quantity > 0),
    CONSTRAINT chk_inv_tx_jalali CHECK (tx_date_jalali ~ '^\d{4}/\d{2}/\d{2}$')
);

CREATE INDEX IF NOT EXISTS idx_inv_tx_item ON inventory_transactions (item_id, tx_date_jalali);
CREATE INDEX IF NOT EXISTS idx_inv_tx_date ON inventory_transactions (tx_date_jalali);

-- =============================================================================
-- ۱۳. invoice_items — اقلام فاکتور (Snapshot تغییرناپذیر)
-- =============================================================================

CREATE TABLE IF NOT EXISTS invoice_items (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id      UUID NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
    kind            invoice_item_kind NOT NULL,
    source_id       UUID,
    description     TEXT NOT NULL,
    sub_description TEXT,
    quantity_label  VARCHAR(64) NOT NULL,
    unit_price      BIGINT NOT NULL,
    discount_amount BIGINT NOT NULL DEFAULT 0,
    total_price     BIGINT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_inv_items_amounts CHECK (
        unit_price >= 0 AND discount_amount >= 0 AND total_price >= 0
    )
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_kind ON invoice_items (kind);

-- =============================================================================
-- ۱۴. cheques — چک‌های دریافتی و پایش سررسید (هشدار ۰ تا ۳ روز)
-- =============================================================================

CREATE TABLE IF NOT EXISTS cheques (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id          UUID NOT NULL REFERENCES invoices (id) ON DELETE RESTRICT,
    cheque_number       VARCHAR(40) NOT NULL,
    bank_name           VARCHAR(80) NOT NULL,
    due_date_jalali     CHAR(10) NOT NULL,
    due_date_gregorian  DATE NOT NULL,
    amount              BIGINT NOT NULL,
    status              cheque_status NOT NULL DEFAULT 'pending',
    notes               TEXT,
    cleared_at          TIMESTAMPTZ,
    created_by          UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_cheques_amount_pos CHECK (amount > 0),
    CONSTRAINT chk_cheques_number_digits CHECK (cheque_number ~ '^\d+$'),
    CONSTRAINT chk_cheques_jalali CHECK (due_date_jalali ~ '^\d{4}/\d{2}/\d{2}$')
);

CREATE INDEX IF NOT EXISTS idx_cheques_invoice ON cheques (invoice_id);
CREATE INDEX IF NOT EXISTS idx_cheques_due_pending
    ON cheques (due_date_gregorian)
    WHERE status = 'pending';

-- =============================================================================
-- ۱۵. settings — تنظیمات متمرکز قیمت‌ها و قواعد مالی
-- =============================================================================

CREATE TABLE IF NOT EXISTS settings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key     VARCHAR(80) NOT NULL,
    amount_value    BIGINT,
    numeric_value   NUMERIC(10, 2),
    text_value      TEXT,
    description     VARCHAR(200),
    version         INTEGER NOT NULL DEFAULT 1,
    updated_by      UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_settings_key UNIQUE (setting_key),
    CONSTRAINT chk_settings_amount_nonneg CHECK (amount_value IS NULL OR amount_value >= 0)
);

-- =============================================================================
-- ۱۶. audit_logs — لاگ تغییرناپذیر فعالیت‌ها و عملیات حساس
-- =============================================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id   UUID REFERENCES users (id) ON DELETE SET NULL,
    action          VARCHAR(80) NOT NULL,
    entity_type     VARCHAR(64) NOT NULL,
    entity_id       VARCHAR(64),
    before_json     JSONB,
    after_json      JSONB,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_time ON audit_logs (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action, created_at DESC);

-- =============================================================================
-- اتصال تریگر updated_at به هر ۱۶ جدول
-- =============================================================================

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'users',
        'suites',
        'reservations',
        'foods',
        'food_orders',
        'catering_items',
        'catering_orders',
        'ceremonies',
        'costs',
        'inventory_items',
        'inventory_transactions',
        'invoices',
        'invoice_items',
        'cheques',
        'settings',
        'audit_logs'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_set_updated_at ON %I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_set_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END $$;

-- =============================================================================
-- داده‌های پایه (Seed) — بدون هیچ رمز عبور متنی/هاردکد
-- نکته: کاربر ADMIN اولیه باید از طریق اسکریپت امن سمت سرور با bcrypt و متغیر محیطی ساخته شود.
-- =============================================================================

INSERT INTO suites (id, name, beds, bath_location, category, description, is_vip, free_rate, cultural_rate) VALUES
    (1,  'سوئیت ۱',  3, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE, 1300000, 1100000),
    (2,  'سوئیت ۲',  2, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE,  900000,  700000),
    (3,  'سوئیت ۳',  2, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE,  900000,  700000),
    (4,  'سوئیت ۴',  2, 'outside', 'اقتصادی', 'ارزان‌ترین سوئیت', FALSE,  800000,  600000),
    (5,  'سوئیت ۵',  2, 'outside', 'اقتصادی', 'ارزان‌ترین سوئیت', FALSE,  800000,  600000),
    (6,  'سوئیت ۶',  3, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE, 1300000, 1100000),
    (7,  'سوئیت ۷',  3, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE, 1300000, 1100000),
    (8,  'سوئیت ۸',  2, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE,  900000,  700000),
    (9,  'سوئیت ۹',  2, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE,  900000,  700000),
    (10, 'سوئیت ۱۰', 2, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE,  900000,  700000),
    (11, 'سوئیت ۱۱', 2, 'inside',  'متوسط',   'سوئیت متوسط',   FALSE,  900000,  700000),
    (12, 'سوئیت ۱۲', 4, 'inside',  'VIP',     'سوئیت VIP عالی', TRUE,  1500000, 1300000),
    (13, 'سوئیت ۱۳', 4, 'inside',  'VIP',     'سوئیت VIP عالی', TRUE,  1500000, 1300000)
ON CONFLICT (id) DO NOTHING;

INSERT INTO foods (slug, name, price) VALUES
    ('chelo-kabab',  'چلوکباب',   600000),
    ('chelo-morgh',  'چلو مرغ',   400000),
    ('joojeh-kabab', 'جوجه‌کباب', 500000),
    ('vaziri',       'وزیری',     700000)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO catering_items (slug, name, price) VALUES
    ('drink-soda',  'نوشابه',    55000),
    ('drink-water', 'آب معدنی', 40000)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO settings (setting_key, amount_value, numeric_value, text_value, description) VALUES
    ('currency',                             NULL,  NULL, 'IRR',         'واحد پول پیش‌فرض سامانه'),
    ('timezone',                             NULL,  NULL, 'Asia/Tehran', 'منطقه زمانی سامانه'),
    ('cultural_discount_percent',            NULL, 10.00, NULL,          'درصد تخفیف فرهنگی عمومی'),
    ('suite_cultural_discount',            200000,  NULL, NULL,          'تخفیف فرهنگی ثابت هر شب سوئیت'),
    ('ceremony_hourly_rate_wedding',      2500000,  NULL, NULL,          'نرخ ساعتی سالن مراسم شادی و عزا'),
    ('ceremony_hourly_rate_office',       1000000,  NULL, NULL,          'نرخ ساعتی سالن برای جلسه اداری'),
    ('ceremony_reception_with_food',        50000,  NULL, NULL,          'هزینه پذیرایی سرانه مراسم با غذا'),
    ('ceremony_reception_without_food',     30000,  NULL, NULL,          'هزینه پذیرایی سرانه مراسم بدون غذا'),
    ('ceremony_hourly_rate',              2500000,  NULL, NULL,          'نرخ ساعتی سالن مراسم شادی و عزا (تومان)'),
    ('meeting_hourly_rate',               1000000,  NULL, NULL,          'نرخ ساعتی سالن برای جلسه اداری (تومان)'),
    ('catering_with_food_per_person',       50000,  NULL, NULL,          'هزینه پذیرایی سرانه مراسم با غذا (تومان)'),
    ('catering_without_food_per_person',    30000,  NULL, NULL,          'هزینه پذیرایی سرانه مراسم بدون غذا (تومان)'),
    ('suite_cultural_discount_per_night',  200000,  NULL, NULL,          'تخفیف فرهنگی ثابت هر شب سوئیت (تومان)'),
    ('food_cultural_discount_percent',       NULL, 10.00, NULL,          'درصد تخفیف فرهنگی غذا'),
    ('ceremony_cultural_discount_percent',   NULL, 10.00, NULL,          'درصد تخفیف فرهنگی مراسم'),
    ('cheque_alert_days',                    NULL,  3.00, NULL,          'بازه هشدار چک‌های نزدیک سررسید (روز)')
ON CONFLICT (setting_key) DO NOTHING;
