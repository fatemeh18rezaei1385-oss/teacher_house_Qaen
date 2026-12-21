# PRD — سامانه مدیریت خانه معلم

**نام پروژه:** khane-moallem  
**نام فارسی:** خانه معلم  
**نوع محصول:** وب‌اپلیکیشن تک‌کاربره  
**کاربر:** Admin / ادمین یا پذیرش  
**نسخه سند:** 1.0 — بازنویسی قالب برای خانه معلم  
**وضعیت:** Proposed؛ سؤال‌های باز بخش 18 نیازمند تأیید است  
**زبان محصول:** فارسی، RTL  
**پول:** تومان؛ در دیتابیس و محاسبات نهایی از integer کوچک‌ترین واحد پول (تومان) استفاده می‌شود

## 1. خلاصه محصول

خانه معلم نرم‌افزاری برای مدیریت روزانه یک مجموعه میزبانی است. ادمین یا پذیرش رزرو سوئیت‌ها، سالن مراسم، غذا و نوشیدنی را ثبت می‌کند؛ سامانه تداخل زمانی را بررسی می‌کند، نرخ مناسب آزاد/فرهنگی را انتخاب می‌کند، تخفیف‌های مجاز را اعمال می‌کند و فاکتور کامل و قابل چاپ می‌سازد.

این محصول برای مشتریان عمومی نیست. هیچ ثبت‌نام مشتری، ورود مشتری، حساب چندکاربری، پرداخت آنلاین یا RBAC چندنقشه‌ای در نسخه اولیه نیست. اطلاعات مهمان صرفاً داده‌ای است که ادمین ثبت می‌کند، نه identity کاربر سامانه.

## 2. اهداف

| شناسه | هدف |
|---|---|
| G-001 | کاهش خطای رزرو، تداخل زمانی و ظرفیت برای ۱۳ سوئیت. |
| G-002 | مدیریت یکپارچه سالن مراسم و انواع برنامه آن. |
| G-003 | مدیریت سفارش غذا و نوشیدنی بدون نیاز به نرم‌افزار جداگانه. |
| G-004 | محاسبه دقیق، تکرارپذیر و قابل بررسی فاکتور. |
| G-005 | اعمال صحیح تخفیف فرهنگی بدون تخفیف مضاعف. |
| G-006 | سرعت پذیرش و پاسخ‌دهی، حفظ تاریخچه و امکان اصلاح با ردیابی تغییرات. |
| G-007 | ارائه تجربه ساده، فارسی، RTL و قابل استفاده برای یک کاربر. |

## 3. اهداف خارج از حوزه

- پرتال مشتری، ثبت‌نام عمومی، ورود مشتری، رزرو آنلاین مشتری.
- چندکاربری، چند مجموعه، نقش‌های Customer/Driver/Receptionist/Platform Admin و مدیریت کارکنان.
- پرداخت آنلاین، درگاه بانکی، پرداخت بخشی، برگشت وجه و فاکتور الکترونیکی دولتی، مگر در تسک جداگانه تصویب شود.
- CRM، پیامک/SMS و ایمیل تبلیغاتی، اپلیکیشن موبایل و وب‌سایت عمومی.
- مدیریت پرسنل، حقوق، انبار، کالا، تولید، خرید و مالیات، مگر آنچه صریحاً گفته شود.
- تغییر تعداد سوئیت، اضافه کردن سالن دوم، تغییر گزینه‌های غذا یا اضافه کردن منوی کافه بدون به‌روزرسانی این PRD.

## 4. فرضیات و اصطلاحات

1. **Admin/پذیرش:** تنها کاربر سامانه؛ رزرو، ویرایش، لغو، مشاهده، صدور و چاپ فاکتور و مدیریت تنظیمات مجاز.
2. **مهمان:** فرد یا سازمان مستفر که در سیستم login ندارد؛ نام، تلفن، مشخصات اختیاری و flag فرهنگی فقط روی رزرو ذخیره می‌شود.
3. **فرهنگی:** flag مهمان یا نوع نرخ که باعث اعمال تخفیف‌های صریحاً تعریف‌شده می‌شود. شرایط اثبات و تأیید این flag متعلق به پذیرش است.
4. **آزاد:** نرخ معمولی بدون تخفیف فرهنگی.
5. **شب رزرو سوئیت:** هر شب اقامت بین check-in و check-out؛ check-out نیمه‌شب شب جدید محسوب نمی‌شود. حداقل یک شب الزامی است.
6. **سالن:** یک سالن مراسم مشترک برای عقد، عروسی، ختم، تعزیه و جلسه اداری. زمان‌های رزرو سالن باید روی هم نیفتند.
7. **پذیرایی:** هزینه سرانه مراسم طبق بسته انتخابی؛ همان نام پذیرایی نوشیدنی/غذای اضافه را مستقل نشان می‌دهد. سفارش غذای صریحاً انتخاب‌شده جدا از بسته سالن قابل بررسی است.
8. **سفارش غذا/نوشیدنی:** آیتم‌های جداگانه‌ای که می‌توانند به suite reservation، hall reservation یا reservation مستقل و زمان سفارش مشخص متصل شوند. مگر قاعده تخفیف صریحاً بگوید، تخفیف بخش‌ها روی هم stack نمی‌شود.
9. **فاکتور snapshot:** قیمت و تخفیف هر آیتم لحظه صدور روی فاکتور ذخیره می‌شود؛ تغییر pricing config بعداً فاکتورهای صادرشده را بی‌سابقه تغییر نمی‌دهد. فاکتور پیش‌نویس پیش از صدور طبق قیمت فعلی دوباره محاسبه می‌شود.

## 5. نقش‌ها و مجوزها

### 5.1 Admin / پذیرش

