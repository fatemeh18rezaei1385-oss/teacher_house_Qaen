# AGENTS.md — قواعد توسعه khane-moallem

این سند برای پیاده‌سازی **سامانه مدیریت خانه معلم**، پروژه `khane-moallem`، نوشته شده است. محصول یک وب‌اپلیکیشن تک‌کاربره است؛ فقط Admin/پذیرش استفاده می‌کند. نیازمندی‌ها و قیمت‌گذاری دقیق در `docs/PRD.md` و `docs/SRS.md` هستند؛ در مواجهه conflict ابتدا PRD/SRS + user clarification را بروز کن، چیزی از source اصلی بی‌سابقه نساز.

## 1. Source of truth

ترتیب:

1. دستور فعلی کاربر.
2. `SPEC.md` / `PLAN.md` تأییدشده feature.
3. ADRهای accepted.
4. `docs/PRD.md`, `docs/SRS.md`, `docs/ARCHITECTURE.md`.
5. implementation + tests موجود.
6. فرض‌های مدل.

**قانون باز:** هر فرضیه‌ای که داده، pricing، discount، timezone، availability، security یا scope را تغییر دهد، بدون تأیید نباید پیاده‌سازی شود؛ آن را در PRD/SRS «سؤال باز» و feature PLAN ثبت کن. این repo snapshot به‌تنهایی app runtime ندارد؛ claim test/implementation نکن.

## 2. Feature intake

قبل از هر تغییر behavioral:

1. دقیقاً task خواسته‌شده را مشخص کن؛ دامنه را گسترش نده.
2. Feature ID در `Task-List.md`.
3. `docs/features/F-###-short-name/SPEC.md` و `PLAN.md`.
4. Actors/permissions، user journeys، validation، failure paths.
5. Acceptance criteria objectively verifiable.
6. Data/API/security/operations impact + migration + rollback.
7. ADR اگر architecture/decision جدید.
8. تأیید product قبل implementation.
9. Correction یا change of focus newest user instruction است؛ فقط بخش‌های مرتبط را تغییر بده.

**حذف فایل‌ها:** بدون درخواست صریح، هیچ file/folder قدیمی حذف نکن. در task فعلی فایل‌های obsolete فقط list پیشنهاد حذف ارائه شود. rename/move هم links و deployment references را reconcile کن.

## 3. TDD

برای هر behavior change:

1. **Red:** test که behavior مورد نیاز را verify و فعلاً fail می‌کند.
2. **Green:** minimal implementation.
3. **Refactor:** بدون تغییر behavior.
4. relevant test + regression + lint/typecheck.

Test observable behavior; test comparing value to itself is invalid. Pricing tests باید expected value مستقل داشته باشند. Money integer **Toman**؛ no floating point. Failed test را silence نکن؛ cause یا test requirement conflict را شفاف کن. Production checks را weaken نکن.

## 4. Architecture

- Modular monolith.
- **Next.js + Node.js + PostgreSQL**; TypeScript.
- Next.js App Router/Route Handlers یا Node service boundary؛ API prefix `/api/v1` unless feature says otherwise.
- Modules: `auth`, `suites`, `hall`, `orders`, `pricing`, `invoices`, `admin`, `audit`, `shared`.
- Pure domain logic؛ transactions at application boundary; request-scoped DB sessions; explicit transaction boundaries.
- ORM/migration framework pending ADR; **no `create_all()` in app startup**, no silent schema changes.
- Suite inventory + hall reservations + orders + invoice recalculation in one PostgreSQL source of truth.
- API validation + serialization; safe stable errors `code`, `message`, `fieldErrors`.
- Idempotency for retried reservation/invoice creation; pagination; server authorization.
- Timestamps persisted UTC ISO 8601; suite dates property-local; display `Asia/Tehran`; no local-time DB storage.
- Background jobs only when required; no delivery/driver/tracking infrastructure.

## 5. Domain invariants

### Suites

- Exactly 13 seeded suites; IDs/numbers 1..13.
- 8 suites × 2 beds; 3 suites × 3 beds VIP; 2 suites × 4 beds VIP.
- Suites **2,3,4,5,8,9,10,11**: 2-bed.
- Suites **1,6,7**: 3-bed VIP.
- Suites **12,13**: 4-bed VIP.
- Suites **4,5**: 2-bed, bathroom outside; all other listed suites bathroom inside.
- No invented extra beds, VIP rules, guest count, child policy or capacity rules.
- Free/Farhangian rate per night; `nights = checkOut - checkIn`, positive integer.
- Half-open `[checkIn,checkOut)`; no active overlap per suite; back-to-back allowed; `checkIn < checkOut`.
- Farhangian discount per night = `freePerNight - farhangianPerNight`; current source amount 200 thousand Toman pending confirmation; selected Farhangian nightly rate not discounted twice.
- Cancellation/noShow releases availability; history not deleted; active status transitions validated.

