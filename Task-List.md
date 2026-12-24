# Task-List — khane-moallem / خانه معلم

سامانه مدیریت خانه معلم؛ وب‌اپلیکیشن تک‌کاربره فقط برای Admin/پذیرش. نیازمندی‌ها و قیمت‌گذاری در `docs/PRD.md`، `docs/SRS.md`. معماری در `docs/ARCHITECTURE.md`. هیچ feature قبل از ثبت ID، approved SPEC/PLAN، acceptance criteria testable، data/API/security impact و product approval پیاده‌سازی نشود.

## وضعیت‌ها

- `Proposed`, `Specifying`, `Review`, `Ready`, `In Progress`, `Blocked`, `In Review`, `Done`, `Deferred`.

## اولویت‌ها

- `P0`: release blocker، security/integrity/availability/pricing.
- `P1`: نسخه اولیه.
- `P2`: افزوده قابل تأخیر.
- `P3`: بهبود بعدی.

## مرحله‌بندی اصلی

**Database → Backend → Frontend → Test**

همه featureهای Database فاز 1 قبل از Backend، همه Backend پایه فاز 2 قبل از Frontend، و Test فاز 4 release gate است. داخل هر feature نیز **Red → Green → Refactor**.

## Feature intake checklist

- [ ] unique `F-###`.
- [ ] title/description/scope in/out.
- [ ] priority/dependencies/status.
- [ ] `docs/features/F-###-short-name/SPEC.md`.
- [ ] `docs/features/F-###-short-name/PLAN.md`.
- [ ] SPEC/PLAN links.
- [ ] actors + permissions.
- [ ] primary/alternative/failure user journeys.
- [ ] testable acceptance criteria.
- [ ] test-first plan.
- [ ] data + migration + rollback + backfill (if any).
- [ ] API contract + validation + errors + pagination (if any).
- [ ] Farhangian/pricing + rounding + no-double-discount impact (if any).
- [ ] reservation overlap/capacity + concurrency impact (if any).
- [ ] security/privacy + audit.
- [ ] operations + monitoring + docs.
- [ ] ADR or explicit why not.
- [ ] product/architecture approval.
- [ ] no repo file deletion; obsolete files listed separately.

---

# فاز 0 — Discovery + Foundation Decisions

| ID | Feature | Priority | Status | Dependencies | SPEC | PLAN |
|---|---|---:|---|---|---|---|
| F-001-DOCS | Confirm open questions in PRD §18; resolve pricing units, discount stacking, hall inclusions, policy | P0 | Proposed | — | `docs/features/F-001-docs/SPEC.md` | `docs/features/F-001-docs/PLAN.md` |
| F-001-STACK | Confirm ORM/migration framework, session/CSRF strategy, test runner, deployment | P0 | Proposed | F-001-DOCS | `docs/features/F-001-stack/SPEC.md` | `docs/features/F-001-stack/PLAN.md` |
| F-001-SCAFFOLD | Scaffold Next.js + Node.js + TypeScript + PostgreSQL; package scripts; env; CI; safe production checks | P0 | Proposed | F-001-STACK | `docs/features/F-001-scaffold/SPEC.md` | `docs/features/F-001-scaffold/PLAN.md` |

# فاز 1 — Database

## D-001 — Schema, constraints, seed

