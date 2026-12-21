# SRS — سامانه مدیریت خانه معلم

**محصول:** khane-moallem / خانه معلم  
**نوع:** وب‌اپلیکیشن تک‌کاربره، فقط Admin/پذیرش  
**نسخه:** 1.0  
**وضعیت:** Proposed  
**منبع نیازمندی‌ها و قیمت‌گذاری:** [`PRD.md`](PRD.md)

## 1. محدوده

سامانه باید موارد زیر را برای یک مجموعه خانه معلم ارائه کند:

1. مدیریت و رزرو ۱۳ سوئیت.
2. رزرو یک سالن مراسم.
3. سفارش غذا و نوشیدنی.
4. محاسبه خودکار فاکتور.
5. اعمال تخفیف فرهنگی طبق PRD.
6. ثبت، جستجو، ویرایش، لغو و چاپ رزروها/فاکتورها.
7. audit history.

ثبت‌نام عمومی، customer portal، چندکاربری، RBAC چندنقشه، پرداخت آنلاین، CRM و قابلیت‌های delivery/driver/tracking/signature محصول قبلی خارج از حوزه هستند.

## 2. نقش‌ها

| نقش | مجوزها |
|---|---|
| Admin / پذیرش | تنها کاربر؛ CRUD رزروها، order items، invoices، pricing؛ مشاهده calendar/report؛ password reset؛ cancel؛ audit. |

مهمان اطلاعاتی روی reservation دارد اما account یا permission سامانه ندارد. تمام endpointهای admin باید server-side authentication + authorization داشته باشند.

## 3. نیازمندی‌های کارکردی

### 3.1 Authentication

- FR-IDN-001: فقط یک admin با `username` و `passwordHash`.
- FR-IDN-002: Login Persian با فیلدهای نام کاربری و رمز عبور.
- FR-IDN-003: secure session، logout، expiry، rate limit، CSRF.
- FR-IDN-004: no registration endpoint/page.
- FR-IDN-005: **ForgotPassword** page به‌جای Register. `standalone/register.html` currently holds prototype content; target Next.js route `/forgot-password`.
- FR-IDN-006: one-time expiring password reset token، hash storage، session revocation، reset rate limit.
- FR-IDN-007: initial admin و reset delivery securely provisioned، secrets خارج repo.

### 3.2 Suites

- FR-SUITE-001: exactly suites 1..13 seeded.
- FR-SUITE-002: two-bed: 1? no—suites 2,3,4,5,8,9,10,11. Three-bed VIP: 1,6,7. Four-bed VIP: 12,13.
- FR-SUITE-003: suites 4,5 `bathroomOutside=true`, `bathroomInside=false`; all other listed suites `bathroomInside=true`.
- FR-SUITE-004: suite 1,6,7 `vip=true`, `beds=3`; suite 12,13 `vip=true`, `beds=4`; remaining `beds=2`.
- FR-SUITE-005: reservation fields in PRD §6.3.
- FR-SUITE-006: `checkIn`, `checkOut`, positive integer `nights`, valid timezone-local dates, `checkIn < checkOut`.
- FR-SUITE-007: rate per night = `freePerNight` or `farhangianPerNight` according to `farhangian`.
- FR-SUITE-008: cultural/source prices in PRD §7.1 converted to integer Toman.
- FR-SUITE-009: reservation total `sum(nightly rates) - suiteDiscount + linkedOrderTotals`, with no hidden charges; invoice components reconcile.
- FR-SUITE-010: no active overlap per suite; half-open nightly interval; back-to-back allowed.
- FR-SUITE-011: DB + application concurrency protection; conflict returns 409.
- FR-SUITE-012: active statuses listed in PRD; cancelled/noShow release availability; history retained.
- FR-SUITE-013: check capacity against `beds` only if `guestCount` exists; no invented occupancy rules.
- FR-SUITE-014: calendar/list/filter/search/pagination.

### 3.3 Hall

- FR-HALL-001: event types `Aghd`, `Wedding`, `Khatm`, `Tazieh`, `OfficialMeeting`.
- FR-HALL-002: Persian names عقد، عروسی، ختم، تعزیه، جلسه اداری.
- FR-HALL-003: timestamps `startAt`, `endAt`, `durationHours`, `attendees`, `guestName`, `guestPhone`, `title`, `notes`.
- FR-HALL-004: packages `CeremonyWithoutFood`, `CeremonyWithFood`, `OfficialMeeting`.
- FR-HALL-005: ceremonies package CeremonyWithoutFood/CeremonyWithFood; OfficialMeeting only for official meeting.
- FR-HALL-006: reservation fields in PRD §6.4.
- FR-HALL-007: no active timestamp overlap; half-open interval; back-to-back allowed; DB + app protection; conflict 409.
- FR-HALL-008: timezone UTC storage + `Asia/Tehran` presentation.
- FR-HALL-009: `startAt < endAt`, `durationHours > 0`, `attendees >= 1`.
- FR-HALL-010: cancellation releases hall; no history deletion.
- FR-HALL-011: no invented opening hours/minimum duration/setup/cleanup/capacity; enforce only after product confirmation.

