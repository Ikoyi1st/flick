# Decisions, trade-offs and things in the brief I think are wrong

## Things in the brief that I think are wrong or risky

1. **`GET /v1/payments/{id}` returns 403 for another merchant's payment.** That confirms the id exists, which lets a caller probe for valid ids (an enumeration oracle). 404 for both "missing" and "not yours" is the safer default. I implemented 403 as specified on the Public API only, left the Merchant API at 404, and kept payment ids unguessable (96 random bits) so the leak is not exploitable in practice.
2. **The callback `amount` is a naira decimal string while everything else is integer kobo.** Two representations of money invite exactly the "₦50 vs 5,000 kobo" bug. I parse it with `decimal` plus a strict regex (no signs, commas, exponents, or sub-kobo precision) and compare as kobo. A processor payload in kobo would be safer.
3. **The callback signature has no timestamp.** A captured valid callback can be replayed forever. Here the state machine and idempotent duplicate handling make replays harmless, but a signed `t=` with a tolerance window (as the brief itself specifies for outbound webhooks, S1) would be better.
4. **"Duplicates must not change anything" is ambiguous for conflicting callbacks.** I treat a repeat of the *same* outcome as a duplicate (200, `duplicate: true`) and a *different* outcome after a terminal state (e.g. `failed` after `succeeded`) as an invalid transition (409). The processor sees a loud failure for a genuinely contradictory report.
5. **"Never use floating point for money in TypeScript" vs `number`.** The brief mandates `number`. That is safe for integer kobo up to 2^53, and the max amount is 10^9, but only if nothing ever divides. Conversion and formatting here use integer parsing and `%`/subtraction only, never `parseFloat` or `* 100`; the tests include values (0.07, 1.15) where `* 100` gives the wrong answer.
6. **Idempotency scope.** The brief does not say what an idempotency key is scoped to. I scope it to (merchant, API, key), so a key used on the Public API and on the dashboard are independent, and merchants can never collide or see each other's replays.

## Trade-offs and assumptions

- **Key hashing uses plain SHA-256**, not a password hash. Secret keys and tokens are long random strings, so there is nothing to brute-force, and the lookup must be fast and indexable on every request. A human-chosen password would need Argon2/bcrypt.
- **Dev credentials are fixed constants** (clearly marked as test values) so the README can list working keys. Production would generate random keys at provisioning time and show them once.
- **Bearer auth is middleware**, not per-endpoint binding, so an unauthenticated request is always 401 regardless of body validity.
- **Idempotent replay stores the response body**, and the idempotency row is written in the same transaction as the payment. A unique index on (merchant, scope, key) and on (merchant, reference) makes concurrent duplicates safe: the loser catches the unique violation and replays the winner's response.
- **Optimistic concurrency** (`Version`) on payments protects the status transition when two callbacks race.
- **Pagination is page-based** (`page`, `page_size`, `total`). Simple for a dashboard with a page counter; cursor pagination would be better for very large or fast-changing lists.
- **Merchant picker is dev-only**, backed by localStorage; switching merchant clears the TanStack Query cache so one merchant's data is never shown to another.
- **Dev simulator** goes through the same `CallbackProcessor` as the real endpoint (it signs a real body), so it exercises the real signature path; it is only mapped in Development.
- **TypeScript is pinned to 5.x.** `openapi-typescript` crashes on TypeScript 7 (it uses the compiler JS API, which the native port does not expose). Found by running the generator; see `AI_LOG.md`.
- **Tests run on SQLite, production on MySQL.** Faster and Docker-free, at the cost of provider-specific coverage. A Testcontainers-based MySQL run would close that gap.
- **The backend has not been compiled** (no SDK was available while writing it). Treat it as carefully reviewed but unverified code.