| ID | Task | Priority | Status | Dependencies |
|---|---|---:|---|---|
| D-001-01 | Create migration framework + initial reversible migration; no startup `create_all`. | P0 | Proposed | F-001-SCAFFOLD |
| D-001-02 | `suites`: id/number 1..13, name, beds, capacity=beds, vip, bathroomInside/Outside, active, timestamps. | P0 | Proposed | D-001-01 |
| D-001-03 | Seed exact suite inventory: 8×2 + 3×3 VIP + 2×4 VIP; suites 4,5 bathroom outside; 1,6,7 3-bed VIP; 12,13 4-bed VIP; 2,3,4,5,8,9,10,11 2-bed; bathroom inside except 4,5. | P0 | Proposed | D-001-02 |
| D-001-04 | `suite_pricing`: Free/Farhangian integer Toman per night; `pricing_version`; validate `farhangian = free - 200000` for current seeded version. | P0 | Proposed | D-001-02 |
| D-001-05 | Seed suite rates (integer Toman): 800k/600k; 900k/700k; 1300k/1100k; 1500k/1300k groups. | P0 | Proposed | D-001-04 |
| D-001-06 | `menu_items`: Food + Drinks; codes; Persian names; integer Toman unitPrice; active; version. | P0 | Proposed | D-001-01 |
| D-001-07 | Seed CheloKabab/چلوکباب; CheloMorgh/چلو مرغ; JoojehKabab/جوجه‌کباب; Vaziri/وزیری. | P0 | Proposed | D-001-06 |
| D-001-08 | Seed Soda/نوشابه=55,000; MineralWater/آب معدنی=40,000. | P0 | Proposed | D-001-06 |
| D-001-09 | Seed Farhangian rules: suite per-night=200,000; food=10%; hall=10%; no double discount; rounding. | P0 | Proposed | F-001-DOCS |
| D-001-10 | Seed hall config + event/package options; numeric source values recorded with confirmed currency conversion. | P0 | Proposed | F-001-DOCS |

## D-002 — Suite reservation schema + availability invariant

| ID | Task | Priority | Status |
|---|---|---:|---|
| D-002-01 | `suite_reservations`: id, suiteId, checkIn/checkOut local dates, guestName, guestPhone, farhangian, status, notes, timestamps, created/updated. | P0 | Proposed |
| D-002-02 | `suite_reservation_nights` or per-night rate snapshots; `nightlyRateFree`, `nightlyRateFarhangian`, `nightlyRateSelected`, `pricingVersion`. | P0 | Proposed |
| D-002-03 | `checkIn < checkOut`, positive nights, valid dates, `suiteId`, `status`; `Cancelled`, `NoShow`, `Confirmed`, `Draft`, `CheckedIn`, `CheckedOut`. | P0 | Proposed |
| D-002-04 | Require reversible migration + rollback + backfill + concurrency test. | P0 | Proposed |
| D-002-05 | **Availability invariant:** no two active reservations same `suiteId` with overlapping `[checkIn,checkOut)`. | P0 | Proposed |
| D-002-06 | PostgreSQL exclusion constraint `EXCLUDE USING gist (suiteId WITH =, daterange(checkIn,checkOut,'[)') WITH &&)` filtered active + `btree_gist`, OR transaction `FOR UPDATE` + overlap check; choose + ADR. | P0 | Proposed |
| D-002-07 | Back-to-back allowed; self-update excluded; cancelled/noShow releases; indexes. | P0 | Proposed |

## D-003 — Hall reservation schema + availability invariant

| ID | Task | Priority | Status |
|---|---|---:|---|
| D-003-01 | `hall_reservations`: id, eventType, title, guestName, guestPhone, startAt/endAt UTC, attendees, package, farhangian, notes, status, timestamps. | P0 | Proposed |
| D-003-02 | Event types `Aghd`,`Wedding`,`Khatm`,`Tazieh`,`OfficialMeeting`. | P0 | Proposed |
| D-003-03 | Packages `CeremonyWithoutFood`,`CeremonyWithFood`,`OfficialMeeting`; validate event/package match. | P0 | Proposed |
| D-003-04 | `startAt < endAt`, positive duration, attendees positive; property `Asia/Tehran`. | P0 | Proposed |
| D-003-05 | **Availability invariant:** no active overlap on `[startAt,endAt)`. | P0 | Proposed |
| D-003-06 | PostgreSQL `EXCLUDE USING gist (tstzrange(startAt,endAt,'[)') WITH &&)` filtered active + `btree_gist`, OR transaction locks + overlap checks; ADR. | P0 | Proposed |
| D-003-07 | Back-to-back allowed; self-update excluded; cancelled releases; indexes; reversible migration. | P0 | Proposed |

## D-004 — Order + invoice schema

