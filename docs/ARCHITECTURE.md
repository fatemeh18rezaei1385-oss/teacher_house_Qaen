# Architecture — khane-moallem / خانه معلم

**Product:** سامانه مدیریت خانه معلم  
**Scope:** single-user admin/prescription (Admin/پذیرش)  
**Style:** modular monolith  
**Technology:** Next.js + Node.js + PostgreSQL + TypeScript  
**Requirements:** `PRD.md`, `SRS.md`  
**Status:** baseline; no runtime implemented in current snapshot

## 1. Goals & constraints

- Reserve and manage 13 suites; hall; food/drinks; invoice; Farhangian discount.
- Prevent double booking under concurrent requests.
- Correct reproducible pricing; integer Toman; snapshot.
- Single user; no registration; no multi-tenant; no delivery/driver.
- Persian RTL; secure production; audit; migration; test.
- No invented pricing or policy. PRD §18 open questions.

## 2. Logical components

```text
Browser (Next.js React RTL)
        │ HTTPS REST / Route Handlers
        ▼
Next.js + Node.js API boundary
        │
        ├── Auth          session, password, reset, rate limit, CSRF
        ├── Admin         dashboard, search, filters, audit, pricing config
        ├── Suites        inventory, pricing, availability, reservations
        ├── Hall          events/packages, availability, reservations
        ├── Orders        food/drinks/order items + inclusion checks
        ├── Pricing       pure calculation + Farhangian + rounding
        ├── Invoices      numbering, snapshot, recalc-draft, print
        └── Shared        validation, errors, time, ids, audit, transactions
        │
        ▼
PostgreSQL
```

### API baseline

Prefix `/api/v1`. Public only login + password reset; every other route `requireAdmin`. Exact schemas per FEATURE SPEC/PLAN. Request/response validation. Stable errors `{ code, message, fieldErrors }`. Safe Persian user messages. UTC timestamps. Pagination. Idempotency for retried creates. CSRF. No client-supplied `subtotal`, `discount`, `total`, `role`, `farhangianVerification`, rate override.

#### Suites

- `GET /api/v1/suites`
- `GET /api/v1/suites/availability`
- `GET/POST /api/v1/suite-reservations`
- `GET/PATCH /api/v1/suite-reservations/:id`
- `POST /api/v1/suite-reservations/:id/cancel`

#### Hall

- `GET /api/v1/hall-reservations`
- `GET /api/v1/hall-reservations/availability`
- `GET/POST /api/v1/hall-reservations`
- `GET/PATCH /api/v1/hall-reservations/:id`
- `POST /api/v1/hall-reservations/:id/cancel`

#### Orders + invoices + admin

- `GET /api/v1/menu`
- `GET/POST /api/v1/order-items`; `PATCH/DELETE /api/v1/order-items/:id`
- `POST/GET /api/v1/invoices`; `GET /api/v1/invoices/:id`
- `GET/PATCH /api/v1/pricing`
- `GET /api/v1/reports`
- `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`
- `POST /api/v1/auth/password-reset/request`, `POST /api/v1/auth/password-reset/complete`

## 3. Domain model

### `Suite`

```text
id UUID
number int UNIQUE CHECK 1..13
name text
beds int CHECK beds IN (2,3,4)
capacity int = beds
vip bool
bathroomInside bool
bathroomOutside bool
active bool
createdAt timestamptz
updatedAt timestamptz
```

Seed mapping (`free`/`farhangian` in integer Toman per night):

```text
Suite 1       3 inside VIP       1,300,000 / 1,100,000
Suite 2       2 inside           900,000   / 700,000
Suite 3       2 inside           900,000   / 700,000
Suite 4       2 outside          800,000   / 600,000
Suite 5       2 outside          800,000   / 600,000
Suite 6       3 inside VIP       1,300,000 / 1,100,000
Suite 7       3 inside VIP       1,300,000 / 1,100,000
Suite 8       2 inside           900,000   / 700,000
Suite 9       2 inside           900,000   / 700,000
Suite 10      2 inside           900,000   / 700,000
Suite 11      2 inside           900,000   / 700,000
Suite 12      4 inside VIP       1,500,000 / 1,300,000
Suite 13      4 inside VIP       1,500,000 / 1,300,000
```