- ورود با username و password؛ logout؛ تغییر رمز؛ بازیابی رمز از صفحه فراموشی رمز.
- ایجاد، مشاهده، جستجو، ویرایش، تأیید، لغو و پیگیری رزروها.
- بررسی ظرفیت و تداخل تقویم، انتخاب سوئیت/سالن، انتخاب بسته و flag فرهنگی.
- افزودن آیتم‌های غذا/نوشیدنی و تنظیم تعداد.
- مشاهده پیش‌نمایش فاکتور، صدور فاکتور، چاپ/PDF، اصلاح مجاز، ثبت پرداخت دریافت‌شده خارج از سیستم اگر پیاده‌سازی شود.
- مشاهده گزارش‌های رزرو، درآمد و منو، و audit history.

### 5.2 مهمان

- حساب سامانه ندارد و هیچ دسترسی API یا panel ندارد.
- اطلاعات او فقط توسط پذیرش وارد می‌شود.
- هیچ authorization برای ویرایش رزرو یا فاکتور به مهمان واگذار نمی‌شود.

## 6. داده‌های اصلی

### 6.1 Suite

`id`, `number`, `beds`, `capacity`, `vip`, `bathroomInside`, `bathroomOutside`, `active`, `name` اختیاری. ظرفیت به تعداد تخت اشاره می‌کند؛ ظرفیت اضافه مهمان یا child policy در ورودی تعریف نشده و نباید اختراع شود. `capacity` باید با `beds` هم‌خوان باشد.

### 6.2 SuitePricing

`suiteId`, `freePerNight`, `farhangianPerNight`, `currency`, `effectiveFrom`, `effectiveTo` اختیاری. قیمت seed اولیه در بخش 7 است. `farhangianPerNight = freePerNight - culturalDiscountPerNight` برای سوئیت‌های فعلی. قیمت‌گذاری جدید باید در config نسخه‌بندی شود.

### 6.3 SuiteReservation

- `id`, `suiteId`, `checkIn`, `checkOut`, `nights`, `guestName`, `guestPhone`, `nightlyRate`, `farhangian`, `total`, `status`, `notes`, `createdAt`, `updatedAt`.
- `checkIn < checkOut`, `nights >= 1`, `nightlyRate` snapshot per night.
- جزئیات نرخ هر شب اگر قیمت متغیر باشد در `SuiteReservationNight` ذخیره شود.
- `status`: `Draft`, `Confirmed`, `CheckedIn`, `CheckedOut`, `Cancelled`, `NoShow`. انتقال‌های مجاز باید در domain و DB transaction کنترل شود. بازه‌های `Cancelled` و `NoShow` نباید ظرفیت سوئیت را اشغال کنند.
- هیچ دو رزرو فعال نمی‌توانند برای یک سوئیت بازه‌های شب‌های هم‌پوشان داشته باشند. بازه check-in/check-out نیمه‌باز `[checkIn, checkOut)` است.

### 6.4 HallReservation

- `id`, `eventType`, `title`, `guestName`, `guestPhone`, `startAt`, `endAt`, `durationHours`, `attendees`, `package`, `farhangian`, `meals`, `refreshments`, `notes`, `status`, `total`, `createdAt`, `updatedAt`.
- `eventType`: `Aghd`, `Wedding`, `Khatm`, `Tazieh`, `OfficialMeeting`; در UI فارسی: عقد، عروسی، ختم، تعزیه، جلسه اداری.
- `package`: `CeremonyWithoutFood`, `CeremonyWithFood`, `OfficialMeeting`. انواع عقد/عروسی/ختم/تعزیه می‌توانند package مراسم داشته باشند؛ OfficialMeeting فقط با eventType=OfficialMeeting است.
- `startAt < endAt`, `durationHours > 0`, `attendees >= 1`. زمان‌ها UTC ذخیره و برای کاربر به زمان محلی `Asia/Tehran` نمایش داده می‌شوند.
- `status`: `Draft`, `Confirmed`, `Completed`, `Cancelled`. بازه `[startAt, endAt)` برای یک سالن نباید با رزرو فعال دیگری overlap شود؛ رزروهای cancelled ظرفیت را آزاد می‌کنند.
- سایر آیتم‌های غذا/نوشیدنی در `OrderItem` با hallReservationId متصل می‌شوند و جداگانه snapshot قیمت و تخفیف دارند.

### 6.5 OrderItem

`id`, `orderId` یا FK مستقیم reservation، `itemType=Food|Drink`, `itemCode`, `name`, `unitPrice`, `quantity`, `subtotal`, `discount`, `total`, `farhangian`, `notes`. `quantity` integer مثبت. قیمت‌ها snapshot می‌شوند. انتخاب‌های غذا دقیقاً `CheloKabab`, `CheloMorgh`, `JoojehKabab`, `Vaziri` و نوشیدنی `Soda`, `MineralWater` هستند.

### 6.6 Invoice

`invoiceNumber`, `reservationReferences`, `guestName`, `farhangian`, `issuedAt`, `items`, `subtotal`, `discounts`, `total`, `currency`, `notes`, `paymentStatus` اختیاری. مبلغ‌ها integer Toman. `invoiceNumber` unique. فاکتور پیش‌نویس را می‌توان recalc کرد؛ فاکتور صادرشده immutable یا با correction document اصلاح شود. `paymentStatus` در سناریوی پایه فقط `Unpaid/Paid` خارج از درگاه آنلاین است.

### 6.7 Admin و Audit

یک `Admin` record با `id`, `username`, `passwordHash`, `createdAt`, `lastLoginAt`, `passwordResetTokenHash`, `passwordResetExpiresAt`. رمز plain text ذخیره نمی‌شود. `AuditLog` برای create/update/cancel/invoice/pricing/auth مهم شامل actor=admin، timestamp، entity، id، action، before/after امن و reason. `AuditLog` append-only است. Registration route وجود ندارد.

## 7. قیمت‌گذاری دقیق

### 7.1 سوئیت‌ها

**واحد اصلی سوئیت‌ها:** مبالغ سطرهای زیر به **هزار تومان** است. نرخ نهایی هر شب در سامانه به تومان convert می‌شود. ستون **آزاد** نرخ عادی و **فرهنگی** نرخ برای مهمان فرهنگی است. همه مبالغ نهایی invoice به تومان گزارش می‌شوند.

