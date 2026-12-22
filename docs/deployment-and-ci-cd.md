# راهنمای استقرار و پایپ‌لاین CI/CD (`deployment-and-ci-cd.md`)

## سامانه مدیریت خانه معلم قائن (`khane-moallem`)

| عنوان | مقدار |
|---|---|
| **نام پروژه** | سامانه مدیریت خانه معلم قائن (مرکز آموزشی رفاهی فرهنگیان قائن) |
| **دانشجو** | فاطمه رضایی (شماره دانشجویی: `4051180013`) |
| **استاد راهنما** | آقای بنایی |
| **معماری استقرار** | Node.js + Express (سرو فرانت‌اند فعلی و APIها) + PostgreSQL + Reverse Proxy (HTTPS/TLS) |
| **CI/CD** | GitHub Actions |
| **اسناد مرتبط** | [`SRS.md`](SRS.md)، [`DATABASE-DESIGN.md`](../DATABASE-DESIGN.md)، [`backend/schema.sql`](../backend/schema.sql)، [`API-DOCUMENTATION.md`](API-DOCUMENTATION.md)، [`role-permission-matrix.md`](role-permission-matrix.md)، [`test-plan.md`](test-plan.md) |

---

## ۱. پیش‌نیازهای سرور و محیط اجرا

| مؤلفه | نسخه / مشخصات پیشنهادی | کاربرد |
|---|---|---|
| **Node.js** | `20 LTS` یا `22 LTS` | اجرای سرور Express و ابزارهای تست |
| **PostgreSQL** | `15+` (با فعال بودن `btree_gist` و `pgcrypto`) | ذخیره‌سازی پایدار ۱۶ جدول و اعمال `EXCLUDE` |
| **Reverse Proxy** | Nginx یا Caddy (با گواهی TLS / HTTPS) | پایان‌دهی SSL، فشرده‌سازی و هدرهای امنیتی |
| **منطقه زمانی سرور** | `Asia/Tehran` (ذخیره‌سازی زمان رویدادها به‌صورت `TIMESTAMPTZ` / UTC) | جلوگیری از اختلاف تاریخ در یادآور مراسم و گزارش روزانه |

---

## ۲. متغیرهای محیطی (`.env.example`)

هیچ رمز عبور، کلید خصوصی JWT یا رشته اتصال پایگاه داده نباید در کد یا مخزن Git قرار گیرد. تمام تنظیمات حساس فقط از متغیرهای محیطی خوانده می‌شوند:

```dotenv
# تنظیمات عمومی سرور
NODE_ENV=production
PORT=3000
HOST=0.0.0.0
APP_TIMEZONE=Asia/Tehran
APP_URL=https://khane-moallem.example.com

# اتصال پایگاه داده PostgreSQL
DATABASE_URL=postgresql://DB_USER:DB_PASSWORD@DB_HOST:5432/khane_moallem

# احراز هویت JWT (حداقل ۳۲ بایت تصادفی)
JWT_SECRET=CHANGE_ME_TO_STRONG_RANDOM_SECRET
JWT_EXPIRES_IN=8h
COOKIE_SECURE=true
COOKIE_SAMESITE=lax

# حساب مدیر اولیه (فقط برای اسکریپت seed اولیه با bcrypt — پس از اجرا حذف/جایگزین شود)
INITIAL_ADMIN_USERNAME=admin_initial
INITIAL_ADMIN_PASSWORD=CHANGE_ME_STRONG_PASSWORD
BCRYPT_COST=12

# محدودیت نرخ درخواست (Rate Limit)
LOGIN_RATE_LIMIT_WINDOW_MS=900000
LOGIN_RATE_LIMIT_MAX=10
```

> **تولید امن `JWT_SECRET`:**
> ```bash
> node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
> ```

---

## ۳. مراحل راه‌اندازی و استقرار گام‌به‌گام

### ۳.۱ راه‌اندازی پایگاه داده PostgreSQL

```bash
# ۱. ساخت پایگاه داده
createdb khane_moallem

# ۲. اجرای اسکریپت DDL (۱۶ جدول، constraintها، EXCLUDE، تریگرها و seed بدون رمز)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/schema.sql

# ۳. بررسی وجود تمام ۱۶ جدول و extension btree_gist
psql "$DATABASE_URL" -c "\dt" -c "\dx btree_gist"
```