Counts 8 + 3 + 2 = 13. Bathroom check `bathroomInside XOR bathroomOutside`. Suites 4,5 `bathroomOutside=true`; rest `bathroomInside=true`. No invented `extraBeds`, `occupied`, `housekeeping`, `cleaning`, `maintenance` required.

### `SuitePricing`

`suiteId`, `freePerNight`, `farhangianPerNight`, `currency=TOMAN`, `version`, `effectiveFrom`, `effectiveTo?`. Positive integer. `farhangianPerNight = freePerNight - 200000` for current seeded version. Future custom pricing version can differ but source confirmation required.

### `SuiteReservation`

```text
id UUID
suiteId UUID
checkIn date property-local
checkOut date property-local
nights int GENERATED/APP CHECK positive
guestName text
guestPhone text
guestCount int?  // only if product confirms
farhangian bool
notes text
status enum Draft Confirmed CheckedIn CheckedOut Cancelled NoShow
pricingVersion text
subtotal int Toman
discount int Toman
total int Toman
createdAt timestamptz
updatedAt timestamptz
```

`checkIn < checkOut`. `checkOut = checkIn + nights`. `nightlyRate` snapshot per night in `SuiteReservationNight`:

```text
suiteReservationId, nightDate,
freeRate, farhangianRate, selectedRate, discount, total,
pricingVersion
```

`freeRate - discount = selectedRate` for Farhangian; `discount=0` + `selectedRate=freeRate` otherwise; per-night `total=selectedRate`. Totals reconcile.

Availability excludes `Cancelled`,`NoShow`; perhaps `CheckedOut`/`Completed` historical no future overlap. Active statuses at least `Draft`,`Confirmed`,`CheckedIn`. Conflict response `409`. Check `Cancelled` releases. Check `NoShow` releases. Other terminal states don't affect future in-range checks but actual checkIn/checkOut already past.

### `HallReservation`

```text
id UUID
eventType Aghd|Wedding|Khatm|Tazieh|OfficialMeeting
title text
guestName, guestPhone
startAt timestamptz UTC
endAt timestamptz UTC
durationHours numeric/integer according to product; calculate from start/end
attendees int positive
package CeremonyWithoutFood|CeremonyWithFood|OfficialMeeting
farhangian bool
notes
status Draft|Confirmed|Completed|Cancelled
subtotal int
discount int
total int
pricingVersion
createdAt updatedAt
```

Event Persian:

- `Aghd` عقد
- `Wedding` عروسی
- `Khatm` ختم
- `Tazieh` تعزیه
- `OfficialMeeting` جلسه اداری

Ceremony events use `CeremonyWithoutFood` or `CeremonyWithFood`. `OfficialMeeting` uses `OfficialMeeting`. No other event type. Local scheduling uses `Asia/Tehran`; persistence UTC. `[startAt,endAt)`. No active overlap; back-to-back allowed. `Cancelled` excluded. No invented scheduling windows or capacity.

### `OrderItem`

```text
id
suiteReservationId? hallReservationId? independentReservationId?
itemType Food|Drink
itemCode
name
unitPrice int
quantity int positive
subtotal int
discount int
total int
farhangian bool inherited/validated
pricingVersion
createdAt updatedAt
```

Food codes: `CheloKabab`,`CheloMorgh`,`JoojehKabab`,`Vaziri`.  
Persian: چلوکباب، چلو مرغ، جوجه‌کباب، وزیری.  
Drink codes: `Soda`,`MineralWater`. Persian: نوشابه، آب معدنی.  
Soda unitPrice=55,000; MineralWater=40,000 Toman.  
Food source values + Farhangian discount + unit pending PRD §18.

### `MenuItem`

`code`,`name`,`itemType`,`unitPrice`,`farhangianDiscountPercent`,`active`,`pricingVersion`,`sourceUnitConfirmed`. Food Farhangian=10. Drink independent=0; hall package inclusion separate. No hardcoded UI pricing; server pricing table source.

### `Invoice`