| سوئیت | تخت | دستشویی | نوع | آزاد / هر شب | فرهنگی / هر شب |
|---:|---:|---|---|---:|---:|
| 1 | 3 | داخل | VIP | 1300 | 1100 |
| 2 | 2 | داخل | — | 900 | 700 |
| 3 | 2 | داخل | — | 900 | 700 |
| 4 | 2 | بیرون | — | 800 | 600 |
| 5 | 2 | بیرون | — | 800 | 600 |
| 6 | 3 | داخل | VIP | 1300 | 1100 |
| 7 | 3 | داخل | VIP | 1300 | 1100 |
| 8 | 2 | داخل | — | 900 | 700 |
| 9 | 2 | داخل | — | 900 | 700 |
| 10 | 2 | داخل | — | 900 | 700 |
| 11 | 2 | داخل | — | 900 | 700 |
| 12 | 4 | داخل | VIP | 1500 | 1300 |
| 13 | 4 | داخل | VIP | 1500 | 1300 |

تعداد: ۸ سوئیت ۲تخته + ۳ سوئیت ۳تخته VIP + ۲ سوئیت ۴تخته VIP = **۱۳ سوئیت**.

**تخفیف فرهنگی سوئیت:**

- برای هر شب یک سوئیت، نرخ فرهنگی = نرخ آزاد - **۲۰۰ هزار تومان**، که دقیقاً با ستون فرهنگی جدول بالا می‌خواند.
- مبلغ تخفیف فرهنگی سوئیت برای هر شب = **۲۰۰٬۰۰۰ تومان**.
- این تخفیف یک‌بار روی نرخ سوئیت اعمال می‌شود؛ تخفیف دیگری به‌صورت پنهان روی نرخ سوئیت افزوده نمی‌شود.
- نکته متن ورودی: یک بار «قیمت‌ها به هزار تومان» و یک بار «تخفیف فرهنگی هر شب ۲۰۰ تومان» نوشته شده است. این PRD بر اساس جدول صریح قیمت‌ها، ۲۰۰ را در واحد هزار تومان تفسیر کرده است؛ تأیید نهایی لازم است.

### 7.2 غذا

تخفیف فرهنگی غذا: **۱۰٪**، بالاترین precision integer Toman و rounding با `ROUND_HALF_UP` به تومان کامل، مگر سیاست rounding جداگانه تعیین شود.

| غذا | کد | قیمت واحد ورودی | نوع قیمت | تخفیف فرهنگی |
|---|---|---:|---|---:|
| چلوکباب | CheloKabab | 600 | قیمت هر نفر/واحد طبق ورودی؛ واحد پول نیازمند تأیید است | 10% |
| چلو مرغ | CheloMorgh | 400 | قیمت هر نفر/واحد طبق ورودی؛ واحد پول نیازمند تأیید است | 10% |
| جوجه‌کباب | JoojehKabab | 500 | قیمت هر نفر/واحد طبق ورودی؛ واحد پول نیازمند تأیید است | 10% |
| وزیری | Vaziri | 700 | قیمت هر نفر/واحد طبق ورودی؛ واحد پول نیازمند تأیید است | 10% |

قیمت منوی پایه باید به integer Toman seed شود. تا زمانی که واحد مبلغ ورودی برای غذا تأیید نشود، نباید بی‌سابقه آن را «تومان» یا «هزار تومان» در نظر گرفت. نام «چلو مرغ» دقیقاً همین است و نام مستعار جدید لازم نیست. قیمت‌گذاری per-person یا per-package باید پیش از implementation شفاف شود؛ طبق ورودی فعلی «هر نفر» تنها فرض امن است.

### 7.3 نوشیدنی

| نوشیدنی | کد | قیمت واحد | واحد مبلغ | تخفیف فرهنگی جداگانه |
|---|---|---:|---|---:|
| نوشابه | Soda | 55000 | **تومان** | 0% مگر تخفیف بسته سالن مجاز باشد |
| آب معدنی | MineralWater | 40000 | **تومان** | 0% مگر تخفیف بسته سالن مجاز باشد |

قیمت نوشابه **۵۵٬۰۰۰ تومان** و قیمت آب معدنی **۴۰٬۰۰۰ تومان** است. این عدد‌ها را نباید به‌عنوان هزار تومان خواند. `unitPrice` integer Toman خواهد بود. تخفیف فرهنگی غذا فقط روی غذا اعمال می‌شود؛ تخفیف نوشیدنی تنها اگر بخش سالن صریحاً همان را شامل شود اعمال می‌شود.

### 7.4 سالن مراسم

قیمت‌های زیر عددهای دقیق ورودی هستند. بخش ورودی فقط برای سوئیت‌ها واحد «هزار تومان» تکرار کرده است؛ **واحد مبلغ سالن نیازمند تأیید است**. جدول به‌صورت مقدار ورودی حفظ شده است و تا تأیید واحد، conversion به integer Toman قطعی نیست. تخفیف فرهنگی مراسم **۱۰٪** است.

#### مراسم عقد / عروسی / ختم / تعزیه

| بسته | هزینه ساعتی | هزینه سرانه پذیرایی | غذا | شرایط |
|---|---:|---:|---|---|
| مراسم بدون غذا | 2500 هر ساعت | 30000 هر نفر | ندارد؛ غذا اگر لازم باشد جداگانه سفارش می‌شود | hall hourly + attendees × per-person refreshments |
| مراسم با غذا | **ساعتی صفر** | 50000 هر نفر | غذا و آنچه در بسته شامل است؛ در source آیتم‌های جداگانه بعداً محاسبه می‌شوند | attendees × per-person amount + meal charges |

- بسته بدون غذا: `hallBase = durationHours × 2500 + attendees × 30000`.
- بسته با غذا: `hallBase = 0 + attendees × 50000 + selectedMeals/addOns - duplicates`; هزینه ساعتی سالن صفر است. قیمت غذای جداگانه فقط اگر explicitly add-on باشد اضافه می‌شود و آیتم هم‌زمان دوبار شمرده نمی‌شود.
- هزینه سرانه سالن و هزینه غذای per-person سالن جدا از `OrderItem`های مستقل تفکیک می‌شوند تا double counting شناسایی شود.

