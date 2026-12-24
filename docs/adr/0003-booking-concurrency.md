# ADR-0003: Suite + Hall Reservation Concurrency

- **Status:** Proposed — finalize mechanism before reservation implementation
- **Date:** 2026-12-11
- **Product:** khane-moallem / خانه معلم

## Context

Two admin/reception requests can try to reserve overlapping time. Single-user UI doesn't prevent duplicate tabs, retries, concurrent API calls, or two staff-side browser sessions in real deployment (even though account count is one). Application `check available then insert` alone permits race conditions.

**Suite:** 13 independently reservable suites; reservation range half-open `[checkIn,checkOut)`; back-to-back allowed; checkout=checkin boundary okay; one suite cannot have two active overlapping reservations. No shared capacity across suites.

**Hall:** one shared hall; reservation range half-open `[startAt,endAt)`; back-to-back allowed; no active overlapping event. Event type/package doesn't create parallel halls.

## Decision

Use one PostgreSQL transaction per create/update/cancel. Re-check validity + conflict + pricing + order totals inside transaction. Prevent duplicate retries with idempotency keys. Protect updates from stale writes. Exclude `Cancelled`,`NoShow` suite reservations and `Cancelled` hall reservations. `Cancelled` releases availability. Cancellation does not delete history.

Candidate database invariant for suites:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

EXCLUDE USING gist (
  suite_id WITH =,
  daterange(check_in, check_out, '[)') WITH &&
) WHERE (status IN ('Draft','Confirmed','CheckedIn'))
```

Candidate database invariant for hall:

```sql
EXCLUDE USING gist (
  tstzrange(start_at, end_at, '[)') WITH &&
) WHERE (status IN ('Draft','Confirmed'))
```

Apply as named reversible constraints if supported. Alternative mechanism: lock resource row `SELECT ... FOR UPDATE`, re-run overlap query in same transaction, then insert/update. Single hall can lock a stable hall record; suite can lock `suites.id`. Choose final mechanism + exact statuses + syntax after migration tests. Return `409 Conflict` with Persian UI message. Map race conflict + serialization retry safely; never blindly retry without rechecking.

No invented `setupTime`, `cleanupTime`, `buffer`, scheduling hours, maximum duration, capacity, or `group booking`. Add only after product requirement.

## Consequences

- Correctness doesn't depend on check-then-insert in JS.
- Concurrent tests must use real PostgreSQL + barriers, not sleep-only tests.
- Edit tests exclude self + check new range + recheck cancellation.
- Back-to-back test required.
- Cancelled/noShow tests + history tests.
- Conflict error shape + user message test.
- Migration rollback + backfill on populated DB test; existing conflicts must block migration or be explicitly reconciled by user, never silently deleted.

## References

- `0002-database-environments.md`
- `0004-timezone-model.md`
- `../PRD.md` §6, §8, §10
- F-003 suites, F-004 hall features in `../../Task-List.md`