### ۳.۲ اجرای برنامه در محیط محلی و تولید

```bash
# نصب وابستگی‌ها (تولید)
npm ci --omit=dev

# بررسی سینتکس و سلامت اولیه
npm run lint
npm run build

# اجرای سرور (در محیط تولید با PM2 یا systemd)
npm start
```

### ۳.۳ نمونه پیکربندی Nginx (Reverse Proxy + HTTPS)

```nginx
server {
    listen 443 ssl http2;
    server_name khane-moallem.example.com;

    ssl_certificate     /etc/letsencrypt/live/khane-moallem.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/khane-moallem.example.com/privkey.pem;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## ۴. پشتیبان‌گیری، بازیابی و نگهداری (Backup & Restore)

| عملیات | دستور پیشنهادی | تواتر |
|---|---|---|
| **پشتیبان روزانه (فشرده)** | `pg_dump -Fc "$DATABASE_URL" -f backups/khane_moallem_$(date +%F).dump` | هر شب ساعت `02:00` (`Asia/Tehran`) |
| **پشتیبان قبل از Migration** | `pg_dump -Fc "$DATABASE_URL" -f backups/pre_migrate_$(date +%F_%H%M).dump` | پیش از هر تغییر اسکیما |
| **بازیابی در محیط ایزوله** | `pg_restore --clean --if-exists -d "$RESTORE_DB_URL" backups/khane_moallem_YYYY-MM-DD.dump` | ماهانه (آزمایش عملی بازیابی) |
| **نگهداری (Retention)** | نگهداری ۳۰ نسخه روزانه + ۱۲ نسخه ماهانه در فضای ذخیره‌سازی رمزنگاری‌شده خارج از سرور | مداوم |

---

## ۵. پایپ‌لاین خودکار CI/CD با GitHub Actions

```yaml
# .github/workflows/ci.yml (الگوی پیشنهادی برای فعال‌سازی پس از پیاده‌سازی بک‌اند و تست‌ها)
name: CI — khane-moallem

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

jobs:
  verify:
    runs-on: ubuntu-latest

    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: ${{ secrets.CI_DB_PASSWORD }}
          POSTGRES_DB: khane_moallem_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    env:
      DATABASE_URL: postgresql://postgres:${{ secrets.CI_DB_PASSWORD }}@127.0.0.1:5432/khane_moallem_test
      JWT_SECRET: ${{ secrets.CI_JWT_SECRET }}
      NODE_ENV: test

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint & syntax check
        run: npm run lint

      - name: Build check
        run: npm run build

      - name: Apply PostgreSQL schema
        run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/schema.sql

      - name: Verify idempotent re-run of schema
        run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/schema.sql

      - name: Run unit & integration tests (when configured)
        run: npm test --if-present
```

### ۵.۱ مراحل پیشنهادی CD (استقرار پس از قبولی CI)

```mermaid
flowchart LR
    A[Push / PR به main] --> B[Lint & Build]
    B --> C[اجرای schema.sql روی PostgreSQL تست]
    C --> D[تست‌های واحد، یکپارچه و RBAC]
    D --> E[تست‌های Playwright E2E]
    E --> F[پشتیبان‌گیری خودکار DB تولید]
    F --> G[Migration + Deploy]
    G --> H[Smoke Check روی /api/auth/me و login.html]
```

---

## ۶. چک‌لیست امنیتی پیش از انتشار (Go-Live Checklist)

- [ ] حذف کامل هرگونه رمز عبور متنی هاردکد از فایل‌های فرانت‌اند (`standalone/login.html` در نسخه تولید جایگزین شود).
- [ ] تغییر `JWT_SECRET` و رمز مدیر اولیه پس از اولین ورود.
- [ ] فعال بودن `HTTPS` و فلگ‌های کوکی `HttpOnly`, `SameSite=Lax`, `Secure`.
- [ ] استفاده از `Parameterized Queries` در تمام کوئری‌های بک‌اند و غیرفعال بودن نمایش Stack Trace در `NODE_ENV=production`.
- [ ] فعال بودن پشتیبان‌گیری خودکار روزانه و تست‌شده بودن بازیابی (`pg_restore`).
- [ ] تأیید قبولی تمام تست‌های `P0` در [`test-plan.md`](test-plan.md) پیش از تحویل بهره‌برداری.