### Hall

- Single hall.
- Event types `Aghd`, `Wedding`, `Khatm`, `Tazieh`, `OfficialMeeting` = عقد، عروسی، ختم، تعزیه، جلسه اداری.
- Packages `CeremonyWithoutFood`, `CeremonyWithFood`, `OfficialMeeting`.
- `startAt < endAt`; positive `durationHours`; `attendees >= 1`.
- No active overlap; half-open `[startAt,endAt)`; back-to-back allowed; concurrent create/update protected in PostgreSQL.
- Farhangian hall discount = 10%; anti-double-discount rules in PRD §7.5.
- No invented scheduling hours, buffer, capacity, holidays, setup/cleanup, minimum duration or extra event types.

### Orders

- Food `CheloKabab`, `CheloMorgh`, `JoojehKabab`, `Vaziri`.
- Persian labels چلوکباب، چلو مرغ، جوجه‌کباب، وزیری.
- Drinks `Soda`, `MineralWater`.
- Soda price 55,000 Toman; MineralWater price 40,000 Toman per unit.
- Farhangian food discount = 10%; no independent drink discount; no double discount.
- Positive integer quantity; price + item totals snapshot.
- Order items may attach to suite/hall/independent reservation; no duplicate inclusion.

### Invoice

- Integer Toman `subtotal`, `discount`, `total`; `total = subtotal - discount`; total not negative.
- `Farhangian` explicit; discounts calculated server-side.
- No hidden tax/service/add-on; `ROUND_HALF_UP` integer Toman pending policy.
- Detailed lines; `subtotal - discount = total`; header/lines reconcile.
- Snapshot pricing at issue; issued invoice immutable or corrected with correction document.
- Recompute drafts after reservation/package/item/quantity/duration/attendees/Farhangian/pricing changes.
- Unique invoice number; audit; print-friendly Persian.
- No online payment requirement.

## 6. Pricing reference (source + pending unit confirmations)

### Suites — source amounts in thousands Toman per night

| Suite group | Free | Farhangian |
|---|---:|---:|
| 4,5 — 2-bed outside | 800 | 600 |
| 2,3,8,9,10,11 — 2-bed inside | 900 | 700 |
| 1,6,7 — 3-bed VIP inside | 1300 | 1100 |
| 12,13 — 4-bed VIP inside | 1500 | 1300 |

Actual DB values must multiply source thousands by 1,000. Convert to integer Toman; no float.

### Food — source numeric value per unit

چلوکباب 600; چلو مرغ 400; جوجه‌کباب 500; وزیری 700. **Currency unit + per-person/per-package basis pending confirmation**; Farhangian discount 10%. Never silently assume source value is Toman vs thousands.

### Drinks — integer Toman per unit

نوشابه 55,000; آب معدنی 40,000. Inclusion in hall package must not double count.

### Hall — source numeric value

Ceremony = عقد/عروسی/ختم/تعزیه.

| Package | Hourly | Per person | Food etc |
|---|---:|---:|---|
| CeremonyWithoutFood | 2500/hour | 30000/person | no implicit food |
| CeremonyWithFood | zero | 50000/person | source inclusion + explicit add-ons; avoid duplicate |
| OfficialMeeting | 1000/hour | no implicit per-person | explicit add-ons only |

Farhangian hall discount 10%. **Currency unit pending confirmation.** Formulas in PRD §7.4; no inferred inclusions. Source itself conflicts in wording; don't resolve silently.

## 7. Backend rules

- Validate all external input.
- No raw string SQL concatenation.
- Safe auth; no plain-text/reversible passwords; password hashes only.
- No secrets in repo/logs; `.env` ignored; `.env.example` safe.
- No passwords/tokens/private data in logs; audit safe before/after.
- Least privilege; no extra access.
- CSRF, secure HTTP-only session, rate limits, safe CORS if needed.
- `409 Conflict` availability conflict; `400/422` validation; `401/403` auth; `404` not found; stable code + Persian UI message + fieldErrors.
- Request body cannot choose `discount`, `total`, `subtotal`, role or admin id; server recomputes.
- Price snapshots immutable for issued invoices; `pricingVersion` recorded.
- All reservation writes transactional; re-check overlap on create/update inside transaction.
- Concurrency protection in PostgreSQL, not only JS check-then-insert. Suggested suite `EXCLUDE` on `daterange`, hall `EXCLUDE` on `tstzrange`, with `btree_gist`; or per-resource `FOR UPDATE` + overlap check in one transaction. ADR required.
- Race-safe retry/idempotency.
- No delete of reservation history; order-line delete does not mean repository/reservation deletion.
- Audit create/update/cancel/pricing/invoice/auth sensitive operations.
- No test data modifications to claim test passed; checks must measure real work.

