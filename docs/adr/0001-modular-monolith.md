# ADR-0001: Start khane-moallem as a Modular Monolith

- **Status:** Accepted
- **Date:** 2026-12-11
- **Product:** khane-moallem / خانه معلم

## Context

The initial product is a single-user administration system for 13 suites, one hall, meals, drinks, reservation conflict checks, pricing, invoices, and audit. Strongly consistent transactions are required. Operational simplicity and rapid iteration matter; no multi-tenant/distributed scale requirement exists.

## Decision

Build **Next.js + Node.js + PostgreSQL** as a modular monolith with explicit domain boundaries and one primary relational database. Modules include `auth`, `suites`, `hall`, `orders`, `pricing`, `invoices`, `admin`, `audit`, `shared`. No microservices in initial releases. Keep pure pricing separate from persistence/API. All reservation writes use PostgreSQL transactions + race-safe availability checks.

## Alternatives considered

- Microservices: rejected; distributed transactions/operations not justified.
- Framework-free Node only: rejected; Next.js supplies Persian frontend + Node API in one project.
- Separate Vue/FastAPI: rejected; current user requests Next.js + Node.js.
- Single-file script: rejected; pricing + concurrency + audit need modular testable boundaries.

## Consequences

- Simpler deployment, debugging, migration, transactional consistency.
- Module boundaries allow future extraction but no premature service split.
- PostgreSQL exclusion constraints or per-resource locking required; in-memory checks insufficient.
- Database schema + pricing source of truth must remain consistent.
- No legacy delivery-domain modules are copied.

## References

- `../PRD.md`
- `../SRS.md`
- `../ARCHITECTURE.md`
- `0003-booking-concurrency.md`
