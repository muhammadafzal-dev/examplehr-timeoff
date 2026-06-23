import { http, HttpResponse, delay } from 'msw'
import type {
  Balance,
  CreateRequestInput,
  DecideRequestInput,
  EmployeeId,
  LocationId,
  RequestId,
  TimeOffRequest,
} from '@/domain/types'

type State = {
  balances: Balance[]
  requests: TimeOffRequest[]
}

export type ScenarioOptions = {
  state?: State
  latencyMs?: number
  silentFailureOn?: ReadonlySet<'POST_REQUESTS' | 'POST_DECISION' | 'GET_BALANCES'>
  silentlyWrongOn?: ReadonlySet<'POST_REQUESTS' | 'POST_DECISION'>
  rejectCreateWith?: { code: string; message: string; status: number }
  rejectDecisionWith?: { code: string; message: string; status: number }
  injectMidSessionBonus?: { afterMs: number; locationId: LocationId; bonusDays: number }
}

const DEFAULT_STATE: State = {
  balances: [
    {
      employeeId: 'emp-001' as EmployeeId,
      locationId: 'loc-sf' as LocationId,
      locationName: 'San Francisco',
      policyName: 'Standard PTO',
      availableDays: 14,
      pendingDays: 0,
      asOf: new Date('2026-06-23T12:00:00Z').toISOString(),
      version: 1,
    },
    {
      employeeId: 'emp-001' as EmployeeId,
      locationId: 'loc-ny' as LocationId,
      locationName: 'New York',
      policyName: 'Standard PTO',
      availableDays: 6,
      pendingDays: 0,
      asOf: new Date('2026-06-23T12:00:00Z').toISOString(),
      version: 1,
    },
  ],
  requests: [],
}

function err(code: string, message: string, status: number) {
  return HttpResponse.json(
    {
      code,
      message,
      requestId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
    },
    { status },
  )
}