#### جلسه اداری

| بسته | هزینه ساعتی | پذیرایی/غذا |
|---|---:|---|
| OfficialMeeting | 1000 هر ساعت | پیش‌فرض ندارد؛ فقط آیتم‌های صریحاً سفارش‌شده اضافه می‌شوند |

`hallBase = durationHours × 1000 + explicitAddOns`.

### 7.5 فرمول فاکتور

```text
SuiteTotal =
  sum(for each reservation night:
        selected free/farhangian nightly rate)
SuiteDiscount =
  sum(freeNightlyRate - farhangianNightlyRate for each night) if farhangian

FoodBase = sum(food.unitPrice × food.quantity)
FoodDiscount = FoodBase × 10% if farhangian and food discount applies
FoodTotal = FoodBase - FoodDiscount

DrinksBase = sum(drink.unitPrice × drink.quantity)
DrinkDiscount = DrinksBase × configuredRate if explicitly configured
DrinksTotal = DrinksBase - DrinkDiscount

HallBase = package-specific hall charges + per-person charges + hall meal charges + explicit add-ons
HallDiscount = HallBase × 10% if farhangian and hall discount applies
HallTotal = HallBase - HallDiscount

InvoiceSubtotal = pre-discount amounts across suite + food + drinks + hall + other explicit charges
InvoiceDiscounts = SuiteDiscount + FoodDiscount + DrinkDiscount + HallDiscount + explicit discounts
InvoiceTotal = InvoiceSubtotal - InvoiceDiscounts
```

قواعد ترکیب تخفیف برای جلوگیری از double discount:

1. نرخ سوئیت آزاد/فرهنگی یکی انتخاب می‌شود؛ تخفیف ۲۰۰ هزارتومانی سوئیت همان اختلاف دو نرخ است و دوباره کسر نمی‌شود.
2. غذای متصل به **مراسم با غذا** زیر تخفیف مراسم است؛ تخفیف غذای جداگانه دوباره اعمال نمی‌شود. غذای جداگانه خارج از بسته سالن می‌تواند تخفیف غذای فرهنگی خود را بگیرد.
3. نوشیدنی وارد تخفیف غذای ۱۰٪ نمی‌شود. ورود آن به تخفیف مراسم فقط اگر package source صریحاً شامل نوشیدنی باشد و در `HallBase` از قبل شمرده نشده باشد.
4. تخفیف فرهنگی سوئیت، غذا و مراسم هر کدام فقط یک‌بار روی component مربوطه اعمال می‌شود. stacking تخفیف‌های دیگر بدون policy جداگانه ممنوع است.
5. `subtotal` مبلغ پیش از discount و `total` مبلغ پس از discount است. هیچ tax/service charge بدون تأیید اضافه نمی‌شود.
6. discount percentage روی integer Toman؛ rounding `ROUND_HALF_UP` به تومان کامل و total به‌صورت `subtotal - discount`. `subtotal`, `discount`, `total` باید با sum ردیف‌ها reconcile شوند.

## 8. نیازمندی‌های کارکردی

قرارداد M = نسخه اولیه، S = مرحله بعد.

### 8.1 احراز هویت و دسترسی (M)

| ID | نیازمندی |
|---|---|
| FR-AUTH-001 | سامانه فقط یک admin تک‌کاربره داشته باشد و login عمومی/register نداشته باشد. |
| FR-AUTH-002 | Login با نام کاربری و رمز عبور، پیام خطای فارسی، logout و session امن ارائه شود. |
| FR-AUTH-003 | Session HTTP-only، secure در production، expiry، CSRF و rate limiting برای login/reset در نظر گرفته شود. |
| FR-AUTH-004 | همه API و UIهای مدیریتی سمت سرور authorization برای admin الزامی کنند؛ تک‌کاربره بودن جای authorization را نمی‌گیرد. |
| FR-AUTH-005 | **Forgot password:** صفحه `register.html` یا معادل Next.js `/forgot-password` به درخواست بازیابی رمز برای username/email admin تبدیل شود. صفحه ثبت‌نام نباشد. |
| FR-AUTH-006 | توکن reset تصادفی، hash شده، یک‌بار مصرف، زمان انقضا کوتاه و rate limit داشته باشد. روش تحویل reset باید تأیید شود (email، secure admin reset یا runbook). |
| FR-AUTH-007 | تغییر رمز، hash با الگوریتم امن (مثلاً Argon2id یا scrypt)، session revocation و پیام موفقیت/خطای فارسی داشته باشد. |

### 8.2 مدیریت سوئیت‌ها و رزرو (M)

| ID | نیازمندی |
|---|---|
| FR-SUITE-001 | ۱۳ سوئیت با شماره، ظرفیت، تخت، VIP، نوع دستشویی و نرخ‌های seed بخش 7 ایجاد شوند. |
| FR-SUITE-002 | ادمین بتواند تقویم/لیست رزروها را بر اساس سوئیت، بازه تاریخ، وضعیت، مهمان، شماره سوئیت و flag فرهنگی جستجو/فیلتر کند. |
| FR-SUITE-003 | رزرو checkIn/checkOut، نام، تلفن، سوئیت، flag فرهنگی، notes و status داشته باشد. |
| FR-SUITE-004 | `nights = checkOut - checkIn`، `nights >= 1`، checkIn/checkOut معتبر تاریخ property-local و checkIn < checkOut الزامی باشد. |
| FR-SUITE-005 | سیستم ظرفیت را با نیاز مهمان، اگر تعداد مهمان ورودی شود، با `beds` چک کند؛ ظرفیت اضافه اختراع نشود. |
| FR-SUITE-006 | سیستم تداخل checkIn/checkOut برای هر سوئیت را check کند؛ back-to-back checkout/check-in مجاز باشد. |
| FR-SUITE-007 | دو درخواست هم‌زمان برای یک سوئیت/بازه نتوانند هم‌زمان رزرو overlapping ایجاد کنند. |
| FR-SUITE-008 | نرخ هر شب بین `freePerNight` و `farhangianPerNight` بر اساس flag انتخاب شود؛ rate snapshot ذخیره شود. |
| FR-SUITE-009 | فاکتور سوئیت `sum(nightlyRate)`, `discount`, `total` را خودکار محاسبه و recalc کند. |
| FR-SUITE-010 | ویرایش رزرو دوباره overlap، capacity و price را check کند و با transaction انجام شود. |
| FR-SUITE-011 | Cancelled/NoShow reservations ظرفیت را آزاد کنند؛ history و audit حذف نشود. |
| FR-SUITE-012 | لغو، edit، check-in/check-out و status transitions فقط با قواعد domain مجاز باشند. |