```text
id UUID
invoiceNumber text UNIQUE
issuedAt timestamptz
guestName
farhangian bool
currency TOMAN
subtotal int
discount int
total int
notes
status
suiteReservationIds[]
hallReservationIds[]
orderItemIds[]
pricingVersion
print snapshot
```

`InvoiceItem` snapshot `itemType`, `code`, `name`, `unitPrice`, `quantity`, `subtotal`, `discount`, `total`, `discountReason`, `component=suite|hall|food|drink`, `rateSource`. Suite items per night/suite day reconcile; hall package charges reconcile. `subtotal - discount = total`, header/lines reconcile, `total >= 0`. No hidden tax/service. Issued invoice immutable; draft recalc.

### `Admin`, `Session`, `PasswordReset`, `Audit`

```text
Admin id UUID; username UNIQUE; passwordHash; createdAt; lastLoginAt?; ...
Session id; adminId; expiresAt; revokedAt?; secure random token stored hashed
PasswordReset id; adminId; tokenHash; expiresAt; usedAt?; createdAt
AuditLog id; actorAdminId; action; entity; entityId; at; safeBefore?; safeAfter?; reason?
```

One seeded admin only. No register. Production secrets from environment/secret manager. `scrypt` or `Argon2id`. No secrets in source/logs. Reset token random + hashed + expiring + one-time + rate limited + revocation; delivery channel pending. Password reset token not exposed in logs. Audit safe fields.

## 4. Pricing engine

Pure server function `calculatePricing(input) -> invoice`. No React-only calculation. No floats. Unit test independently.

### Suite calculation

```text
for each reservation night:
  free = suitePricing.freePerNight
  farhangian = suitePricing.farhangianPerNight
  selected = input.farhangian ? farhangian : free
  nightlyDiscount = input.farhangian ? free - farhangian : 0
  nightlyTotal = selected

suiteFreeSubtotal = sum(free nights)
suiteSubtotal = suiteFreeSubtotal? source pre-discount
suiteDiscount = sum(nightlyDiscount)
suiteTotal = sum(selected)
```

Invoice `subtotal` uses original undiscounted price; Farhangian means selected total equals subtotal - discount. Snapshot source rate.

### Food calculation

```text
foodUnitPrice snapshot
foodSubtotal = unitPrice * quantity
foodDiscount = farhangian ? roundHalfUp(foodSubtotal * 10 / 100) : 0
foodTotal = foodSubtotal - foodDiscount
```

Applies per standalone/suite food item. For hall `CeremonyWithFood`, inspect `HallBase` inclusion; do not apply second discount. `CeremonyWithFood` Farhangian discount applies at hall level; avoid separately discounted duplicated `OrderItem`. Drinks independent `discount=0`. No discount on suites other than suite cultural + no double.

### Hall calculation

Source numeric amounts retained in PRD. Following formulas use **confirmed conversion**; formula names are fixed but monetary constants must not be hardcoded until units confirmed.

```text
CeremonyWithoutFood:
  hallBase = durationHours * HOURLY_2500
             + attendees * PER_PERSON_30000
             + explicitAddOns

CeremonyWithFood:
  hallBase = 0
             + attendees * PER_PERSON_50000
             + included/selected meals and refreshments per source
             + explicitAddOns
  // no duplicate inclusion; hall hourly=0

OfficialMeeting:
  hallBase = durationHours * HOURLY_1000
             + explicitAddOns
  // no implicit per-person
```

`hallDiscount = farhangian ? roundHalfUp(discountableHallBase * 10 / 100) : 0`. Confirm which `explicitAddOns` + meals are included in discountable base; no double discount. Farhangian hall event `total = hallBase - hallDiscount`.

### Invoice aggregation + rounding

```text
subtotal = suite pre-discount + food pre-discount + drinks + hall pre-discount + explicit extras
discount = suite discount + food discount + hall discount + explicit discounts
total = subtotal - discount
```

Rounding `ROUND_HALF_UP` integer Toman per discountable component, then reconcile sum. Integer checked arithmetic prevents overflow/negative. No `float`. `discount` cannot exceed `subtotal`. Recompute `subtotal`,`discount`,`total` on edits. No silently added tax/service.

## 5. Reservation transactions + concurrency

