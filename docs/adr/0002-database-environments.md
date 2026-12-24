# ADR-0002: PostgreSQL for Local, Test, and Production

- **Status:** Accepted
- **Date:** 2026-12-11
- **Product:** khane-moallem / خانه معلم

## Context

Suite + hall reservation conflicts require transactional consistency, range exclusion/locking, integer totals, migration reliability, and concurrency testing. Single-user scope does not reduce data integrity requirements. Production must not silently use a database with different concurrency semantics.

## Decision

Use **PostgreSQL** for local development, test, and production. SQLite is not selected. ORM/migration tool selection is pending a separate feature ADR, but raw SQL or typed ORM must emit PostgreSQL-compatible migrations. No `create_all()` in application startup.

Recommended local database name `khane_moallem`; `DATABASE_URL` example:

```text
postgresql://postgres:postgres@localhost:5432/khane_moallem
```

No real credential is committed; safe `.env.example` values only.

## Consequences

- Same database semantics in local/test/production.
- Concurrency tests run on real PostgreSQL.
- `btree_gist`, `daterange`, `tstzrange`, exclusion constraints, transactions, `FOR UPDATE`, `SKIP LOCKED` if needed.
- Reversible migrations + backup + restore + least privilege + CI PostgreSQL.
- Schema + seed migration + rollback tested.
- Hosted PostgreSQL version must support required extensions/range constraints.

## References

- `0003-booking-concurrency.md`
- `../ARCHITECTURE.md`
- `../PRD.md`
