# سامانه مدیریت خانه معلم قائن (`khane-moallem`)

سامانه وب فارسی و راست‌به‌چپ (RTL) برای مدیریت یکپارچه **مرکز آموزشی رفاهی فرهنگیان قائن** شامل مدیریت ۱۳ سوئیت، رزروها، غذاها، مراسم، پذیرایی و نوشیدنی، هزینه‌ها، انبار، فاکتور یکپارچه و تسویه، گزارش‌های روزانه و تنظیمات نرخ‌ها.

| عنوان | مقدار |
|---|---|
| **نام دانشجو** | فاطمه رضایی |
| **شماره دانشجویی** | `4051180013` |
| **استاد راهنما** | آقای بنایی |
| **وضعیت فعلی** | پروتوتایپ کامل رابط کاربری (`HTML/CSS/JS` + `localStorage`) با سرور Express + مجموعه کامل مستندات مهندسی و اسکیمای PostgreSQL |

---

## فهرست مستندات پروژه

| سند | توضیح |
|---|---|
| [`docs/SRS.md`](docs/SRS.md) | سند نیازمندی‌های نرم‌افزار (مسئله، نقش‌ها، `TH-01` تا `TH-40`، قواعد قیمت‌گذاری دقیق، نیازمندی‌های غیرکارکردی و پشته فنی) |
| [`docs/dashboard-specification.md`](docs/dashboard-specification.md) | مشخصات کامل ۱۱ صفحه، منوها و زیرمنوهای هر نقش، جدول‌ها، فیلترها، فرم‌ها و وضعیت‌های `Loading/Empty/Error` |
| [`docs/user-journey.md`](docs/user-journey.md) | نمودارهای Mermaid مسیر کاربری مدیر و پذیرش، Sequence Diagram چرخه رزرو، Flowchart خطاها و State Diagram وضعیت‌ها |
| [`DATABASE-DESIGN.md`](DATABASE-DESIGN.md) | طراحی ۱۶ جدول PostgreSQL، کلیدها، ایندکس‌ها، قیدهای `EXCLUDE` (`btree_gist`) و نمودار ERD |
| [`backend/schema.sql`](backend/schema.sql) | اسکریپت DDL کامل و قابل اجرا در PostgreSQL همراه با تریگرهای `updated_at` و seed امن (بدون رمز عبور هاردکد) |
| [`docs/role-permission-matrix.md`](docs/role-permission-matrix.md) | ماتریس دسترسی RBAC برای `ADMIN` و `RECEPTION`، اصل Default Deny، مالکیت داده، Audit Log و محافظت از آخرین مدیر |
| [`docs/API-DOCUMENTATION.md`](docs/API-DOCUMENTATION.md) | مستندات ۱۲ گروه API با پارامترها، نمونه Request/Response، کدهای وضعیت HTTP و قالب استاندارد خطا |
| [`docs/test-plan.md`](docs/test-plan.md) | برنامه جامع تست (کارکردی، RBAC، Playwright E2E، Backend/PostgreSQL و امنیتی) |
| [`docs/deployment-and-ci-cd.md`](docs/deployment-and-ci-cd.md) | راهنمای استقرار، متغیرهای محیطی، Nginx/HTTPS، پشتیبان‌گیری PostgreSQL و پایپ‌لاین GitHub Actions |

---

## ساختار پوشه‌ها

```text
.
├── server.js                          # سرور Express برای ارائه پروتوتایپ روی پورت 3000
├── package.json                       # اسکریپت‌ها و وابستگی‌های ریشه
├── metadata.json                      # مشخصات برنامه
├── DATABASE-DESIGN.md                 # مستندات طراحی پایگاه داده PostgreSQL
├── backend/
│   └── schema.sql                     # اسکریپت DDL کامل ۱۶ جدول PostgreSQL
├── docs/                              # مستندات تحلیلی، طراحی، API، تست و استقرار
│   ├── SRS.md
│   ├── dashboard-specification.md
│   ├── user-journey.md
│   ├── role-permission-matrix.md
│   ├── API-DOCUMENTATION.md
│   ├── test-plan.md
│   └── deployment-and-ci-cd.md
└── farhangian2_mogtamah/
    └── agentic-scheduling-blueprint/
        └── standalone/                # فایل‌های HTML/CSS/JS فعلی (دست‌نخورده)
```

---

## اجرای محلی پروتوتایپ

```bash
npm install
npm start
```

سپس آدرس `http://localhost:3000` را در مرورگر باز کنید.

> **یادداشت:** پروتوتایپ فعلی در مسیر `standalone/` بدون تغییر ظاهری حفظ شده است و داده‌ها را به‌صورت موقت در `localStorage` مرورگر نگهداری می‌کند. برای پیاده‌سازی نسخه تولید، مطابق [`DATABASE-DESIGN.md`](DATABASE-DESIGN.md)، [`docs/API-DOCUMENTATION.md`](docs/API-DOCUMENTATION.md) و [`docs/deployment-and-ci-cd.md`](docs/deployment-and-ci-cd.md) به PostgreSQL و بک‌اند احرازهویت‌شده (JWT + `bcrypt`) متصل خواهد شد.
