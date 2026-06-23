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

export type MockHcmScenario = {
  balances: Balance[]
  requests: TimeOffRequest[]
  behavior: {
    silentFailureRate: number
    conflictRate: number
    latencyMs: number
    silentlyWrongRate: number
  }
}

const DEFAULT_SCENARIO: MockHcmScenario = {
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
  behavior: {
    silentFailureRate: 0,
    conflictRate: 0,
    latencyMs: 0,
    silentlyWrongRate: 0,
  },
}

export function cloneScenario(
  patch: Partial<MockHcmScenario> = {},
): MockHcmScenario {
  return {
    balances: patch.balances
      ? patch.balances.map((b) => ({ ...b }))
      : DEFAULT_SCENARIO.balances.map((b) => ({ ...b })),
    requests: patch.requests
      ? patch.requests.map((r) => ({ ...r }))
      : [...DEFAULT_SCENARIO.requests],
    behavior: { ...DEFAULT_SCENARIO.behavior, ...(patch.behavior ?? {}) },
  }
}

type StateBag = {
  scenario: MockHcmScenario
}

function newError(code: string, message: string, status: number) {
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

export function createMockHcmHandlers(initial?: Partial<MockHcmScenario>) {
  const bag: StateBag = { scenario: cloneScenario(initial) }

  const apply = async <T>(fn: () => T): Promise<{ value: T } | { silentFailure: true }> => {
    const { behavior } = bag.scenario
    if (behavior.latencyMs > 0) {
      await delay(behavior.latencyMs)
    }
    if (
      behavior.silentFailureRate > 0 &&
      Math.random() < behavior.silentFailureRate
    ) {
      return { silentFailure: true }
    }
    return { value: fn() }
  }

  const handlers = [
    http.get('*/api/v1/hcm/balances', async () => {
      const outcome = await apply(() => bag.scenario.balances)
      if ('silentFailure' in outcome) return new HttpResponse(null, { status: 204 })
      return HttpResponse.json({
        content: outcome.value,
        serverTime: new Date().toISOString(),
      })
    }),

    http.get('*/api/v1/hcm/balances/cell', async ({ request }) => {
      const url = new URL(request.url)
      const employeeId = url.searchParams.get('employeeId') ?? ''
      const locationId = url.searchParams.get('locationId') ?? ''
      const found = bag.scenario.balances.find(
        (b) => b.employeeId === employeeId && b.locationId === locationId,
      )
      if (!found) {
        return newError('NOT_FOUND', 'Balance not found', 404)
      }
      const outcome = await apply(() => found)
      if ('silentFailure' in outcome) return new HttpResponse(null, { status: 204 })
      return HttpResponse.json({
        balance: outcome.value,
        serverTime: new Date().toISOString(),
        silentlyWrong: Math.random() < bag.scenario.behavior.silentlyWrongRate,
      })
    }),

    http.get('*/api/v1/hcm/requests', async () => {
      const outcome = await apply(() => bag.scenario.requests)
      if ('silentFailure' in outcome) return new HttpResponse(null, { status: 204 })
      return HttpResponse.json({
        content: outcome.value,
        serverTime: new Date().toISOString(),
      })
    }),

    http.post('*/api/v1/hcm/requests', async ({ request }) => {
      const raw = (await request.json()) as CreateRequestInput
      const balance = bag.scenario.balances.find(
        (b) =>
          b.employeeId === raw.employeeId && b.locationId === raw.locationId,
      )
      if (!balance) {
        return newError(
          'INVALID_DIMENSION',
          'No balance row for this employee/location',
          400,
        )
      }
      if (balance.version !== raw.expectedVersion) {
        return newError(
          'VERSION_CONFLICT',
          `Balance changed: server v${balance.version}, client v${raw.expectedVersion}`,
          409,
        )
      }
      const available = balance.availableDays - balance.pendingDays
      if (raw.days > available) {
        return newError(
          'INSUFFICIENT_BALANCE',
          `Requested ${raw.days} but ${available} available`,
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
      bag.scenario.requests = [...bag.scenario.requests, created]
      bag.scenario.balances = bag.scenario.balances.map((b) =>
        b.employeeId === balance.employeeId && b.locationId === balance.locationId
          ? {
              ...b,
              pendingDays: b.pendingDays + raw.days,
              version: b.version + 1,
              asOf: new Date().toISOString(),
            }
          : b,
      )
      const outcome = await apply(() => created)
      if ('silentFailure' in outcome) return new HttpResponse(null, { status: 204 })
      return HttpResponse.json(
        {
          request: outcome.value,
          silentlyWrong: Math.random() < bag.scenario.behavior.silentlyWrongRate,
        },
        { status: 201 },
      )
    }),

    http.post('*/api/v1/hcm/requests/:id/decision', async ({ request, params }) => {
      const id = (params as { id: string }).id as RequestId
      const raw = (await request.json()) as DecideRequestInput
      const target = bag.scenario.requests.find((r) => r.id === id)
      if (!target) return newError('NOT_FOUND', 'Request not found', 404)
      if (target.status !== 'pending') {
        return newError('VERSION_CONFLICT', `Already ${target.status}`, 409)
      }
      const balance = bag.scenario.balances.find(
        (b) =>
          b.employeeId === target.employeeId && b.locationId === target.locationId,
      )
      if (!balance) return newError('INVALID_DIMENSION', 'Balance missing', 400)
      if (balance.version !== raw.expectedVersion) {
        return newError(
          'VERSION_CONFLICT',
          `Balance changed: server v${balance.version}, client v${raw.expectedVersion}`,
          409,
        )
      }
      const next: TimeOffRequest = {
        ...target,
        status: raw.decision,
        decidedAt: new Date().toISOString(),
        decidedBy: raw.managerId,
      }
      bag.scenario.requests = bag.scenario.requests.map((r) =>
        r.id === id ? next : r,
      )
      bag.scenario.balances = bag.scenario.balances.map((b) =>
        b.employeeId === target.employeeId && b.locationId === target.locationId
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
      const nextBalance = bag.scenario.balances.find(
        (b) =>
          b.employeeId === target.employeeId && b.locationId === target.locationId,
      )!
      const outcome = await apply(() => ({ request: next, balance: nextBalance }))
      if ('silentFailure' in outcome) return new HttpResponse(null, { status: 204 })
      return HttpResponse.json({
        request: outcome.value.request,
        balance: outcome.value.balance,
        silentlyWrong: Math.random() < bag.scenario.behavior.silentlyWrongRate,
      })
    }),

    http.post('*/api/v1/hcm/anniversary-bonus', async ({ request }) => {
      const body = (await request.json()) as {
        employeeId: string
        locationId: string
        bonusDays: number
      }
      bag.scenario.balances = bag.scenario.balances.map((b) =>
        b.employeeId === body.employeeId && b.locationId === body.locationId
          ? {
              ...b,
              availableDays: b.availableDays + body.bonusDays,
              version: b.version + 1,
              asOf: new Date().toISOString(),
            }
          : b,
      )
      const updated = bag.scenario.balances.find(
        (b) => b.employeeId === body.employeeId && b.locationId === body.locationId,
      )
      if (!updated) return newError('INVALID_DIMENSION', 'No such row', 400)
      return HttpResponse.json({ balance: updated })
    }),
  ]

  return { handlers, bag }
}

export function defaultHandlers() {
  return createMockHcmHandlers().handlers
}