### 3.4 Food & Drinks

- FR-FOOD-001: menu Food `CheloKabab`, `CheloMorgh`, `JoojehKabab`, `Vaziri`.
- FR-FOOD-002: Persian labels چلوکباب، چلو مرغ، جوجه‌کباب، وزیری.
- FR-FOOD-003: source prices 600, 400, 500, 700; exact currency unit pending PRD §18 item 1; no silent reinterpretation.
- FR-DRINK-001: `Soda` نوشابه = 55,000 Toman per unit.
- FR-DRINK-002: `MineralWater` آب معدنی = 40,000 Toman per unit.
- FR-ORDER-001: `quantity` positive integer; `unitPrice`, `subtotal`, `discount`, `total` integer Toman snapshot.
- FR-ORDER-002: order items attachable to suite reservation, hall reservation, or independent reservation.
- FR-ORDER-003: create/update/delete **order-line items**, recalc invoice; reservation history is not deleted.
- FR-ORDER-004: no duplicate order lines for the same included hall package component.
- FR-ORDER-005: validation, pagination, audit.

### 3.5 Pricing & Invoices

- FR-PRICE-001: server-side pure pricing engine; browser displays but does not authoritatively calculate.
- FR-PRICE-002: integer Toman, no floating point; no silently added tax/service charges.
- FR-PRICE-003: discounts:
  - Suite Farhangian per night = `freePerNight - farhangianPerNight`; current source amount = 200 thousand Toman pending confirmation.
  - Food Farhangian discount = 10%.
  - Hall Farhangian discount = 10%.
  - No double discount; rules in PRD §7.5.
- FR-PRICE-004: `subtotal`, `discount`, `total`, `currency`, itemization, `discountReason`.
- FR-PRICE-005: output `total = subtotal - discount`; no negative total.
- FR-PRICE-006: rounding `ROUND_HALF_UP` integer Toman unless policy changes.
- FR-PRICE-007: pricing source versioned; invoice snapshot immutable after issue.
- FR-PRICE-008: recalculation after changes to reservation, package, `farhangian`, quantities, duration, attendees, package type, order items.
- FR-INV-001: invoice number unique; `invoiceNumber`, `issuedAt`, `guestName`, reservation refs, items, totals, notes.
- FR-INV-002: preview + print-friendly Persian output; PDF optional.
- FR-INV-003: paymentStatus only if implemented; no online payment requirement.
- FR-INV-004: correct reconciliation of invoice header and item totals.
- FR-INV-005: snapshot invoice vs recalc-draft semantics in PRD.

### 3.6 Admin & Audit

- FR-ADM-001: dashboard, reservation lists, calendar, search/filter.
- FR-ADM-002: suite occupancy/availability, hall schedule, today check-ins/check-outs, events.
- FR-ADM-003: pricing configuration with validation; effective versioning.
- FR-ADM-004: cancelled reasons and edit reasons.
- FR-ADM-005: append-only `AuditLog` actor=admin timestamp entity id action before/after-safe.
- FR-ADM-006: sensitive changes audited; secrets/passwords/tokens not logged.
- FR-ADM-007 (S): reports/export, backup/restore, retention.

## 4. Suite inventory + pricing source

Numbers in PRD §7 are **per night**. Suite amounts are source thousands of Toman converted to integer Toman. `—` means non-VIP.

| Suite | Beds | Bathroom | VIP | Free | Farhangian |
|---:|---:|---|---|---:|---:|
| 1 | 3 | inside | true | 1,300,000 | 1,100,000 |
| 2 | 2 | inside | false | 900,000 | 700,000 |
| 3 | 2 | inside | false | 900,000 | 700,000 |
| 4 | 2 | outside | false | 800,000 | 600,000 |
| 5 | 2 | outside | false | 800,000 | 600,000 |
| 6 | 3 | inside | true | 1,300,000 | 1,100,000 |
| 7 | 3 | inside | true | 1,300,000 | 1,100,000 |
| 8 | 2 | inside | false | 900,000 | 700,000 |
| 9 | 2 | inside | false | 900,000 | 700,000 |
| 10 | 2 | inside | false | 900,000 | 700,000 |
| 11 | 2 | inside | false | 900,000 | 700,000 |
| 12 | 4 | inside | true | 1,500,000 | 1,300,000 |
| 13 | 4 | inside | true | 1,500,000 | 1,300,000 |

Suite counts: **8 two-bed + 3 three-bed VIP + 2 four-bed VIP = 13**.

