import { randomUUID } from 'node:crypto'
import type {
  Balance,
  EmployeeId,
  LocationId,
  RequestId,
  TimeOffRequest,
} from '@/domain/types'

type BalanceKey = `${EmployeeId}::${LocationId}`

export type BehaviorMode = {
  silentFailureRate: number
  conflictRate: number
  latencyMs: number
  silentlyWrongRate: number
  rejectOnApproveRate: number
}

const DEFAULT_BEHAVIOR: BehaviorMode = {
  silentFailureRate: 0,
  conflictRate: 0,
  latencyMs: 0,
  silentlyWrongRate: 0,
  rejectOnApproveRate: 0,
}

export type SeedDescriptor = {
  employees: Array<{
    employeeId: string
    locations: Array<{
      locationId: string
      locationName: string
      policyName: string
      availableDays: number
    }>
  }>
}

const DEFAULT_SEED: SeedDescriptor = {
  employees: [
    {
      employeeId: 'emp-001',
      locations: [
        {
          locationId: 'loc-sf',
          locationName: 'San Francisco',
          policyName: 'Standard PTO',
          availableDays: 14,
        },
        {
          locationId: 'loc-ny',
          locationName: 'New York',
          policyName: 'Standard PTO',
          availableDays: 6,
        },
      ],
    },
    {
      employeeId: 'emp-002',
      locations: [
        {
          locationId: 'loc-sf',
          locationName: 'San Francisco',
          policyName: 'Standard PTO',
          availableDays: 10,
        },
      ],
    },
  ],
}

type Store = {
  balances: Map<BalanceKey, Balance>
  requests: Map<RequestId, TimeOffRequest>
  behavior: BehaviorMode
  rng: () => number
}

function makeKey(emp: EmployeeId, loc: LocationId): BalanceKey {
  return `${emp}::${loc}` as BalanceKey
}

function buildStore(
  seed: SeedDescriptor,
  behavior: BehaviorMode,
  rng: () => number,
): Store {
  const balances = new Map<BalanceKey, Balance>()
  const now = new Date().toISOString()
  for (const e of seed.employees) {
    for (const l of e.locations) {
      const emp = e.employeeId as EmployeeId
      const loc = l.locationId as LocationId
      balances.set(makeKey(emp, loc), {
        employeeId: emp,
        locationId: loc,
        locationName: l.locationName,
        policyName: l.policyName,
        availableDays: l.availableDays,
        pendingDays: 0,
        asOf: now,
        version: 1,
      })
    }
  }
  return {
    balances,
    requests: new Map<RequestId, TimeOffRequest>(),
    behavior,
    rng,
  }
}

const globalKey = Symbol.for('examplehr.hcm.store')
type GlobalWithStore = typeof globalThis & {
  [globalKey]?: Store
}

function getGlobalStore(): Store {
  const g = globalThis as GlobalWithStore
  if (!g[globalKey]) {
    g[globalKey] = buildStore(DEFAULT_SEED, { ...DEFAULT_BEHAVIOR }, Math.random)
  }
  return g[globalKey]
}

export function resetStore(options?: {
  seed?: SeedDescriptor
  behavior?: Partial<BehaviorMode>
  rng?: () => number
}): void {
  const g = globalThis as GlobalWithStore
  g[globalKey] = buildStore(
    options?.seed ?? DEFAULT_SEED,
    { ...DEFAULT_BEHAVIOR, ...(options?.behavior ?? {}) },
    options?.rng ?? Math.random,
  )
}

export function getBehavior(): BehaviorMode {
  return { ...getGlobalStore().behavior }
}

export function setBehavior(patch: Partial<BehaviorMode>): void {
  const store = getGlobalStore()
  store.behavior = { ...store.behavior, ...patch }
}

export function listBalances(): readonly Balance[] {
  return [...getGlobalStore().balances.values()]
}

export function readBalance(
  emp: EmployeeId,
  loc: LocationId,
): Balance | undefined {
  return getGlobalStore().balances.get(makeKey(emp, loc))
}

export function listRequests(): readonly TimeOffRequest[] {
  return [...getGlobalStore().requests.values()]
}

export function readRequest(id: RequestId): TimeOffRequest | undefined {
  return getGlobalStore().requests.get(id)
}

export class HcmStoreError extends Error {
  readonly code: string
  readonly statusCode: number
  constructor(code: string, message: string, statusCode: number) {
    super(message)
    this.name = 'HcmStoreError'
    this.code = code
    this.statusCode = statusCode
  }
}

