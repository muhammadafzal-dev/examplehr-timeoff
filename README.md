# ExampleHR — Time Off

Take-home submission. **Repo:** https://github.com/muhammadafzal-dev/examplehr-timeoff

Next.js (App Router) + TanStack Query + Redux Toolkit + Tailwind + Storybook + MSW.
Read [`docs/TRD.md`](docs/TRD.md) for the design reasoning, alternatives considered,
and test strategy.

## Quick start

```bash
yarn install
yarn dev            # http://localhost:3000
```

Open `/employee` to submit requests, `/manager` to approve them. The role selector in
the top nav switches the active persona.

## Scripts

| Command | Purpose |
|---|---|
| `yarn dev` | Run Next.js dev server (route handlers serve the mock HCM) |
| `yarn build` | Production build |
| `yarn typecheck` | `tsc --noEmit` |
| `yarn lint` | ESLint |
| `yarn test` | Vitest unit + integration (jsdom + MSW) |
| `yarn test:coverage` | Vitest + v8 coverage |
| `yarn test:storybook` | Storybook interaction tests in Vitest browser mode |
| `yarn test:e2e` | Playwright E2E (boots dev server, hits mock HCM) |
| `yarn storybook` | Storybook on http://localhost:6006 |
| `yarn build-storybook` | Static Storybook build for Chromatic / Vercel |

## Demo controls

The yellow strip above every page (`DebugPanel`) lets you exercise the chaos modes
without leaving the app:

- **Trigger anniversary bonus** — applies +3 days to the first balance row, then
  invalidates the query so the UI reconciles. Watch the card flip to "Refreshing
  from HCM…" then update the day count.
- **Chaos preset: off / slow / flaky / lying** — resets the store and reapplies
  a behaviour profile (`latencyMs` / `silentFailureRate` / `silentlyWrongRate`).

An auto-timer also fires a random anniversary bonus every 90 s (configurable via
`HCM_ANNIVERSARY_INTERVAL_MS`, disable with `HCM_ANNIVERSARY_ENABLED=false`).

## Mock HCM

Implemented as Next.js route handlers under `src/app/api/v1/hcm/*`. The store
(`src/server/hcm-store.ts`) enforces per-cell versions, pending accounting, and the
chaos behaviours (silent failures, silently-wrong responses, conflict responses,
configurable latency). Reset and tune via `POST /api/v1/hcm/reset`:

```bash
curl -X POST http://localhost:3000/api/v1/hcm/reset \
  -H 'content-type: application/json' \
  -d '{"reset":true,"behavior":{"latencyMs":250,"silentlyWrongRate":0.1}}'
```

Trigger an anniversary bonus mid-session:

```bash
curl -X POST http://localhost:3000/api/v1/hcm/anniversary-bonus \
  -H 'content-type: application/json' \
  -d '{"employeeId":"emp-001","locationId":"loc-sf","bonusDays":5}'
```

## Stories — the state matrix

The brief asks for stories on _every meaningful UI state_. They live next to their
components and double as interaction tests:

- `BalanceCard.stories.tsx` — fresh, stale, optimistic-pending, refreshed-mid-session,
  exhausted, pending-exceeds-available.
- `RequestForm.stories.tsx` — empty, fills-and-computes-days, exceeds-available,
  submitting, HCM-rejected.
- `RequestList.stories.tsx` — mixed statuses, empty.
- `ApprovalCard.stories.tsx` — fresh, stale, insufficient, balance-unknown,
  version-conflict-reconcile, deciding.
- `EmployeeBalancesPanel.stories.tsx` — loading, happy-path, optimistic-then-succeed,
  HCM-rejected-insufficient, HCM-silent-failure-rolls-back, HCM-silently-wrong-banner,
  version-conflict-during-submit.
- `ManagerQueue.stories.tsx` — empty, with-pending, approve-success,
  approve-hits-version-conflict, approve-silent-failure-rolls-back.

## Layout

```
src/
  app/                          Next.js App Router pages + route handlers
    api/v1/hcm/                 Mock HCM endpoints
    employee/                   Employee view
    manager/                    Manager view
  components/                   Presentational atoms
  domain/                       Branded IDs, Zod schemas
  features/
    balances/                   useBalances, EmployeeBalancesPanel, helpers
    requests/                   useRequests (mutations), EmployeeRequestsPanel
    manager/                    ApprovalCard, ManagerQueue
  lib/                          api-client, query-keys, HcmClientContext
  providers/                    AppProviders, Redux, QueryClient
  server/                       In-memory HCM store + chaos route helpers
  test/                         MSW handlers, scenarios, vitest setup
e2e/                            Playwright specs
docs/TRD.md                     Technical requirements doc
.storybook/                     Storybook config
```

## Deliverables

- TRD — `docs/TRD.md`
- Code — this repo
- Tests — `yarn test` (24 unit/integration) + `yarn test:storybook` (31 interaction)
- Coverage — `yarn test:coverage` (HTML report in `coverage/`)
- Storybook — `yarn storybook` (or `yarn build-storybook` → `storybook-static/`)