export function scenario(options: ScenarioOptions = {}) {
  const state: State = options.state
    ? {
        balances: options.state.balances.map((b) => ({ ...b })),
        requests: options.state.requests.map((r) => ({ ...r })),
      }
    : {
        balances: DEFAULT_STATE.balances.map((b) => ({ ...b })),
        requests: [...DEFAULT_STATE.requests],
      }

  const latencyMs = options.latencyMs ?? 0
  const silentFailureOn = options.silentFailureOn ?? new Set()
  const silentlyWrongOn = options.silentlyWrongOn ?? new Set()

  if (options.injectMidSessionBonus) {
    setTimeout(() => {
      state.balances = state.balances.map((b) =>
        b.locationId === options.injectMidSessionBonus!.locationId
          ? {
              ...b,
              availableDays:
                b.availableDays + options.injectMidSessionBonus!.bonusDays,
              version: b.version + 1,
              asOf: new Date().toISOString(),
            }
          : b,
      )
    }, options.injectMidSessionBonus.afterMs)
  }

  return [
    http.get('*/api/v1/hcm/balances', async () => {
      if (latencyMs > 0) await delay(latencyMs)
      if (silentFailureOn.has('GET_BALANCES'))
        return new HttpResponse(null, { status: 204 })
      return HttpResponse.json({
        content: state.balances,
        serverTime: new Date().toISOString(),
      })
    }),
    http.get('*/api/v1/hcm/balances/cell', async ({ request }) => {
      if (latencyMs > 0) await delay(latencyMs)
      const url = new URL(request.url)
      const found = state.balances.find(
        (b) =>
          b.employeeId === url.searchParams.get('employeeId') &&
          b.locationId === url.searchParams.get('locationId'),
      )
      if (!found) return err('NOT_FOUND', 'Not found', 404)
      return HttpResponse.json({
        balance: found,
        serverTime: new Date().toISOString(),
        silentlyWrong: false,
      })
    }),
    http.get('*/api/v1/hcm/requests', async () => {
      if (latencyMs > 0) await delay(latencyMs)
      return HttpResponse.json({
        content: state.requests,
        serverTime: new Date().toISOString(),
      })
    }),
    http.post('*/api/v1/hcm/requests', async ({ request }) => {
      if (latencyMs > 0) await delay(latencyMs)
      if (options.rejectCreateWith) {
        return err(
          options.rejectCreateWith.code,
          options.rejectCreateWith.message,
          options.rejectCreateWith.status,
        )
      }
      if (silentFailureOn.has('POST_REQUESTS'))
        return new HttpResponse(null, { status: 204 })
      const raw = (await request.json()) as CreateRequestInput
      const balance = state.balances.find(
        (b) => b.employeeId === raw.employeeId && b.locationId === raw.locationId,
      )
      if (!balance) return err('INVALID_DIMENSION', 'No row', 400)
      if (balance.version !== raw.expectedVersion) {
        return err(
          'VERSION_CONFLICT',
          `Balance changed: server v${balance.version}`,
          409,
        )
      }
      const created: TimeOffRequest = {
        id: ('req-' + Math.random().toString(36).slice(2, 8)) as RequestId,
        employeeId: raw.employeeId as EmployeeId,
        locationId: raw.locationId as LocationId,
        startDate: raw.startDate,
        endDate: raw.endDate,
        days: raw.days,
        reason: raw.reason ?? '',
        status: 'pending',
        createdAt: new Date().toISOString(),
        decidedAt: null,
        decidedBy: null,
        balanceVersionAtRequest: balance.version,
      }
      state.requests = [...state.requests, created]
      state.balances = state.balances.map((b) =>
        b === balance
          ? {
              ...b,
              pendingDays: b.pendingDays + raw.days,
              version: b.version + 1,
              asOf: new Date().toISOString(),
            }
          : b,
      )
      return HttpResponse.json(
        {
          request: created,
          silentlyWrong: silentlyWrongOn.has('POST_REQUESTS'),
        },
        { status: 201 },
      )
    }),
    http.post('*/api/v1/hcm/requests/:id/decision', async ({ request, params }) => {
      if (latencyMs > 0) await delay(latencyMs)
      if (options.rejectDecisionWith) {
        return err(
          options.rejectDecisionWith.code,
          options.rejectDecisionWith.message,
          options.rejectDecisionWith.status,
        )
      }
      if (silentFailureOn.has('POST_DECISION'))
        return new HttpResponse(null, { status: 204 })
      const id = (params as { id: string }).id as RequestId
      const raw = (await request.json()) as DecideRequestInput
      const target = state.requests.find((r) => r.id === id)
      if (!target) return err('NOT_FOUND', 'no req', 404)
      const balance = state.balances.find(
        (b) =>
          b.employeeId === target.employeeId && b.locationId === target.locationId,
      )
      if (!balance) return err('INVALID_DIMENSION', 'no bal', 400)
      if (balance.version !== raw.expectedVersion) {
        return err(
          'VERSION_CONFLICT',
          `Balance changed: server v${balance.version}`,
          409,
        )
      }
      const next: TimeOffRequest = {
        ...target,
        status: raw.decision,
        decidedAt: new Date().toISOString(),
        decidedBy: raw.managerId,
      }
      state.requests = state.requests.map((r) => (r.id === id ? next : r))
      state.balances = state.balances.map((b) =>
        b === balance
          ? raw.decision === 'approved'
            ? {
                ...b,
                availableDays: b.availableDays - target.days,
                pendingDays: Math.max(0, b.pendingDays - target.days),
                version: b.version + 1,
                asOf: new Date().toISOString(),
              }
            : {
                ...b,
                pendingDays: Math.max(0, b.pendingDays - target.days),
                version: b.version + 1,
                asOf: new Date().toISOString(),
              }
          : b,
      )
      const nextBalance = state.balances.find(
        (b) =>
          b.employeeId === target.employeeId && b.locationId === target.locationId,
      )!
      return HttpResponse.json({
        request: next,
        balance: nextBalance,
        silentlyWrong: silentlyWrongOn.has('POST_DECISION'),
      })
    }),
  ]
}
