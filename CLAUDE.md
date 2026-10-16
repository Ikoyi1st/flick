# Flick Lite — project context for the AI assistant

Flick Lite is a cut-down payment gateway: a Public API for merchants, a processor callback
endpoint, a Merchant API, and a React dashboard. Read `openapi.yaml` before touching any endpoint.

## Stack (fixed)
- Backend: .NET 10, ASP.NET Core **Minimal APIs**, EF Core + migrations, MySQL 8 (Pomelo). Tests: xUnit.
- Frontend: React 19, Vite, TypeScript `strict`, TanStack Router + Query, React Hook Form + Zod.
  Tests: Vitest + Testing Library. Package manager: **pnpm**.

## Non-negotiable rules
1. **Contract first.** `openapi.yaml` changes are committed *before* the endpoints that implement them.
   The frontend calls the API only through the client generated from it (`pnpm generate:api`).
   Never hand-write `fetch` calls to API endpoints.
2. **Money is integer kobo.** `long` in C#, `number` (integer) in TS. ₦1 = 100 kobo. Currency is only `NGN`.
   Never use `float`/`double`/`Number` fractions/`parseFloat` for money, in either language.
3. **Fee** = 1.5% of amount, capped at 200,000 kobo, computed with `decimal` and
   `Math.Round(..., MidpointRounding.ToEven)`. Store `amount`, `fee`, `net` on every payment.
4. **Amount bounds:** 100 ≤ amount ≤ 1,000,000,000 kobo.
5. **Tenant isolation.** Every query on payments is scoped by the authenticated merchant id.
   The only unscoped lookups are the processor callback (signed, no merchant context) and the
   Public API `GET /v1/payments/{id}` (which must return 403 for another merchant's payment).
6. **Secrets:** store only SHA-256 hashes of merchant secret keys / dashboard tokens. The processor
   secret comes from configuration (`Processor:Secret`) / env, never hard-coded in logic.
7. **Callbacks:** verify HMAC-SHA256 over the *raw* request body (constant-time compare) before
   parsing. Amount arrives as a naira decimal string; parse with `decimal`, compare as kobo.
   Duplicates must change nothing.
8. **State machine:** only `pending → succeeded|failed|expired`. Every transition writes a
   `payment_status_history` row (from, to, cause, time).
9. **Errors** are RFC 7807 `application/problem+json`.
10. **No real secrets** in the repo. Test values must be clearly marked as test values.

## Working agreements
- Small commits, no squashing. Tests accompany behaviour changes.
- When the brief seems wrong or risky, record it in `DECISIONS.md` instead of silently deviating.
- Keep `AI_LOG.md` honest: what was asked, what came back, what was kept/changed/rejected and why.
