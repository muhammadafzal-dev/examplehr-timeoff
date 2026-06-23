# Technical Requirements Document — ExampleHR Time-Off Frontend

> Companion to the take-home brief. Defines _what_ the frontend must do, _how_ it does it,
> _why_ that choice over the alternatives, and _how_ the test suite proves none of it can
> regress silently.
>
> **Repo:** https://github.com/muhammadafzal-dev/examplehr-timeoff
> **Run:** `yarn install && yarn dev` (app) · `yarn storybook` (state matrix) · `yarn test` (24 unit) · `yarn test:storybook` (31 interaction)

---

## 1. Product context (restated)

- ExampleHR is the **UI layer**. The HCM (Workday/SAP-like) is the **source of truth**.
- Two personas:
  - **Employee**: see per-location balances and submit time-off requests.
  - **Manager**: approve/deny pending requests with a balance valid _at the moment of
    approval_.
- HCM is hostile in three ways:
  1. Other systems mutate balances too (anniversary bonuses, year start).
  2. Latency is real (real-time per-cell read, expensive corpus read).
  3. Responses are not always honest (silent failures, silent-success-but-wrong).

The UI must feel instant, never lie ("approved!" → "actually denied"), and recover
gracefully when HCM contradicts something we already showed.

---

## 2. Architectural overview

```
Browser
 ├─ Next.js App Router (src/app)
 │   ├─ /employee  → EmployeeBalancesPanel + EmployeeRequestsPanel
 │   ├─ /manager   → ManagerQueue
 │   └─ /api/v1/hcm/* (route handlers = Mock HCM)
 │
 ├─ Providers (src/providers)
 │   ├─ AppProviders (HeroUI + Redux + TanStack Query + HCM client)
 │   ├─ Redux store (UI state only, redux-persist for role + active IDs)
 │   └─ QueryClient (server cache, optimistic mutations, background refetch)
 │
 ├─ Domain + features (src/domain, src/features, src/lib)
 │   ├─ Branded IDs (EmployeeId, LocationId, RequestId)
 │   ├─ Zod schemas validated at every HCM boundary
 │   ├─ HcmClient (native fetch + AbortController + Zod parse)
 │   └─ Hooks: useEmployeeBalances, useSubmitRequest, useDecideRequest
 │
 └─ Server (src/server)
     ├─ hcm-store.ts (in-memory state machine with versions + invariants)
     └─ route-helpers.ts (chaos: latency, silent failures, silently wrong)
```

### Component → concern map

| Concern | Owner |
|---|---|
| Routing, SSR shell | `app/layout.tsx`, page files |
| Server cache, optimistic UI, retries, dedupe | TanStack Query + custom mutation hooks |
| Client UI state (role, draft, active IDs) | Redux Toolkit + redux-persist |
| Wire-format validation | `src/lib/api-client.ts` (Zod) |
| Domain invariants (version bump on every write) | `src/server/hcm-store.ts` |
| Chaos engineering (latency, silent failures) | `src/server/route-helpers.ts` |
| Per-state visualisation | Storybook stories under each feature |
| Per-state assertion | Story `play` functions + Vitest unit + Playwright E2E |

---

## 3. Key challenges and design decisions

### 3.1 Optimistic vs pessimistic updates — and where each applies

**Decision: Optimistic for both submit and approve. Honest about it.**

| | Submit request | Decide request |
|---|---|---|
| Pattern | Optimistic | Optimistic |
| Why | Instant UI feel, employee shouldn't sit on a spinner | Same — manager queues are noisy; latency multiplies |
| Rollback on `HcmApiError` | Yes (`onError` restores previous cache) | Yes |
| Rollback on `HcmSilentFailureError` (204) | Yes — empty success = unknown | Yes |
| Rollback on `silentlyWrong` (HTTP 200 but flagged) | Keep the optimistic value, **force-invalidate** to truth | Same |
| User signal on reconcile | `HcmStatusBanner` with copy explaining the rollback / reconciliation | Per-card `reconcileMessage` |

**Alternatives considered**:

- _Pessimistic_ (wait for HCM, then show outcome): rejected. Submit feels slow when HCM
  is 600 ms p50. Approval queues compound the pain.
- _Optimistic-with-no-honesty_ (just paint success): rejected. Brief explicitly forbids
  "approved → actually denied". Silent rollback would erode trust.
- _Optimistic with optimistic-write-through to local "approved" state_: rejected for the
  manager flow because the brief calls out that the balance shown at decision time must
  be the **HCM's truth**, not our cache. We always fetch the latest balance on mount and
  use its `version` as the optimistic-concurrency token.

### 3.2 Cache invalidation strategy

TanStack Query keys are deliberately narrow (see `src/lib/query-keys.ts`):