Single PostgreSQL transaction for check + write + invoice + audit. Isolation at least `READ COMMITTED` + DB exclusion constraint, or `SERIALIZABLE`, or per-resource `SELECT FOR UPDATE` + re-check. Retry serialization conflicts safely. `CHECK THEN INSERT` in JS alone insufficient.

### Suite exclusion (candidate)

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE suite_reservations
ADD CONSTRAINT suite_no_overlap EXCLUDE USING gist (
  suite_id WITH =,
  daterange(check_in, check_out, '[)') WITH &&
) WHERE (status IN ('Draft','Confirmed','CheckedIn'));
```

Exact syntax/migration must be tested. `Cancelled`,`NoShow` excluded. Concurrent inserts same suite/range rejected. Update re-check excluding own id. If partial `EXCLUDE WHERE` syntax isn't supported in intended ORM, use per-suite `SELECT FOR UPDATE` + overlap query in transaction or DB trigger; ADR-0003 must record final choice. No schema emitted as claiming tested SQL.

### Hall exclusion (candidate)

```sql
ALTER TABLE hall_reservations
ADD CONSTRAINT hall_no_overlap EXCLUDE USING gist (
  tstzrange(start_at, end_at, '[)') WITH &&
) WHERE (status IN ('Draft','Confirmed'));
```

Single hall; concurrent events rejected; back-to-back accepted; `Cancelled` releases. If `EXCLUDE` unavailable practical, per-hall row lock + overlap recheck. PostgreSQL integration test required.

### Reservation editing + cancellation

- Recalculate + recheck range/suite/hall/package/orders in transaction.
- Require cancellation reason.
- Cancel not hard-delete; audit.
- History retained; order lines for cancelled events don't create income unless product policy says; PRD does not assert reporting cancellation revenue.
- Prevent overlapping edits, stale writes, retry duplicates, status invalid transitions.
- Retry same idempotency key cannot create duplicate reservation/invoice.

## 6. Frontend pages

```text
/app
  /login
  /forgot-password
  /dashboard
  /suites
  /suites/[id]
  /suite-reservations
  /suite-reservations/[id]
  /suite-reservations/new
  /hall
  /hall-reservations
  /hall-reservations/[id]
  /hall-reservations/new
  /orders
  /invoices/[id]
  /pricing
  /reports
  /audit
```

Could replace `/app` with `/src/app`; no claim scaffolded. Reusable components + hooks + API clients + module types + tests. RTL + Vazir if licensed; accessible; responsive; print. Brand **خانه معلم**. Current standalone `standalone/login.html` + `standalone/register.html(ForgotPassword prototype)` remain not deleted. Current `register.html` can be renamed only in separate cleanup after links update; no requirement to physically rename. No registration.

## 7. Deployment

```text
Internet → Reverse Proxy/TLS → Next.js + Node.js app → PostgreSQL
```

Production `NODE_ENV=production`, secure `DATABASE_URL`, `SESSION_SECRET`, admin provisioning, reset channel config, backup. `.env` not committed. No hardcoded test admin in production. Migration before app startup; `npm run build`; smoke. Backup + restore. Monitoring + error tracking + rate limiting + logs safe. Least privilege DB role.

## 8. Testing

Unit + integration + contract + E2E + PostgreSQL concurrency + security + regression + print + production smoke. Pricing test vectors in PRD. Build test DB with migration + seed + concurrency. No SQLite substitute for exclusion/range/transaction tests. No test passes claimed unless run.

## 9. ADRs

- ADR-0001 modular monolith.
- ADR-0002 PostgreSQL database environments.
- ADR-0003 suite + hall reservation concurrency.
- ADR-0004 timezone + date model.
- New ADR for ORM/migration framework, session/reset delivery, invoice PDF, payment if added, retention, exact pricing unit resolution, discount stacking, deployment.

## 10. Migration from legacy template

Legacy delivery app docs/prototypes are not active requirements. Rewrite references. **Do not delete** legacy repository files in this task. Suggested obsolete files require separate approval + backup + reference scan. `standalone/register.html` is not suggested for deletion because it now holds ForgotPassword; physical rename optional. Old `docs/SRS.md` content replaced, `docs/PRD.md` created; no old source code exists in snapshot. Package name target `khane-moallem`.