export function createRequest(input: {
  employeeId: EmployeeId
  locationId: LocationId
  startDate: string
  endDate: string
  days: number
  reason: string
  expectedVersion: number
}): TimeOffRequest {
  const store = getGlobalStore()
  const key = makeKey(input.employeeId, input.locationId)
  const balance = store.balances.get(key)
  if (!balance) {
    throw new HcmStoreError(
      'INVALID_DIMENSION',
      'No balance row exists for this employee/location combination',
      400,
    )
  }
  if (balance.version !== input.expectedVersion) {
    throw new HcmStoreError(
      'VERSION_CONFLICT',
      `Balance has changed (server v${balance.version}, client v${input.expectedVersion})`,
      409,
    )
  }
  if (input.days <= 0) {
    throw new HcmStoreError(
      'VALIDATION_ERROR',
      'Request must have positive days',
      400,
    )
  }
  const availableMinusPending = balance.availableDays - balance.pendingDays
  if (input.days > availableMinusPending) {
    throw new HcmStoreError(
      'INSUFFICIENT_BALANCE',
      `Requested ${input.days} days but only ${availableMinusPending} are available after pending requests`,
      409,
    )
  }
  const id = randomUUID() as RequestId
  const now = new Date().toISOString()
  const request: TimeOffRequest = {
    id,
    employeeId: input.employeeId,
    locationId: input.locationId,
    startDate: input.startDate,
    endDate: input.endDate,
    days: input.days,
    reason: input.reason,
    status: 'pending',
    createdAt: now,
    decidedAt: null,
    decidedBy: null,
    balanceVersionAtRequest: balance.version,
  }
  const updatedBalance: Balance = {
    ...balance,
    pendingDays: balance.pendingDays + input.days,
    asOf: now,
    version: balance.version + 1,
  }
  store.balances.set(key, updatedBalance)
  store.requests.set(id, request)
  return request
}

export function decideRequest(input: {
  requestId: RequestId
  managerId: string
  decision: 'approved' | 'denied'
  expectedVersion: number
}): { request: TimeOffRequest; balance: Balance } {
  const store = getGlobalStore()
  const request = store.requests.get(input.requestId)
  if (!request) {
    throw new HcmStoreError('NOT_FOUND', 'Request not found', 404)
  }
  if (request.status !== 'pending') {
    throw new HcmStoreError(
      'VERSION_CONFLICT',
      `Request already ${request.status}`,
      409,
    )
  }
  const key = makeKey(request.employeeId, request.locationId)
  const balance = store.balances.get(key)
  if (!balance) {
    throw new HcmStoreError(
      'INVALID_DIMENSION',
      'Balance row vanished mid-flight',
      400,
    )
  }
  if (balance.version !== input.expectedVersion) {
    throw new HcmStoreError(
      'VERSION_CONFLICT',
      `Balance has changed since you opened this approval (server v${balance.version}, you saw v${input.expectedVersion})`,
      409,
    )
  }
  const now = new Date().toISOString()
  let updatedBalance: Balance
  if (input.decision === 'approved') {
    if (request.days > balance.availableDays) {
      throw new HcmStoreError(
        'INSUFFICIENT_BALANCE',
        `Cannot approve: requested ${request.days} but only ${balance.availableDays} available`,
        409,
      )
    }
    updatedBalance = {
      ...balance,
      availableDays: balance.availableDays - request.days,
      pendingDays: Math.max(0, balance.pendingDays - request.days),
      asOf: now,
      version: balance.version + 1,
    }
  } else {
    updatedBalance = {
      ...balance,
      pendingDays: Math.max(0, balance.pendingDays - request.days),
      asOf: now,
      version: balance.version + 1,
    }
  }
  const updatedRequest: TimeOffRequest = {
    ...request,
    status: input.decision,
    decidedAt: now,
    decidedBy: input.managerId,
  }
  store.balances.set(key, updatedBalance)
  store.requests.set(input.requestId, updatedRequest)
  return { request: updatedRequest, balance: updatedBalance }
}

export function applyAnniversaryBonus(input: {
  employeeId: EmployeeId
  locationId: LocationId
  bonusDays: number
}): Balance {
  const store = getGlobalStore()
  const key = makeKey(input.employeeId, input.locationId)
  const balance = store.balances.get(key)
  if (!balance) {
    throw new HcmStoreError('INVALID_DIMENSION', 'No such balance row', 400)
  }
  const now = new Date().toISOString()
  const updated: Balance = {
    ...balance,
    availableDays: balance.availableDays + input.bonusDays,
    asOf: now,
    version: balance.version + 1,
  }
  store.balances.set(key, updated)
  return updated
}

export function rngRoll(): number {
  return getGlobalStore().rng()
}