### 8.3 سالن مراسم (M)

| ID | نیازمندی |
|---|---|
| FR-HALL-001 | event types عقد، عروسی، ختم، تعزیه، جلسه اداری پشتیبانی شوند. |
| FR-HALL-002 | تاریخ/زمان شروع/پایان، duration hours، attendees، title، guest info، notes، flag فرهنگی و status ثبت شود. |
| FR-HALL-003 | packages CeremonyWithoutFood، CeremonyWithFood و OfficialMeeting با قواعد بخش 7 محاسبه شوند. |
| FR-HALL-004 | برای عقد/عروسی/ختم/تعزیه، without-food هزینه hourly + per-person پذیرایی بگیرد؛ with-food hourly=0 + per-person + meals طبق source و add-ons محاسبه کند. |
| FR-HALL-005 | OfficialMeeting hourly هزینه خود را بگیرد و add-ons را فقط با سفارش صریح اضافه کند. |
| FR-HALL-006 | تخفیف فرهنگی hall = 10% روی components مجاز بدون double discount. |
| FR-HALL-007 | تداخل زمانی سالن را check کند؛ half-open `[start,end)` و back-to-back allowed. |
| FR-HALL-008 | concurrent requests دو event هم‌پوشان روی یک سالن نتوانند confirm شوند. |
| FR-HALL-009 | edit/cancel و status transitions recalc و re-check کنند؛ cancelled events hall را آزاد کنند. |
| FR-HALL-010 | حداقل و حداکثر duration، holiday schedule، setup/cleanup buffer و capacity تنها اگر تعریف شوند enforce شوند؛ چیزی از خود ساخته نشود. |

### 8.4 غذا و نوشیدنی (M)

| ID | نیازمندی |
|---|---|
| FR-FOOD-001 | Food codes CheloKabab (چلوکباب), CheloMorgh (چلو مرغ), JoojehKabab (جوجه‌کباب), Vaziri (وزیری) با قیمت seed بخش 7 ارائه شود. |
| FR-FOOD-002 | Drink codes Soda (نوشابه), MineralWater (آب معدنی) با قیمت 55000 و 40000 Toman ارائه شود. |
| FR-FOOD-003 | quantity integer مثبت، unitPrice snapshot، subtotal، discount، total per item حساب شود. |
| FR-FOOD-004 | Food discount Farhangian=10%؛ flag invoice/order مشخص باشد؛ discount calculation server-side انجام شود، نه فقط browser. |
| FR-FOOD-005 | Food و drinks می‌توانند به suite/hall/independent reservation و زمان سفارش متصل شوند. |
| FR-FOOD-006 | validation نام آیتم، quantity، price، total و overflow integer انجام شود. |
| FR-FOOD-007 | itemهای hall with-food با آیتم‌های جداگانه reconciliation شوند تا duplicate یا discount double application نشود. |

### 8.5 فاکتور (M)

| ID | نیازمندی |
|---|---|
| FR-INV-001 | فاکتور خودکار شامل جزئیات suite nights، hall duration/attendees/package، food/drink items، unit price، quantity، subtotal، discounts، total باشد. |
| FR-INV-002 | subtotal/discount/total به integer Toman، server-side، deterministic و reproducible محاسبه شود. |
| FR-INV-003 | flag `farhangian` روی invoice و components مشخص باشد؛ تخفیف‌های هر بخش جداگانه نمایش داده شود. |
| FR-INV-004 | قواعد no-double-discount و rounding بخش 7 اجرا شود. |
| FR-INV-005 | snapshot pricing و rate details هنگام صدور فاکتور ذخیره شود. |
| FR-INV-006 | preview، print-friendly Persian invoice، invoice number، issuedAt، guest info، admin notes و totals درست render شود. |
| FR-INV-007 | recalculation پس از edit، add/remove item، change quantity، change package، change farhangian و change reservation duration/attendees انجام شود. |
| FR-INV-008 | تغییر pricing config روی invoiceهای issued snapshot effect نداشته باشد. |
| FR-INV-009 | API response و UI همان subtotal/discount/total را نشان دهند؛ client محاسبه موازی معتبر نیست. |
| FR-INV-010 | هیچ tax/service/addOn بدون requirement صریح اضافه نشود. |

### 8.6 ادمین، تغییرات و گزارش (S برای موارد غیراصلی، M برای audit پایه)

| ID | نیازمندی |
|---|---|
| FR-ADM-001 | dashboard تعداد سوئیت‌های اشغال/آزاد، رزروهای امروز، سالن، check-in/check-out، order counts و revenue. |
| FR-ADM-002 | list views، filters، sorting، pagination و empty/loading/error states. |
| FR-ADM-003 | pricing config editing برای suite/food/drink/hall و discount percentages، با validation و audit. |
| FR-ADM-004 | مشاهده کامل history و audit log؛ cancellation reason و edit reason. |
| FR-ADM-005 | export CSV/PDF، daily/monthly sales، occupancy، menu sales و hall utilization در S. |
| FR-ADM-006 | backup/restore و secure admin recovery در production. |

## 9. User Journeys

### 9.1 رزرو سوئیت

