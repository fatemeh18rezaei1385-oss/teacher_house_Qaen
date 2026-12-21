# خانه معلم — khane-moallem

**سامانه مدیریت خانه معلم** یک وب‌اپلیکیشن تک‌کاربره برای ادمین یا پذیرش است. این سامانه رزرو و تقویم، سفارش پذیرایی، محاسبه فاکتور و اعمال تخفیف فرهنگی را برای یک مجموعه خانه معلم مدیریت می‌کند. مخاطبان محصول مشتریان خارجی نیستند؛ اطلاعات مهمان‌ها و رزروها توسط تنها مدیر/پذیرش ثبت می‌شود.

نام بسته و پروژه: `khane-moallem`

## قابلیت‌های اصلی

### رزرو سوئیت‌ها

- مدیریت **۱۳ سوئیت** با ظرفیت‌های **۲، ۳ و ۴ تخته**.
- سوئیت‌های ۲، ۳، ۴، ۵، ۸، ۹، ۱۰ و ۱۱: ۲ تخته.
- سوئیت‌های ۱، ۶ و ۷: ۳ تخته VIP.
- سوئیت‌های ۱۲ و ۱۳: ۴ تخته VIP.
- سوئیت‌های ۴ و ۵: ۲ تخته با دستشویی بیرون.
- دستشویی سایر سوئیت‌ها داخل است.
- تقویم رزرو، ظرفیت، بازه اقامت، نرخ آزاد/فرهنگی و جلوگیری از تداخل رزرو برای هر سوئیت.
- جزئیات مهمان و اطلاعات مراسم/اقامت به‌صورت داخلی توسط ادمین ثبت می‌شود.

### رزرو سالن مراسم

- مراسم **عقد، عروسی، ختم، تعزیه** و **جلسه اداری**.
- انتخاب تاریخ، زمان شروع/پایان، ساعت، تعداد نفرات و بسته خدمات.
- مراسم بدون غذا، مراسم با غذا و جلسه اداری.
- جلوگیری از رزرو هم‌زمان سالن و تداخل زمانی.
- شرایط پذیرایی، غذا، هزینه ساعتی و هزینه سرانه طبق `docs/PRD.md`.

### سفارش غذا و نوشیدنی

**غذا:**

- چلوکباب
- چلو مرغ
- جوجه‌کباب
- وزیری

**نوشیدنی:**

- نوشابه
- آب معدنی

سفارش‌ها می‌توانند به رزرو سوئیت یا سالن مراسم متصل شوند یا مستقل باشند. تعداد و قیمت هر آیتم ثبت می‌شود. تخفیف فرهنگی غذا **۱۰٪** است؛ موارد اعمال و ترکیب تخفیف‌ها در PRD مشخص شده است.

### فاکتور خودکار

- محاسبه جمع شب‌های سوئیت، هزینه سالن، هزینه سرانه، غذا، نوشیدنی و سایر آیتم‌ها.
- اعمال تخفیف فرهنگی سوئیت، غذا و مراسم برای مهمان فرهنگی.
- نمایش جزئیات هر آیتم، تخفیف‌ها و مبلغ نهایی.
- ذخیره snapshot قیمت در فاکتور تا تغییر قیمت‌گذاری آینده روی فاکتورهای قبلی اثر نگذارد.
- خروجی قابل چاپ/PDF برای پذیرش؛ پرداخت آنلاین خارج از حوزه نسخه اولیه است.

نرخ‌ها، قواعد تخفیف، نگاشت کامل ۱۳ سوئیت و شرایط سالن در [`docs/PRD.md`](docs/PRD.md) آمده است.

## نقش‌ها و دسترسی

- فقط یک نقش: **Admin / ادمین یا پذیرش**.
- فقط یک کاربر معتبر؛ ثبت‌نام عمومی، چندکاربری، نقش مشتری، دونده یا کارمند چندسطحی ندارد.
- ورود با نام کاربری و رمز عبور.
- `standalone/register.html` ثبت‌نام نیست؛ به صفحه **فراموشی رمز** تبدیل شده است. نام فایل قدیمی برای سازگاری حفظ شده است.
- برای امنیت، در محصول نهایی session امن HTTP-only، rate limiting، CSRF، اعتبارسنجی سمت سرور و audit log پیاده‌سازی می‌شود.

## زیرساخت فنی