| ID | Task | Priority | Status |
|---|---|---:|---|
| D-004-01 | `order_items`: id, optional suiteReservationId/hallReservationId/independent reservation refs, itemType Food/Drink, itemCode, name, unitPrice, quantity, subtotal, discount, total, pricingVersion. | P0 | Proposed |
| D-004-02 | Positive integer quantity; integer Toman; no negative price/discount; `subtotal-discount=total`; FKs; no duplicate inclusion. | P0 | Proposed |
| D-004-03 | `invoices`: invoiceNumber unique, issuedAt UTC, guestName, farhangian, subtotal, discount, total, currency=TOMAN, notes, status, snapshot, references. | P0 | Proposed |
| D-004-04 | `invoice_items` immutable issued snapshot + separate discounts itemized by component + rate source + rounding. | P0 | Proposed |
| D-004-05 | `subtotal - discount = total`; `total >= 0`; header/lines reconcile; integer arithmetic. | P0 | Proposed |
| D-004-06 | `audit_logs`: actor=admin, timestamp, entity/id/action, safe before/after, reason; append-only. | P0 | Proposed |
| D-004-07 | `admins`: single admin id/username/passwordHash/createdAt/lastLoginAt/reset fields; no registration; secure seeded credentials. | P0 | Proposed |
| D-004-08 | `sessions`, `password_reset_tokens`, `idempotency_keys` if implementation uses server storage. | P1 | Proposed |
| D-004-09 | Reversible migration + rollback + backup + retention + test. | P0 | Proposed |

---

# فاز 2 — Backend

## B-001 — Pure pricing engine

| ID | Task | Priority | Status | Dependencies |
|---|---|---:|---|---|
| B-001-01 | Red test exactly 13 suites + inventory mapping + per-suite Free/Farhangian rates. | P0 | Proposed | D-001-* |
| B-001-02 | Red test suite one night/multi-night; checkout/checkin; `nights`; per-night rate; discount=200k per night if farhangian; snapshot. | P0 | Proposed | D-002-* |
| B-001-03 | Example test Suite 4 Farhangian one-night=600k; Suite 4 Free=800k; +Soda=+55k. | P0 | Proposed | B-001-02 |
| B-001-04 | Food test CheloKabab/CheloMorgh/JoojehKabab/Vaziri + quantities + `unitPrice` + Farhangian 10% + rounding. | P0 | Proposed | D-001-* |
| B-001-05 | Drink test Soda=55k + MineralWater=40k + quantities; no implicit food discount; no double count. | P0 | Proposed | D-001-* |
| B-001-06 | Hall WithoutFood test `hours*2500 + attendees*30000` + addOns; Farhangian=10%; unit conversion confirmed. | P0 | Proposed | F-001-DOCS |
| B-001-07 | Hall WithFood test hourly=0 + `attendees*50000` + source meals + explicit addOns; no double discount; unit conversion confirmed. | P0 | Proposed | F-001-DOCS |
| B-001-08 | Hall OfficialMeeting test `hours*1000 + explicitAddOns`; no implicit per-person; Farhangian conditions. | P0 | Proposed | F-001-DOCS |
| B-001-09 | Invoice aggregation test suite + hall + food + drinks + discounts + `subtotal-discount=total`. | P0 | Proposed | B-001-* |
| B-001-10 | No-double-discount + anti-double-count tests; no invented tax/service; integer rounding half-up. | P0 | Proposed | B-001-* |
| B-001-11 | Validation tests invalid quantity, invalid rates, negative totals, overflow, invalid event/package. | P0 | Proposed | B-001-* |
| B-001-12 | Implement minimal pure `calculatePricing()` server-shared; no UI duplicated authoritative logic. | P0 | Proposed | B-001-01 |
| B-001-13 | Snapshot vs recalc-draft behavior; reprice triggers recalc; issued invoice remains immutable. | P0 | Proposed | D-004-* |

## B-002 — Suite reservations

- [ ] `GET /api/v1/suites` + `GET /api/v1/suites/availability`.
- [ ] `GET/POST /api/v1/suite-reservations`; `GET/PATCH /:id`; `POST /:id/cancel`.
- [ ] Validate guest + reservation + suite + status + checkIn/checkOut + `farhangian`.
- [ ] Check suite exists + active + `beds` + `guestCount` if provided.
- [ ] Check nights + overlap + concurrent writes in one transaction.
- [ ] Recalculate rate snapshot + total + invoice draft.
- [ ] Create/update/cancel + history + audit + idempotency + Persian errors.
- [ ] Test validation + not found + conflict + unauthorized + edit + cancel + concurrency + regression.

## B-003 — Hall reservations