1. Admin login.
2. انتخاب «رزرو سوئیت».
3. ورود check-in/check-out.
4. سیستم سوئیت‌های active و non-overlapping با ظرفیت لازم را نمایش می‌دهد؛ مثال نمایش همه ۱۳ سوئیت فقط اگر همه available باشند.
5. Admin سوئیت (مثلاً سوئیت ۴، ۲تخته دستشویی بیرون)، مهمان، flag فرهنگی و آیتم‌های اختیاری را انتخاب می‌کند.
6. سیستم nightlyRate، nights، discount، total را نشان می‌دهد.
7. Confirm transaction؛ اگر conflict پیش آمده `409 Conflict` و پیام فارسی نمایش داده می‌شود.
8. invoice preview/print و reservation history.

**مثال قیمت کاملاً مشخص:** سوئیت ۴، یک شب، مهمان فرهنگی، بدون غذا/نوشیدنی:

- آزاد: ۸۰۰٬۰۰۰ تومان.
- فرهنگی: ۶۰۰٬۰۰۰ تومان.
- اختلاف = تخفیف ۲۰۰٬۰۰۰ تومان.
- total فرهنگی = **۶۰۰٬۰۰۰ تومان**.
- اگر نوشابه یک عدد هم سفارش شود، ۵۵٬۰۰۰ تومان اضافه شود؛ total = **۶۵۵٬۰۰۰ تومان**، مگر discount دیگری صریح باشد.

### 9.2 رزرو سالن بدون غذا

1. Admin event type و یکی از عقد/عروسی/ختم/تعزیه را انتخاب می‌کند.
2. زمان، hours، attendees، flag فرهنگی و WithoutFood را وارد می‌کند.
3. `hallBase = hours × 2500 + attendees × 30000` طبق واحد confirmed.
4. Farhangian discount=10%.
5. extra food/drinks فقط explicitly added.
6. conflict check + transaction + invoice.

### 9.3 رزرو سالن با غذا

1. Admin event type، WithFood، attendees، hours، meals/addOns و flag فرهنگی را وارد می‌کند.
2. hall hourly=0.
3. per-person=50000 per attendee.
4. meals/addOns را add و duplicates را avoid می‌کند.
5. Farhangian discount=10% بدون stacking با discount غذای جداگانه.
6. conflict check + invoice.

### 9.4 جلسه اداری

1. eventType=OfficialMeeting، hours، attendees optional برای invoice، time، flag فرهنگی.
2. hourly rate=1000.
3. هیچ پذیرایی/غذای implicit وجود ندارد.
4. addOns فقط explicitly selected.
5. Farhangian discount=10% روی components مجاز.
6. conflict check + invoice.

### 9.5 سفارش غذا و نوشیدنی

1. Admin reservation یا سفارش مستقل انتخاب می‌کند.
2. یک یا چند food/drink item و quantity.
3. server unitPrice snapshot و subtotal می‌گیرد.
4. اگر Farhangian، food discount=10% طبق anti-double-discount rules.
5. drinks/addOns و total reconcile.
6. print invoice.

### 9.6 فراموشی رمز

1. Admin در login «رمز عبور را فراموش کرده‌اید؟» را انتخاب می‌کند.
2. username/email مجاز را وارد می‌کند.
3. سامانه response عمومی می‌دهد و token/link را از طریق channel تأیید‌شده می‌فرستد.
4. Admin password جدید و confirmation وارد می‌کند.
5. token validation، expiry، single-use، rate limit و session revocation.

## 10. قواعد کسب‌وکار

- **BR-001:** فقط admin رزرو و فاکتور ایجاد/ویرایش می‌کند.
- **BR-002:** نرخ‌ها integer Toman، مثبت یا صفر هستند؛ discount percentage معتبر 0 تا 100 است مگر policy بیشتر باشد. negative total مجاز نیست.
- **BR-003:** flag `farhangian` per reservation/order/invoice از server خوانده می‌شود؛ client نمی‌تواند discount دلخواه ارسال کند.
- **BR-004:** discount server-side recompute می‌شود و از `subtotal`, `discount`, `total`, item totals reconciliation لازم دارد.
- **BR-005:** تخفیف سوئیت per night است و snapshot nightly Free/Farhangian rates ذخیره می‌شود.
- **BR-006:** تخفیف غذا و مراسم هر کدام 10% و بدون stacking در مسیرهای بخش 7.
- **BR-007:** suite availability half-open nightly interval `[checkIn,checkOut)`؛ hall availability half-open timestamp interval `[startAt,endAt)`.
- **BR-008:** active conflicts همان reservation در update نباید خود را conflict کند.
- **BR-009:** cancelled/noShow/completed availability semantics صریح باشد؛ cancelled همیشه releases reservation.
- **BR-010:** history append-only؛ cancel و edit حذف رکورد نیست.
- **BR-011:** timezone property `Asia/Tehran`; persistence UTC; suite check-in/out property-local dates.
- **BR-012:** pricing source versioned؛ issued invoices immutable snapshot.
- **BR-013:** user-facing errors Persian و field-level validation؛ API errors stable code + message + fieldErrors.
- **BR-014:** no price unit or discount condition may be inferred silently; conflicts in source resolved in writing before implementation.

## 11. نیازهای غیرکارکردی

### Security & Privacy

- NFR-SEC-001: HTTPS production، secure session، HTTP-only cookie، CSRF، server authorization.
- NFR-SEC-002: passwords hashed؛ no secrets in repo/logs; `.env` ignored; safe logs.
- NFR-SEC-003: rate limit login/password reset/sensitive admin operations.
- NFR-SEC-004: SQL injection prevention، input validation، output safe rendering، dependency security.
- NFR-SEC-005: audit sensitive changes; no logging of passwords/tokens/full private data.
- NFR-SEC-006: backups encrypted، restore tested، principle of least privilege.

### Reliability & Data Integrity