## 5. Hall source pricing

Unit conversion intentionally not invented. PRD preserves source numeric amounts and lists unit confirmation in §18. `Cultural discount = 10%`.

| Event package | Hourly | Per person | Conditions |
|---|---:|---:|---|
| Ceremony Without Food (Aghd/Wedding/Khatm/Tazieh) | 2500 | 30000 per person | hall hourly + refreshments per attendee |
| Ceremony With Food (Aghd/Wedding/Khatm/Tazieh) | **zero** | 50000 per person | food/refreshments per source + explicit add-ons; hourly hall=0 |
| Official Meeting | 1000 per hour | no implicit per-person | only explicitly added order items |

Source labels: مراسم بدون غذا، مراسم با غذا، جلسه اداری. Events covered: عقد، عروسی، ختم، تعزیه. Prices shown are exactly those in user input; do not rename or infer extra inclusions.

## 6. Menu source pricing

**Food:** unitPrice for CheloKabab=600, CheloMorgh=400, JoojehKabab=500, Vaziri=700; source numeric values retained; currency/unit conversion pending confirmation; Farhangian discount=10%.  
**Drinks:** Soda=55,000 Toman, MineralWater=40,000 Toman; no independent Farhangian discount; package inclusion must not double count.

## 7. Data requirements

Suite, SuitePricing, SuiteReservation, SuiteReservationNight, HallReservation, OrderItem, Invoice, InvoiceItem, Admin, Session, PasswordResetToken, PricingVersion, AuditLog. Exact columns in PRD §6; exact API schemas in FEATURE-SPEC templates per feature. DB migration + seed + rollback + concurrency tests required. `checkIn`, `checkOut`, `createdAt`, `updatedAt`, `startAt`, `endAt`, `issuedAt` are required where applicable; optional guest contact fields must not block admin entry unless product confirms.

## 8. Nonfunctional requirements

- **Technology:** Next.js + Node.js + PostgreSQL; TypeScript; Persian RTL.
- **Architecture:** modular monolith.
- **Reliability:** transactions, race-safe availability, concurrency tests, no partial saves, retry safety, backup.
- **Security:** Argon2id/scrypt password hashing, no plain passwords, secure secrets, HTTPS, session security, rate limiting, authorization, safe logs, dependency review.
- **Integrity:** no negative money, positive quantities/durations, integer Toman storage, `subtotal-discount=total`, immutable invoice snapshot, audit.
- **Usability:** responsive, keyboard, labels, focus, errors, loading/empty states; WCAG 2.2 AA target.
- **Performance:** indexes/ranges/status/suite/time; pagination; p95 target in PRD.
- **Time:** UTC persistence; property-local Asia/Tehran presentation; property-local suite dates.
- **Testing:** unit, integration, contract, E2E, security, PostgreSQL concurrency, print rendering, regression.

## 9. Acceptance criteria

PRD §13 is normative. Minimum release tests:

- correct complete inventory + per-suite rates + counts;
- all suite pricing Free/Farhangian per night + `nights`;
- Suite 4 Farhangian one-night=600,000; +Soda=655,000; Suite 4 Free=800,000;
- suite overlap rejected incl concurrent; back-to-back accepted; cancellation releases;
- hall without food formula; with food formula; official meeting formula;
- hall Farhangian=10%; no double discount; overlap/concurrency/cancel;
- food codes + prices + quantities + 10% Farhangian; no accidental discount on suite;
- drinks codes + 55,000 + 40,000 + quantities;
- invoice subtotal/discount/total + itemization + snapshot + recalc + print;
- one admin + no registration + login Persian + forgot password;
- auth + validation + error + concurrency + migration + lint + typecheck + regression;
- standalone login strings in PRD + AC-STANDALONE-001;
- package name `khane-moallem`; README project `khane-moallem`;
- no repo file deletion; legacy candidates only in separate report.

## 10. Constraints & external dependencies

No app runtime exists in current snapshot. Application implementation requires product confirmation listed in PRD §18, especially pricing units for food/hall, discount stacking for hall-with-food, scheduling policy, initial admin provisioning, reset channel, payment scope and retention. Existing standalone prototype has local test credentials not production security. ORM/migration framework pending ADR; PostgreSQL required, SQLite not selected for production. No claim tests have run.

## 11. Traceability

F-001 foundation; F-002 admin auth + forgot password; F-003 suites; F-004 hall; F-005 food/drinks; F-006 pricing; F-007 invoices; F-008 admin/calendar; F-009 reports/audit; F-010 production. Old F-002 register/RBAC, F-004 drivers, F-006 assignment, F-007 tracking, F-008 delivery/signature, F-011 notifications, F-013 ratings, F-015 payments and other delivery-specific items are removed from the active baseline; source files in old template are not considered approved requirements.