- [ ] `GET /api/v1/hall-reservations`; `GET /api/v1/hall-reservations/availability`.
- [ ] `POST`; `GET/PATCH /:id`; `POST /:id/cancel`.
- [ ] Validate event type + package + time + attendees + guest + `farhangian`.
- [ ] Validate package match + source inclusions + addOns + no duplicate.
- [ ] Check overlap + concurrent writes in one transaction.
- [ ] Calculate package + discounts + invoice; update/cancel recalc.
- [ ] Test without-food + with-food + official + ceremony types + conflict + concurrency + auth + regression.

## B-004 — Food/drinks + order items

- [ ] `GET /api/v1/menu`.
- [ ] `GET/POST /api/v1/order-items`; `PATCH/DELETE /api/v1/order-items/:id`.
- [ ] Validate reservation refs + item type/code + quantity + `farhangian` inheritance.
- [ ] Use server `unitPrice`; snapshot; recalc invoice.
- [ ] No double count for hall included components; order-line delete only, no reservation history deletion.
- [ ] Test food/drink + Farhangian + quantity + invalid + reservation association + invoice reconciliation + auth.

## B-005 — Single-admin authentication

- [ ] `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`.
- [ ] `POST /api/v1/auth/password-reset/request`, `POST /api/v1/auth/password-reset/complete`.
- [ ] Username/password verification; no registration; no multiuser.
- [ ] Secure password hash; session HTTP-only + secure + expiry + revocation; CSRF; rate limiting.
- [ ] Persian errors + safe public reset response + token hash + expiry + single-use + secure delivery.
- [ ] Production admin provisioning + recovery runbook + secret handling.
- [ ] Tests login/logout/reset/rate/authz/CSRF/session/security.

## B-006 — Invoices + printing + admin reporting

- [ ] `POST /api/v1/invoices`; `GET /api/v1/invoices/:id`; preview/recalc; `POST /:id/print` if server rendering needed.
- [ ] Invoice numbering + `issuedAt` + guest + reservation refs + itemized totals + `farhangian`.
- [ ] Print-friendly Persian invoice; PDF optional; safe rendering; output totals match API.
- [ ] Admin `GET /api/v1/reports`; reservation search/filter/sort/pagination; audit list.
- [ ] Test invoice reconciliation + snapshot + recalc + print + reports + concurrency + auth + regression.

---

# فاز 3 — Frontend

## F-UI-001 — App shell + standalone integration

- [ ] Next.js app scaffold integration; Persian RTL; Vazir if licensed/available; responsive.
- [ ] Layout/navigation; admin guard; Persian error boundaries; loading/empty/error/retry/success.
- [ ] Typed API client + validation + CSRF + server error field mapping.
- [ ] Replace current standalone login links with Next.js routes when app created; no register.
- [ ] Brand **خانه معلم**; app id `khane-moallem`.
- [ ] Snapshot prototype test credentials removed for production; no secrets in client.
- [ ] Keyboard/focus/contrast + WCAG 2.2 AA review + responsive test.

## F-UI-002 — Login + ForgotPassword

- [ ] **Login:** «خانه معلم»، «ورود به پنل مدیریت»، «نام کاربری»، «رمز عبور».
- [ ] Submit `ورود به پنل مدیریت`; validation `نام کاربری را وارد کنید.`, `رمز عبور را وارد کنید.`.
- [ ] ForgotPassword link + page + username + request form + confirm + validation + success + expiry errors.
- [ ] No registration route/page/link.
- [ ] Current standalone `login.html` satisfies basic required Farsi text + fields; current `register.html` prototype satisfies ForgotPassword but keeps legacy filename.
- [ ] Tests render + interaction + error + success + no-register + accessibility + route.
- [ ] Physical rename register.html→forgot-password.html only after updating every link + test; not required; don't delete old file.

## F-UI-003 — Suite reservations

- [ ] Suite list + per-suite beds/VIP/bathroom + rates + active status.
- [ ] Availability calendar + checkIn/checkOut + available suites + conflict + back-to-back.
- [ ] Reservation form + edit + cancel + guest + `farhangian` + notes + validation + confirmation.
- [ ] Display nights + Free/Farhangian nightly rate + per-night discount + total + order items.
- [ ] Suite search/filter + reservation search + pagination + history.
- [ ] Tests all states + correctness + conflict + concurrent + responsive + print/invoice.