- NFR-REL-001: reservation create/edit/cancel transactional.
- NFR-REL-002: PostgreSQL exclusion constraints or equivalent race-safe mechanism for suite + hall conflicts.
- NFR-REL-003: concurrency tests for overlapping reservations and simultaneous submissions.
- NFR-REL-004: invoice recalculation consistent after edits; no partial invoice saves.
- NFR-REL-005: migration reversible/rollback plan; backup before production migration.
- NFR-REL-006: retries safe/idempotent for create reservation/invoice where transport failure occurs.

### Performance

- NFR-PERF-001: common reservation queries p95 < 500 ms under expected single-user load.
- NFR-PERF-002: calendar/list pagination and indexes on reservation ranges, status, suiteId, timestamps.
- NFR-PERF-003: reasonable production build/lint/test CI.

### Usability & Accessibility

- NFR-UX-001: Persian RTL, Vazir font if licensed/available, readable responsive design.
- NFR-UX-002: labels for every field، keyboard access، focus، error association، contrast.
- NFR-UX-003: WCAG 2.2 AA target.
- NFR-UX-004: loading/empty/error/success states; confirmation for cancel/destructive edits.
- NFR-UX-005: invoice print-friendly output.

### Maintainability

- NFR-MAINT-001: modular monolith boundaries `auth`, `suites`, `hall`, `orders`, `pricing`, `invoices`, `admin`, `audit`.
- NFR-MAINT-002: pure pricing functions with unit tests; no duplicated pricing logic in UI.
- NFR-MAINT-003: Prisma/Drizzle/Knex/other ORM selection and exact migration tooling recorded in ADR; no silent `create_all`.
- NFR-MAINT-004: timezone/date handling centralized.

## 12. API baseline (implementation contract, not currently implemented)

