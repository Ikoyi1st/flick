# Flick Lite

A cut-down payment gateway: a Public API for merchants, a signed processor callback endpoint, a Merchant API and a React dashboard.

- Contract: [`openapi.yaml`](openapi.yaml) (committed before the endpoints; see `git log`)
- Backend: .NET 10 Minimal APIs, EF Core, MySQL 8 (Pomelo), xUnit — `backend/`
- Frontend: React 19, Vite, strict TypeScript, TanStack Router + Query, React Hook Form + Zod, Vitest — `frontend/`

> **Verification status (read this first).** The frontend was built, type-checked and tested (75 Vitest tests pass, `pnpm build` succeeds).
> The **backend was written but never compiled or run**: the environment it was authored in had no .NET SDK and no route to download one.
> Expect to fix a few compile errors on first `dotnet build`. See "Not done / known gaps" below.

## Run it

Prerequisites: .NET 10 SDK, Docker, Node 22+, pnpm.

```bash
# 1. MySQL 8
docker compose up -d

# 2. API (Development environment: applies the schema, seeds two merchants, enables the simulator)
cd backend/src/FlickLite.Api
dotnet run --launch-profile http   # or: ASPNETCORE_ENVIRONMENT=Development dotnet run
# -> http://localhost:5080

# 3. Dashboard
cd frontend
pnpm install
pnpm dev
# -> http://localhost:5173 (proxies /v1 to the API)
```

Tests:

```bash
cd backend && dotnet test            # xUnit; integration tests run the real HTTP pipeline on in-memory SQLite
cd frontend && pnpm install && pnpm test
```

Regenerate the typed API client after editing `openapi.yaml`: `cd frontend && pnpm generate:api`.

## Seeded credentials (TEST VALUES ONLY — not real secrets)

Only SHA-256 hashes are stored in the database. The plaintext values below are fixed dev constants (`DevSeed` in `backend/src/FlickLite.Api/Data/DbInitializer.cs`) and are also logged once when each merchant is first seeded.

| Merchant | Secret key (Public API) | Dashboard token (Merchant API) |
|---|---|---|
| Mama Put Kitchen | `sk_test_Qm4Zr8LxT2vN7pYc9KdWb5HaJ3Fe6UsG` | `dash_test_aT7Lk2Pq9XvB4mZc8RnY5dWe3HsJ6UfG` |
| Lagos Gadgets Ltd | `sk_test_Hn6Bw3VdR9yKq2MtXc5LpZ8aEj4FuSgT` | `dash_test_Zc9Rm4KtW7bXq2NvLd5YpHe8AjS3UfGg` |

Processor secret (dev): `whsec_test_dev_only_not_a_real_secret` (`Processor:Secret` in `appsettings.Development.json`; override with the `Processor__Secret` environment variable).

## Try it by hand

```bash
KEY=sk_test_Qm4Zr8LxT2vN7pYc9KdWb5HaJ3Fe6UsG
curl -s localhost:5080/v1/payments -H "Authorization: Bearer $KEY" -H "Idempotency-Key: demo-1" \
  -H "Content-Type: application/json" \
  -d '{"amount":500000,"currency":"NGN","reference":"order-1042","customer_email":"ada@example.com"}'

# Simulate the processor (signed). Amount is in kobo here; the script converts it to the naira string.
node scripts/simulate-callback.mjs pay_<id> 500000 charge.succeeded
```

In the dashboard, the payment detail page has a dev-only **Processor simulator** panel that does the same through `POST /v1/dev/payments/{id}/simulate-callback` (only mapped in the Development environment).

## What is done

Core requirements, as written (backend untested at runtime, see above):

- Integer-kobo money; fee 1.5% capped at 200,000 with `decimal` + `MidpointRounding.ToEven`; `amount`/`fee`/`net` stored. Fee table is a test.
- Two seeded merchants; only hashes of secret keys and dashboard tokens stored.
- `POST /v1/payments` (required `Idempotency-Key`, unique reference per merchant), `GET /v1/payments/{id}` (403 for another merchant).
- `POST /v1/processor/callbacks`: HMAC-SHA256 over the raw body (constant-time compare), naira-string amount check, duplicates change nothing.
- Payment state machine with a status-history row for every transition.
- Merchant API: list (status filter, page pagination, newest first), detail with history, create.
- RFC 7807 problem details for every error.
- Tenant isolation: all merchant queries scoped by merchant id; integration tests cover both APIs.
- Simulator: script + dev-only button.
- Dashboard: list (filter, pagination, loading/empty/error states), detail with timeline, create form (exact naira→kobo, Zod, double-submit guard, list refreshes without reload). API calls go only through the client generated from `openapi.yaml`.
- Tests: backend fee table, rejected transitions, idempotent replay, signature failure (including body changed after signing), amount mismatch, cross-merchant isolation; frontend money conversion, form validation, double-click, list states, create flow.

Also done beyond the minimum: same-key-different-body returns 422 and unique indexes make concurrent creates safe (part of S3; the concurrency *test* is not included).

## Not done / known gaps

- **Backend never compiled or run.** No .NET SDK was available. Package versions in the `.csproj` files (notably `Pomelo.EntityFrameworkCore.MySql` 10.x) were not checked against NuGet.
- **No EF migrations are committed.** `dotnet ef migrations add Initial` could not be run, so `DbInitializer.EnsureSchemaAsync` falls back to `EnsureCreated()` when no migrations exist. To satisfy the brief: `cd backend/src/FlickLite.Api && dotnet ef migrations add Initial` and commit the result; the app then uses `Migrate()` automatically.
- The API is not containerised: `docker compose` runs MySQL only.
- Integration tests use in-memory SQLite, not MySQL, so MySQL-specific behaviour (collations, unique-index error shapes) is untested.
- A test for concurrent same-key requests was written then removed (SQLite in-memory shares one connection, so it would not be a faithful test); the unique-index design is there but unproven.
- Stretch goals S1, S2, S4, S5, S6 are not attempted.
- No Playwright/axe checks; accessibility was handled by hand (labels, roles, text status badges) and not audited.

## Time spent

**To be filled in by the author.** (An AI assistant produced the first draft of this repository; the real hours you spend reading, running and fixing it are what the brief asks for.)