| بخش | فناوری |
|---|---|
| Frontend | **Next.js** + React + TypeScript + RTL فارسی |
| Backend | **Node.js** + Next.js Route Handlers یا سرویس API مجزا روی Node.js |
| Database | **PostgreSQL** |
| Validation | schema validation سمت کلاینت و سرور |
| Testing | Unit + Integration + E2E + Concurrency + Regression |
| Deployment | Node.js LTS؛ PostgreSQL؛ reverse proxy/TLS در تولید |

معماری پیشنهادی مونولیت ماژولار، مرزهای دامنه، جداول داده، APIها و invariantها در [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) آمده است. وظایف مرحله‌بندی‌شده **Database → Backend → Frontend → Test** در [`Task-List.md`](Task-List.md) قرار دارد. قواعد توسعه در [`AGENTS.md`](AGENTS.md) است.

## ساختار فعلی قالب

```text
khane-moallem/
├── AGENTS.md
├── README.md
├── Task-List.md
├── package.json
├── docs/
│   ├── PRD.md
│   ├── SRS.md
│   ├── ARCHITECTURE.md
│   ├── ROADMAP.md
│   ├── adr/
│   └── templates/
└── standalone/
    ├── login.html       # خانه معلم / ورود به پنل مدیریت
    ├── register.html    # فراموشی رمز (نام فایل قدیمی حفظ شده)
    └── fonts/
```

این snapshot قالب شامل مستندات و prototypeهای standalone است؛ اپلیکیشن Next.js و migrationهای PostgreSQL هنوز scaffold/پیاده‌سازی نشده‌اند. `package.json` نام پروژه و metadata اولیه را دارد و ادعای اجرایی بودن اپلیکیشن کامل نیست.

## اجرای prototypeهای standalone فعلی

صفحه ورود را مستقیم در مرورگر باز کنید:

```powershell
Start-Process .\standalone\login.html
```

در Windows می‌توانید `standalone/login.html` را مستقیم بکشید و داخل مرورگر رها کنید. صفحه فراموشی رمز از `standalone/register.html` لینک شده است. در prototype ورود، اعتبارسنجی محلی انجام می‌شود و اطلاعات به سرور ارسال نمی‌شود؛ حساب تستی `admin / 1234` فقط برای نمایش این prototype است و برای محصول نهایی نباید استفاده شود.

## اجرای اپلیکیشن Next.js + PostgreSQL (پس از scaffold و پیاده‌سازی)

پیش‌نیازها: **Node.js LTS**، **PostgreSQL** و npm. در snapshot فعلی دستورهای `db:*` و اسکریپت `dev` هنوز اضافه نشده‌اند.

```powershell
# پس از انتقال قالب به پوشه khane-moallem و scaffold اپلیکیشن Next.js
cd khane-moallem
Copy-Item .env.example .env       # اگر .env.example با scaffold اضافه شد
npm install
npm run db:migrate
npm run db:seed                   # seed سوئیت‌ها، قیمت‌ها و admin
npm run dev
```

نمونه `DATABASE_URL`:

```text
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/khane_moallem
```

دستورهای تولید (پس از پیاده‌سازی):

```powershell
npm run build
npm run start
npm test
npm run lint
```

رمز واقعی admin، connection string و secrets را commit نکنید. `.env.example` باید فقط مقادیر نمونه بدون secret واقعی داشته باشد.

## اسناد

- [`docs/PRD.md`](docs/PRD.md): چشم‌انداز، scope، نقش‌ها، user journeys، نیازمندی‌ها، قیمت‌گذاری، تخفیف‌ها، محاسبه فاکتور، قواعد رزرو، NFRها، acceptance criteria و سؤال‌های باز.
- [`docs/SRS.md`](docs/SRS.md): نیازمندی‌های نرم‌افزاری هم‌راستا با PRD.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): معماری Next.js/Node.js/PostgreSQL.
- [`docs/ROADMAP.md`](docs/ROADMAP.md): نقشه راه.
- [`docs/adr/`](docs/adr/): تصمیم‌های معماری.
- [`docs/templates/`](docs/templates/): قالب‌های SPEC/PLAN/ADR.

## خارج از حوزه

- ثبت‌نام مشتری و چندکاربری.
- پرداخت آنلاین، درگاه بانکی و محاسبه مالیات مگر با تصمیم جدید.
- CRM، اپلیکیشن موبایل، channel manager و رزرو آنلاین مشتری.
- مدیریت پرسنل، حقوق و انبار؛ مگر اینکه در PRD بعداً اضافه شود.