## 8. Frontend rules

- Next.js + React + TypeScript.
- Persian Farsi, RTL, responsive, print-friendly invoice.
- Brand/name **خانه معلم**; app id `khane-moallem`.
- Single admin login; no registration; ForgotPassword not Register.
- Required Farsi login strings: «خانه معلم»، «ورود به پنل مدیریت»، «نام کاربری»، «رمز عبور».
- Current standalone login has title/form/brand; current `standalone/register.html` prototype contains ForgotPassword; physical rename optional separately.
- Reusable components, route modules, typed API client, state management as needed.
- Every field label; keyboard/focus; contrast; accessible errors; no color-only status.
- Loading/empty/error/retry/success states.
- Prevent double-submit; confirm cancel and destructive edit.
- Server remains source of truth for pricing/availability; UI recalc preview only.
- Show discount details and Farhangian flag; show which pricing unit/source version used.
- No stale old delivery app references in active UI/docs.

## 9. Database + migration

- PostgreSQL production + test + local where practical; no SQLite production.
- Schema migration + rollback; versioned; test on clean DB + existing data.
- Seed suites, pricing, menu, hall config, single admin only with securely provided secrets; no hardcoded production password.
- Constraints: positive money/quantity/duration; `checkIn < checkOut`; `startAt < endAt`; `subtotal/discount/total`; unique reservation/invoice IDs; FKs; check `farhangian`; valid event/package/status.
- Availability exclusion constraints or equivalent locks; PostgreSQL-specific concurrency test.
- Index suite+date range, hall range, status, created/updated, reservation refs.
- No deletion/migration that drops existing user work without backup + explicit approval.
- Backup/restore + retention policy before production.

## 10. Test strategy

Unit pricing:
- per suite Free/Farhangian per night + nights;
- 13 inventory mapping;
- Farhangian suite discount not double applied;
- food four items + quantity + 10%;
- drinks + 55,000 + 40,000;
- hall WithoutFood = hourly + per-person;
- hall WithFood = per-person + meals - no double + hourly=0;
- OfficialMeeting = hourly + explicit;
- Farhangian hall =10%; no double;
- integer rounding; no negative total; no invented tax;
- invoice reconciliation + snapshot + recalc;
- invalid inputs + boundary dates/duration + back-to-back;
- overlap for suite/hall + self-update + cancelled.

Integration: repositories, transactions, migrations, auth, pricing config, invoice persistence, audit, API error shape, pagination.  
Concurrency: simultaneous suite overlap, hall overlap, repeated create/retry, edit/cancel races on PostgreSQL.  
E2E: login Persian, forgot password, suite reservation, hall event type/package, food/drinks, Farhangian, invoice print, cancellation, search, permissions; standalone smoke.  
Security: unauthenticated/unauthorized, CSRF, rate limit, injection, secret leakage, invoice tampering, discount tampering, session revocation.  
Regression: run relevant + full suites after meaningful change; lint + typecheck; build. Report only checks actually run; no silent legacy test weakening.

## 11. Communication + docs

Per task include map, confirmed acceptance, test plan, migration/docs impact, scope guards, open questions, rollout.  
Update Task-List + PRD/SRS/ARCHITECTURE + relevant ADR + `.env.example` when adding config; do not create new docs for unchanged templates.  
Final report list changed files, obsolete-file suggestions (not deleted), checks run/not run, failures, assumptions and user questions.  
Respond in user's language; concise but complete; honestly mark inferred vs verified.  
No hidden thinking; no claiming undone work.  
When feature instruction conflicts with PRD/AGENTS/user higher instruction, say conflict + chosen reading; if not permitted to resolve, ask instead of silently implementing.

## 12. Current template state

Only docs + standalone prototypes + minimal `package.json.name=khane-moallem`. No Next.js source, DB migrations, package dependencies or test runner installed yet. standalone login test credentials `admin/1234` are prototype only; production admin must be securely seeded. Original topic references in historical files should not be copied into khane-moallem. Nothing was deleted.