```
['hcm', 'balances']
['hcm', 'balances', 'employee', <employeeId>]
['hcm', 'balances', 'cell', <employeeId>, <locationId>]
['hcm', 'requests']
['hcm', 'requests', 'pending']
```

| Trigger | What invalidates |
|---|---|
| Submit request (success or error) | Both `balances` and `requests` lists |
| Decide request (success or error) | Both lists |
| `silentlyWrong: true` from HCM | Force-invalidate same scope to refetch authoritative state |
| `VERSION_CONFLICT` (409) | Force-invalidate balance list so user/manager sees the new version |
| Window focus | Background refetch via `refetchOnWindowFocus: true` |
| Mount of `useBalanceCell` | `refetchOnMount: 'always'` so manager always sees fresh truth |

**Alternative considered**: tag-based invalidation (RTK Query / Apollo). Rejected because
TanStack Query's `setQueryData` + `cancelQueries` gives us atomic optimistic updates with
rollback semantics that map directly to React state. RTK Query was on the table — the
hybrid below is the deliberate compromise.

### 3.3 Reconciling background refresh with in-flight user actions

This is the bug the take-home asks about directly. Sequence:

1. User opens employee view. `useEmployeeBalances` returns version v3.
2. User opens request form for SF, sees 14 available.
3. **Background refetch fires** (60 s interval or window focus). HCM responds with v5 because
   an anniversary bonus added 5 days.
4. User submits — optimistic UI applies, mutation sends `expectedVersion = 5`.

Three things make this safe:

- The mutation reads `expectedVersion` from `balance.version` **at submit time**, not at
  draft time. The form binds to the latest cache slice.
- HCM compares `expectedVersion` to its own; a conflict returns `409 VERSION_CONFLICT` and
  the UI surfaces "your balance changed in HCM while you were filling this out".
- `cancelQueries` in `onMutate` halts in-flight background refetches that would clobber
  the optimistic state mid-flight.

For the manager flow the same pattern is enforced server-side: `decideRequest` requires
`expectedVersion === balance.version` or it 409s. The card UI shows "Possibly stale —
refreshing" the moment a fresh fetch is in flight.

### 3.4 "HCM is silently wrong" — the trickiest case

HCM can return `200 OK` with a `silentlyWrong: true` flag (a mock for the real-world
"the response looks fine but isn't"). The client treats this as: **the UI is allowed to
remain optimistic for now, but a reconciliation banner appears and a `invalidateQueries`
fires immediately**. Next render uses authoritative truth. The user is told this in
plain language instead of being silently overridden.

### 3.5 Why TanStack Query + Redux (hybrid) instead of one or the other

| Need | Owner | Why |
|---|---|---|
| Server cache, dedupe, retries, optimistic mutations, background refetch | TanStack Query | Built for exactly the brief's challenges. Wheel-reinvention via Redux is documented misery. |
| Client UI (active role, draft form, active employee/manager IDs) | Redux Toolkit + redux-persist | The user opted in (saved preference). Persists across reload. Tiny. |
| Toasts, modals, transient | Redux UI slice + local component state | Local is enough; no need for context proliferation. |

**Alternatives considered**:

- _Redux Toolkit + RTK Query alone_: less ceremony but optimistic mutation rollback is
  more code than TanStack Query's `onMutate` / `onError` contract.
- _Zustand_: tempting, but the user explicitly prefers Redux Toolkit (memory).
- _Server Components fetching balances_: rejected because the entire interesting behaviour
  (optimistic UI, background refetch, conflict reconciliation) is client-only.

### 3.6 Type safety and validation

- Branded IDs (`EmployeeId`, `LocationId`, `RequestId`) prevent the classic
  swap-the-arguments bug.
- Every HCM read **and write** goes through a Zod schema (`src/lib/api-client.ts`).
- Discriminated `RequestStatus` makes illegal states unrepresentable.

---

### 3.7 The anniversary-bonus auto-timer

