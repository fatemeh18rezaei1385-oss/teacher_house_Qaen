# Roadmap — khane-moallem / خانه معلم

Roadmap برای سامانه مدیریت خانه معلم؛ Next.js + Node.js + PostgreSQL؛ single admin. محور اصلی **Database → Backend → Frontend → Test**. PRD §18 باید قبل implementation پاسخ گیرد. هیچ feature بدون SPEC/PLAN + testable acceptance + product approval شروع نشود.

## Phase 0 — Product + scaffold

- Confirm pricing unit + discount + hall + scheduling questions.
- Confirm Next.js + Node.js + PostgreSQL + ORM + session + test.
- Scaffold `khane-moallem`, package name `khane-moallem`.
- CI + lint + typecheck + test + migration checks + secret scan.
- Persian RTL shell + safe environment.

**Exit:** fresh checkout can install/test/migrate; no unapproved product assumptions.

## Phase 1 — Database

- Reversible initial migration.
- Tables `suites`, `suite_pricing`, `suite_reservations`, `suite_reservation_nights`, `hall_reservations`, `menu_items`, `order_items`, `invoices`, `invoice_items`, `admins`, `sessions`, `password_reset_tokens`, `audit_logs`, `pricing_versions`.
- Constraints + indexes + `checkIn/checkOut` + `startAt/endAt` + integer money + quantities.
- Seed exact 13 suites + correct per-suite rate mapping.
- Seed suite cultural rate = Free - 200k; verify source unit.
- Seed Food + Drinks + Hall source pricing; no invented inclusions.
- **Suite no-overlap + hall no-overlap race-safe invariant.**
- Concurrency migration tests + rollback + backup.

**Exit:** DB test proves inventory, totals, exclusion, back-to-back, cancel, concurrent inserts/updates.

## Phase 2 — Backend

### B1 pure pricing

- Pure `calculatePricing`.
- Suite per-night Free/Farhangian.
- Farhangian suite per-night discount.
- Food `CheloKabab/CheloMorgh/JoojehKabab/Vaziri` + 10%.
- Drinks `Soda=55k`, `MineralWater=40k`.
- Hall WithoutFood + WithFood + OfficialMeeting.
- Hall Farhangian 10% + anti-double-discount.
- `ROUND_HALF_UP`, integer Toman, no hidden charges.
- Snapshot + recalc + reconciliation.

### B2 reservations + orders

- Suite create/read/update/cancel/search + availability.
- Hall create/read/update/cancel/search + availability.
- Event types + package validation.
- Order item create/update/delete + attachment + menu snapshot + Farhangian inheritance.
- Invoice create/preview/number/print data + recalc + snapshot + audit.
- Concurrency + transactions + conflict + validation + pagination + idempotency.

### B3 single admin + production

- Single-user auth login/logout + secure session + password hashing + rate limit + CSRF.
- ForgotPassword request/complete + one-time expiring token + secure delivery + revocation.
- No registration + no other roles.
- Pricing config + audit + reports + backup + retention.

**Exit:** API contract + integration + security + concurrency + regression tests pass on PostgreSQL.

## Phase 3 — Frontend

- Login Persian «خانه معلم» «ورود به پنل مدیریت» «نام کاربری» «رمز عبور».
- ForgotPassword instead of register; no register route/link; current standalone `register.html` is ForgotPassword prototype.
- Admin dashboard + calendar + availability + reservations.
- Suite reservation form + correct per-suite info + Free/Farhangian + total + cancel + history.
- Hall event type + package + time + attendees + Farhangian + addOns + conflict.
- Food + drinks + quantities + invoice + discounts + print.
- Search/filter/sort + pricing + reports + audit.
- Persian errors + loading/empty + accessibility + responsive + prevent duplicate submit.
- Replace standalone prototype links in integrated Next.js app; don't delete standalone files.

**Exit:** E2E user journeys + standalone smoke + accessibility + print + responsive + responsive print; server totals match UI.

## Phase 4 — Test + Release

- Unit + integration + contract + E2E + concurrency + security + regression.
- Full lint + typecheck + test + build + production-like smoke.
- Migration on clean + populated DB + rollback + backup/restore.
- Security + rate limit + auth + injection + tampering + secrets + invoice tampering.
- Verify no old delivery-app references in active product/docs.
- Verify no invented requirements + open questions tracked.
- Verify invoice reconciliation + discount + no double counting + pricing snapshots.
- Verify package/README `khane-moallem`.
- Verify no repo file deleted; obsolete list separate.
- Deploy + monitor + incident + rollback + retention.

**Exit:** PRD acceptance criteria verified; all checks actually run + passed; known limitations documented.

## Feature map

F-001 Foundation + confirmed requirements  
F-002 Single-admin + ForgotPassword  
F-003 Suites + reservations  
F-004 Hall + reservations  
F-005 Food/drinks + orders  
F-006 Pricing + Farhangian  
F-007 Invoices + printing  
F-008 Admin + calendar + search  
F-009 Reports + audit + backup  
F-010 Production readiness  

No delivery F-004 drivers, F-007 tracking, F-008 signature, F-011 notifications, F-013 ratings, F-015 payments. Payment/notifications/reporting additions require new requirements; they aren't inherited from legacy template.
