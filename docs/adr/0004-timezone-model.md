# ADR-0004: Timezone + Date Model for Khane Moallem

- **Status:** Accepted baseline
- **Date:** 2026-12-11

## Context

Suite reservations are check-in/check-out **nights** in property-local time. Hall events have exact start/end timestamps. Display in Persian UI, store reliable comparable timestamps, avoid DST/timezone errors. PostgreSQL + JavaScript/Node date handling must not mix local timestamps with UTC.

## Decision

- Property timezone: **`Asia/Tehran`**.
- Language/direction: Persian RTL; Jalali/Persian calendar for UI can be added without changing stored Gregorian dates; don't invent conversion details untested.
- Suite `checkIn`, `checkOut`: property-local calendar dates (`YYYY-MM-DD` internally); `[checkIn,checkOut)`. `nights=checkOut-checkIn`, positive. Check-in/out local times are separate policy not invented.
- Hall `startAt`,`endAt`,`createdAt`,`updatedAt`,`issuedAt`: UTC timestamps stored `timestamptz`, serialized ISO 8601 UTC with `Z`; render in `Asia/Tehran`.
- All system timestamps: UTC. No local-time persistence.
- `durationHours` derived from actual `endAt-startAt`, formatted/validated according to confirmed scheduling granularity. No hardcoded local-time UTC offset; use IANA timezone conversion, not fixed +03:30, because DST rules can change.
- Reservation queries evaluate property-local suite dates; hall range comparisons use UTC timestamps.
- Tests include Tehran conversion, DST if applicable, date boundaries, check-in/check-out, back-to-back, month/year, invalid dates, concurrent timezone scenarios.
- Hall scheduling grid minimum granularity + opening hours + DST behavior pending product confirmation; not invented.

## Consequences

- UI conversion centralized in shared time utilities.
- DB `date` for suite nights; `timestamptz` for hall events.
- UTC persistence doesn't mean UTC display; display converts to `Asia/Tehran`.
- `Asia/Tehran` name retained even where current DST rules differ; test against runtime tzdata version.
- Invoices display issuedAt in property timezone but preserve UTC source.
- Suite pricing per night unaffected by hall timezone conversion.

## References

- `../PRD.md` §4, §6, §10, §11
- `../ARCHITECTURE.md`