`instrumentation.ts` (Next.js's process-bootstrap hook) starts a `setInterval`
that fires every `HCM_ANNIVERSARY_INTERVAL_MS` (default 90 s) and applies a
random +1..+3 day bonus to a random balance row. This is the "the HCM mutated
under you" scenario from the brief, observable without curl. Disable via
`HCM_ANNIVERSARY_ENABLED=false` in CI/test runs.

Because the store is in-process and shared across all route handlers, the next
poll from `useEmployeeBalances` / `useAllBalances` picks the bumped version up
and the `BalanceCard` flashes "Refreshing from HCM…" then settles on the new
number — exactly the reconciliation the brief asks the UI to handle.

## 4. Mock HCM behaviour

Implemented as Next.js route handlers under `/api/v1/hcm/*`.

| Endpoint | Method | Purpose |
|---|---|---|
| `/balances` | GET | Full corpus — used for hydration + reconciliation |
| `/balances/cell?employeeId=…&locationId=…` | GET | Authoritative per-cell read (manager approval moment) |
| `/requests` | GET | All requests |
| `/requests` | POST | Create request (optimistic-concurrency on `expectedVersion`) |
| `/requests/[id]/decision` | POST | Approve/deny (also concurrency-checked) |
| `/anniversary-bonus` | POST | Trigger a balance bump (the brief's anniversary scenario) |
| `/reset` | POST | Reset store + tune chaos rates (used by E2E + Storybook) |

The in-memory store enforces:

- Per-cell `version` bumps on every write — the optimistic-concurrency token.
- `pendingDays` accounting on create + decide.
- `INSUFFICIENT_BALANCE` (409) when `days > availableDays − pendingDays`.
- `VERSION_CONFLICT` (409) when client expected version mismatches server version.
- `INVALID_DIMENSION` (400) for non-existent employee/location combos.
- Configurable chaos: `latencyMs`, `silentFailureRate`, `silentlyWrongRate`.

---

## 5. Test strategy — what guards what

| Layer | Tool | Guards | Why this layer |
|---|---|---|---|
| Unit | Vitest + jsdom | Pure helpers (`balance-helpers.ts`), domain logic | Fast, deterministic, parallel by default |
| Domain integration | Vitest + Node | `hcm-store.ts` invariants (version bump, insufficient balance, conflict, decided-twice) | The store IS the simulated HCM — its bugs would fake-pass every UI test |
| Client integration | Vitest + jsdom + MSW + React Query | Hooks (`useSubmitRequest`, `useDecideRequest`) including rollback paths | This is where the optimistic+reconcile contract actually lives |
| Wire contract | Vitest + MSW | `HcmClient` — every error code, silent-failure, validation rejection | Boundary code — must be paranoid |
| Visual state matrix | Storybook + interaction tests (Vitest browser) | _Every meaningful UI state_ called out in the brief: loading, empty, stale, optimistic-pending, optimistic-rolled-back, HCM-rejected, HCM-silently-wrong, balance-refreshed-mid-session, version-conflict | The brief literally lists these. Stories double as docs + tests. |
| E2E | Playwright | Cross-cutting golden path: employee submits → manager approves → employee sees approval | Catches plumbing breaks between pages, providers, server state |

**Deliberate non-goals** (called out so a reader doesn't ask "why not?"):

- _No snapshot tests on JSX_. They rot, they teach nothing about behaviour. Story
  interaction tests + a11y addon cover regressions better.
- _No mutation testing (Stryker)_. Recommended in our style guide but out of scope for
  the take-home.
- _No contract tests against a real HCM_. The mock IS the contract here. The boundary is
  defined in Zod schemas that the client uses on every response — schema drift = test
  failure.

---

## 6. Operational concerns

- **Failure modes are explicit, not swallowed.** `HcmApiError` carries the HCM error
  code so the UI can pick the right copy. `HcmSilentFailureError` is its own type so
  the UI can render a different banner.
- **Timeouts** on every HCM call (`AbortController`, 8 s default).
- **No `Thread.sleep` / `setTimeout` waits in tests**. Awaits + `waitFor`.
- **No secrets, no PII in logs.** No logger configured client-side; the mock store also
  doesn't log balances.

---

## 7. Out of scope (for the take-home)

- Auth. Both views have a role selector in the nav for demo purposes.
- Real i18n (English copy only).
- Storybook deployment to Chromatic — runnable locally with `yarn storybook`,
  buildable with `yarn build-storybook`.
- Server-side persistence — store is in-memory and resets when the dev server restarts
  (intentional: matches the brief's "treat as a test harness").

---

## 8. Risk register

| Risk | Likelihood | Mitigation |
|---|---|---|
| TanStack Query cache + Redux UI state desync | low | The two own disjoint slices (server vs UI). Documented above. |
| Optimistic update displayed forever if both `onSuccess` and `onError` skip | low | `onSettled` always invalidates both lists. |
| Mid-session HCM bonus invisible to user | medium | 60 s polling + `refetchOnWindowFocus`; covered by `BalanceCard.stories` `RefreshedMidSession`. |
| Manager approves on a balance HCM has already moved | medium | `VERSION_CONFLICT` enforced server-side, reconciliation banner client-side, dedicated story `ApproveHitsVersionConflict`. |
| `silentlyWrong: true` ignored by client | high if wrong | Force `invalidateQueries` + visible warning banner; covered by `HcmSilentlyWrongShowsReconcileBanner` story. |
