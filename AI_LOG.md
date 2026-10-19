# AI log

Entries are drawn from the actual build session with Claude Code. **Review and edit these in your own words before submitting**: you must be able to explain every line in the debrief, and the brief asks for an honest account of how *you* used the assistant.

---

### 1. Project rules first
- **Asked:** Read the assignment and set up the repo before any code: `CLAUDE.md`, `.gitignore`, `docker-compose.yml`.
- **Came back:** A `CLAUDE.md` encoding the non-negotiables (integer kobo, fee rounding, tenant scoping, HMAC over raw bytes, state machine, problem+json, contract-first).
- **Kept:** All of it. It is the context the assistant worked from for the rest of the session.

### 2. Contract before code
- **Asked:** Write `openapi.yaml` and commit it before any endpoint.
- **Came back:** A full OpenAPI 3.0 document including the dev simulator and RFC 7807 error responses; YAML validated by parsing.
- **Kept:** Committed on its own (`git log` shows it ahead of the endpoints). It later drove the generated TypeScript client.

### 3. AI was wrong: a fee test expectation
- **Asked:** Add cap-boundary cases to the fee tests.
- **Came back:** A case claiming `13,333,333 -> 199,999`, with a comment doubting itself.
- **Noticed:** Recomputing the cases with exact decimal arithmetic (Python `Decimal`, `ROUND_HALF_EVEN`) showed 13,333,333 × 1.5% = 199,999.995, which rounds to 200,000.
- **Changed:** Fixed the expectation and added 13,333,000 → 199,995 as the genuine "just under the cap" case. Lesson: verify expected values independently of the code under test.

### 4. AI was wrong: TypeScript 7 broke the client generator
- **Asked:** Install the frontend stack and generate the client from `openapi.yaml`.
- **Came back:** `pnpm add` resolved TypeScript 7.0.2; `openapi-typescript` then crashed (`ts.factory` undefined).
- **Noticed:** The generator failed immediately with a stack trace.
- **Changed:** Pinned `typescript@5` (the generator uses the compiler JS API that TS 7 does not expose). Recorded in `DECISIONS.md`.

### 5. AI was wrong: a nonsense test parameter
- **Asked:** Zod schema tests for the amount field.
- **Came back:** An `it.each` entry that was a convoluted ternary which always evaluated to `'1.99'`.
- **Noticed:** Reading the generated test before committing.
- **Changed:** Replaced with the plain literal.

### 6. Mutation check on the double-submit test
- **Asked:** Prove the double-click test can actually fail.
- **Came back:** A temporary edit removing the in-flight guard and the disabled attribute; the test failed with "called 2 times"; file restored and the test passed again.
- **Kept:** The test, now known to be meaningful.

### 7. Floating-point traps in the money tests
- **Asked:** Make sure naira→kobo conversion is exact.
- **Came back:** Integer-parsing conversion (no `parseFloat`/`* 100`) plus tests on values where doubles drift (0.07, 1.15, 4.35, 19.99).

### 8. Backend written without a compiler
- **Asked:** Build the .NET backend.
- **Came back:** Complete backend and tests, but the environment had no .NET SDK and the proxy blocked downloading one, so **none of it has been compiled or run**.
- **Kept / did:** Said so plainly in `README.md` and `DECISIONS.md`. Also could not generate EF migrations, so there is an `EnsureCreated` fallback and an instruction to run `dotnet ef migrations add Initial`.
- **Removed:** A concurrent same-key test that would not have been faithful on a shared in-memory SQLite connection, and a simulator test that tested a route not mapped in the Testing environment.

### 9. Dashboard UI template and sidebar
- **Asked:** Match the Flick dashboard at `https://flick-nine-neon.vercel.app/` and the attached screenshot, including a sidebar that opens and closes.
- **Came back:** A dark collapsible desktop rail, mobile navigation drawer, light dashboard header, payment summary cards, recent-payment table, search/status filters, and a Developers navigation page.
- **Kept:** The generated API client and existing merchant-scoped payment query. Summary figures are explicitly limited to the latest fetched page rather than presented as account-wide totals. Payment creation and detail remain available under the Payments route.
- **Changed:** `/` is now the Overview page; the list moved to `/payments`, and list/create/detail navigation and their existing route tests were updated. No API contract or endpoint changed.
- **Verification:** `pnpm build` passed before the final refresh-button and summary-loading refinements. Browser review used a local intercepted sample response (the backend was not running), verified desktop collapse/expand, mobile drawer open/Escape close, the Developers route, four rendered rows, and no desktop page overflow. Vitest worker startup timed out in the full run; a later targeted run passed the two NewPaymentFlow tests but could not start the PaymentsList worker. The user denied the subsequent DashboardPage test command, so the new dashboard tests were not run.