## F-UI-004 — Hall reservations

- [ ] Event type selector عقد، عروسی، ختم، تعزیه، جلسه اداری.
- [ ] Date/time + duration + attendees + title + guest + notes + `farhangian`.
- [ ] Package selector; WithoutFood/WithFood for ceremonies; OfficialMeeting for meetings.
- [ ] Hall availability + conflict + back-to-back + edit + cancel + addOns.
- [ ] Invoice preview for package + hourly + per-person + meals + drinks + discount + total.
- [ ] Tests event types + packages + calculation + conflict + validation + responsive.

## F-UI-005 — Food/drinks + invoice

- [ ] Food add + drink add + quantity + prices + `farhangian`; discounts preview.
- [ ] Connect item to suite/hall/independent reservation.
- [ ] Invoice page + itemization + discount breakdown + subtotal + total + snapshot + print/PDF.
- [ ] Recompute preview after changes; rely on server totals.
- [ ] Admin dashboard + search + reports + audit + pricing config if backend ready.
- [ ] Tests render + recalc + no-double-discount + rounding + print + empty + error + responsive.

---

# فاز 4 — Test

## T-001 — Unit

- [ ] Pricing exact all suites + discounts + food + drinks + hall + invoice.
- [ ] Inventory exact + mapping.
- [ ] Validation + edge + invalid + overflow + boundary + timezone + rounding.
- [ ] Auth/password/reset + session security + authorization.
- [ ] State transitions + availability + history + audit.

## T-002 — Integration

- [ ] PostgreSQL migration + seed + rollback on clean + populated DB.
- [ ] API contract + validation + errors + pagination + auth.
- [ ] Suite create/update/cancel + hall create/update/cancel + order/invoice persistence.
- [ ] Invoice snapshot + recalc + reconciliation + printing.
- [ ] Audit + pricing version + backup.

## T-003 — Concurrency + Race

- [ ] Concurrent suite overlapping create; concurrent hall overlapping create.
- [ ] Same reservation concurrent update; create + cancel; edit + check; duplicate retries/idempotency.
- [ ] No double booking + no double discount + no double counting + no partial invoice.
- [ ] PostgreSQL test not SQLite substitute.
- [ ] Conflict 409 + Persian UI; back-to-back accepted; cancelled frees.

## T-004 — E2E

- [ ] Login Persian + invalid + logout + session + ForgotPassword + no register.
- [ ] Suite reservation create + view + invoice + print + cancel.
- [ ] Hall event each type + package + Farhangian + addOns + invoice + cancel.
- [ ] Food + drinks standalone + quantities + discount + invoice.
- [ ] Admin search + filter + calendar + pricing + reports + audit.
- [ ] Standalone `login.html` + `register.html(ForgotPassword)` smoke tests.
- [ ] No external prototype test credentials in production.

## T-005 — Release

- [ ] Lint + typecheck + full unit + integration + E2E + concurrency + security + regression.
- [ ] `npm run build` + start + smoke in production-like environment.
- [ ] Secrets + permissions + backup + restore + deployment + rollback + monitoring + incident runbook.
- [ ] Verify no old delivery-app references in active product/docs.
- [ ] Verify no repo files deleted; obsolete list only.
- [ ] Verify PRD acceptance criteria + test results honestly recorded.
- [ ] Verify package name + README = `khane-moallem`.
- [ ] Verify no claims that unrun tests passed.

---

# Suggested feature links

SPEC/PLAN paths follow `docs/features/<ID>-short-name/SPEC.md` + `PLAN.md`. For tasks with compact tables above, convert each checkbox into testable acceptance in SPEC before implementation. Link relevant ADRs. Feature IDs F-001..F-010 mapping in PRD §14 can map D/B/F/T tasks; don't implement unregistered features.

# تغییرات

| تاریخ | تغییر |
|---|---|
| 2026-12-11 | Replace delivery-app template with khane-moallem tasks; staged Database → Backend → Frontend → Test; retain old files; no implementation claims. |
| 2026-11-24 | Original delivery template F-001..F-017 history preserved in source input, not active requirements. |