Prefix `/api/v1`. JSON responses/errors. Authentication required except login/password-reset start/complete. Exact schemas in FEATURE SPEC/PLAN.

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/password-reset/request`
- `POST /api/v1/auth/password-reset/complete`
- `GET /api/v1/suites`
- `GET /api/v1/suites/availability`
- `GET /api/v1/suite-reservations`
- `POST /api/v1/suite-reservations`
- `GET /api/v1/suite-reservations/:id`
- `PATCH /api/v1/suite-reservations/:id`
- `POST /api/v1/suite-reservations/:id/cancel`
- `GET /api/v1/hall-reservations`
- `GET /api/v1/hall-reservations/availability`
- `POST /api/v1/hall-reservations`
- `GET /api/v1/hall-reservations/:id`
- `PATCH /api/v1/hall-reservations/:id`
- `POST /api/v1/hall-reservations/:id/cancel`
- `GET /api/v1/menu`
- `GET /api/v1/order-items`
- `POST /api/v1/order-items`
- `PATCH /api/v1/order-items/:id`
- `DELETE /api/v1/order-items/:id`
- `GET /api/v1/invoices/:id`
- `POST /api/v1/invoices`
- `GET /api/v1/pricing`
- `PATCH /api/v1/pricing`
- `GET /api/v1/reports`

`DELETE order-items` means deleting an order line, not deleting reservation history; user request not to delete old repository files is separate from product behavior.

## 13. Acceptance Criteria

1. **AC-SUITE-001:** seed contains exactly suites 1–13 and correct per-suite beds, VIP, bathroom, Free/Farhangian rates.
2. **AC-SUITE-002:** suites 4,5 are 2-bed outside-bathroom 800/600; 4+5 + 2,3,8,9,10,11 2-bed inside + 1,6,7 3-bed VIP + 12,13 4-bed VIP partition is complete.
3. **AC-SUITE-003:** suite 1 night Free=1,300,000 Toman / Farhangian=1,100,000; suite 4 Free=800,000 / Farhangian=600,000; suite 12 Free=1,500,000 / Farhangian=1,300,000.
4. **AC-SUITE-004:** one-night Farhangian suite 4 invoice=600,000; +Soda one=655,000.
5. **AC-SUITE-005:** non-overlap and back-to-back reservations; concurrent overlap rejected; cancelled frees suite.
6. **AC-SUITE-006:** Free/Farhangian per-night and `nights` totals correct; snapshot retained.
7. **AC-HALL-001:** Aghd, Wedding, Khatm, Tazieh, OfficialMeeting accepted with Persian labels; other event types rejected.
8. **AC-HALL-002:** WithoutFood formula and WithFood formula correct, hourly=0 for WithFood; OfficialMeeting hourly=1000 and no implicit per-person.
9. **AC-HALL-003:** Farhangian=10%, no double discount; conflict + concurrency + cancellation tests.
10. **AC-HALL-004:** exact source numbers 2500/30000, 50000, 1000 preserved; unit tests verify selected interpretation; contradictions in source are explicitly resolved.
11. **AC-FOOD-001:** CheloKabab=600, CheloMorgh=400, JoojehKabab=500, Vaziri=700 source values; Persian labels correct.
12. **AC-FOOD-002:** Farhangian food discount=10%; quantities, totals and rounding correct; no discount on suite + food accidental overlap.
13. **AC-DRINK-001:** Soda=55,000 Toman; MineralWater=40,000 Toman; quantities and totals correct; no implicit food discount.
14. **AC-INV-001:** subtotal, discounts itemized, total, print, snapshot, recalc tests all pass; total never negative; no taxes added.
15. **AC-AUTH-001:** no registration; single admin; login Persian; logout; auth checks; ForgotPassword instead of Register.
16. **AC-STANDALONE-001:** standalone login brand=خانه معلم; title=ورود به پنل مدیریت; username=نام کاربری; password=رمز عبور.
17. **AC-PROJECT-001:** README/PRD/SRS/AGENTS/Task-List no longer teach delivery-app domain; `package.json.name=khane-moallem`; `README` says khane-moallem.
18. **AC-PROJECT-002:** no repository files deleted; obsolete files only listed for separate approval.
19. **AC-TYPE-001:** lint/typecheck/unit/integration/E2E tests added according to repo setup and run before release.

## 14. نقشه F-### برای Task-List

| Feature | عنوان |
|---|---|
| F-001 | Foundation Next.js/Node.js/PostgreSQL |
| F-002 | Single-admin identity/login/session/password-reset |
| F-003 | Suite inventory + pricing seed + reservations |
| F-004 | Hall reservations + packages |
| F-005 | Food + drinks + order items |
| F-006 | Pricing engine + Farhangian discounts |
| F-007 | Invoices + print + snapshot + recalculation |
| F-008 | Admin dashboard + search/filter + calendar |
| F-009 | Reports + audit + backup |
| F-010 | Production hardening + tests + deployment |

F-002 دیگر RBAC customer/driver نیست؛ F-003 suite reservation است و F-004 hall reservation؛ محور delivery/driver/tracking/signature حذف شده است.

## 15. تصمیم‌های فنی پیشنهادی

- Next.js + Node.js + PostgreSQL.
- TypeScript.
- Modular monolith.
- PostgreSQL `EXCLUDE` constraint با `tstzrange` برای hall و `daterange` + `btree_gist` برای suites، یا transaction + row locks + overlap checks اگر exclusion constraint سخت‌گیرانه practical نباشد؛ ADR-0003 باید انتخاب نهایی را ثبت کند.
- Pure `calculatePricing()` function shared server-side; money integer; no floating-point money.
- immutable invoice items + invoice header totals.
- Audit log.
- ORM/migration tool pending selection; SQLite پیش‌فرض production/dev نیست.

## 16. اسناد و scaffold فعلی

این repo snapshot فعلاً docs + standalone prototype است. package.json minimal name=khane-moallem ایجاد شد. standalone login/register متن‌ها تغییر کرده‌اند اما backend واقعی ندارند. `register.html` نام فایل حفظ شده اما محتوا ForgotPassword است؛ برای rename physical file باید links و deployment references همزمان به `/forgot-password` یا `forgot-password.html` تغییر کنند. prototype test account غیر production است.

## 17. وضعیت اعتبارسنجی

هنوز app runtime و test suite در repo وجود ندارد. این PRD acceptance criteria و test strategy است، ادعای اینکه tests run شده‌اند نیست. اسناد بازنویسی شده‌اند؛ هیچ فایل قدیمی حذف نشده است.

## 18. سؤال‌های باز برای تکمیل PRD

پرسش‌های زیر باید قبل از implementation پاسخ یابند:

1. **واحد قیمت غذا:** ۶۰۰/۴۰۰/۵۰۰/۷۰۰ چلوکباب، چلو مرغ، جوجه‌کباب و وزیری به تومان، هزار تومان یا واحد دیگر هستند؟ قیمت per-person یا per-package؟
2. **واحد قیمت سالن:** 2500/30000/50000/1000 و قیمت مراسم بدون غذا/با غذا به تومان، هزار تومان یا واحد دیگر هستند؟
3. **معنی «تخفیف فرهنگی هر شب ۲۰۰ تومان» سوئیت:** طبق جدول احتمالاً ۲۰۰ هزارتومان است؛ واحد دقیق و مبنای تخفیف تأیید شود.
4. **مراسم با غذا:** کدام غذاها (چلوکباب/چلو مرغ/جوجه‌کباب/وزیری) و نوشیدنی‌ها دقیقاً در هر نفر ۵۰٬۰۰۰ یا مبلغ ورودی شامل است؟ مبلغ per-person کامل یا فقط پذیرایی؟
5. **ترکیب تخفیف:** برای Farhangian در hall with-food، آیا ۱۰٪ روی کل مراسم یک‌بار، یا جداگانه روی hall + food + drinks؟ هیچ stacking تا تأیید اعمال نمی‌شود.
6. **نوشیدنی:** آیا هزینه نوشابه/آب معدنی per unit، per person یا per table است؟ آیا در بسته‌های hall included است؟
7. **وضعیت فرهنگی:** Farhangian چه اسناد/شرایطی لازم دارد؟ آیا flag ادمین کافی است؟
8. **زمان اقامت:** check-in/check-out ساعت چه مقداری است؟ early check-in/late check-out، حداقل/حداکثر شب، سیاست cancellation/no-show چیست؟
9. **سالن:** ساعت کاری، حداقل/حداکثر ساعت، setup/cleanup، capacity جدا از تعداد نفر، holiday scheduling و event conflict policy چیست؟
10. **جلسه اداری:** attendees الزامی است؟ پذیرایی پیش‌فرض واقعاً صفر است؟ discount Farhangian به چه components اعمال می‌شود؟
11. **تعریف غذا:** «چلو مرغ» و «جوجه‌کباب» با چه نوشیدنی/نان/سایر آیتم‌هایی همراه‌اند؟ quantity per person یا per order است؟
12. **قیمت snapshot:** آیا فاکتورهای draft با pricing update recalc شوند یا فقط issued invoice snapshot کافی است؟
13. **پرداخت:** فقط `Unpaid/Paid` داخلی یا payment tracking بخشی؟ روش پرداخت، receipts، refunds و deposits خارج از حوزه مانده‌اند.
14. **Forgot password:** delivery channel چیست؟ admin email/username چه مقداری است؟ SMTP یا reset دستی runbook؟
15. **Initial admin:** username، recovery contact و initial password provisioning توسط environment/secret انجام شود؛ plain password در repo نگذارید. prototype admin/1234 فقط standalone است.
16. **Tax/service:** آیا service charge، tax، tip، rounding policy یا invoice numbering خاص وجود دارد؟
17. **Data retention:** سیاست retention برای cancelled reservations، invoices، audit logs، guest data و backups چیست؟
18. **Integrations:** printing، PDF provider، calendar، SMS/email، accounting، payment یا reporting integration لازم است؟
19. **Deployment:** hosting، domain، backup schedule، monitoring، RTO/RPO و release process چیست؟
20. **Legacy files:** پس از verification، فایل‌های قدیمی/irrelevant فقط با تأیید جداگانه قابل حذف‌اند؛ این PRD هیچ فایلی حذف نمی‌کند.
