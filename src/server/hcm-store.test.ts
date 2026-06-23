import { beforeEach, describe, it, expect } from 'vitest'
import {
  applyAnniversaryBonus,
  createRequest,
  decideRequest,
  HcmStoreError,
  listBalances,
  readBalance,
  resetStore,
} from './hcm-store'
import type { EmployeeId, LocationId } from '@/domain/types'

const emp = 'emp-001' as EmployeeId
const loc = 'loc-sf' as LocationId

beforeEach(() => {
  resetStore()
})

describe('hcm-store seed', () => {
  it('should expose seeded balances at version 1', () => {
    const balances = listBalances()
    const sf = balances.find((b) => b.employeeId === emp && b.locationId === loc)
    expect(sf?.availableDays).toBe(14)
    expect(sf?.version).toBe(1)
  })
})

describe('createRequest', () => {
  it('should bump pending and version on success', () => {
    const before = readBalance(emp, loc)!
    const created = createRequest({
      employeeId: emp,
      locationId: loc,
      startDate: '2026-07-01',
      endDate: '2026-07-02',
      days: 2,
      reason: 'test',
      expectedVersion: before.version,
    })
    const after = readBalance(emp, loc)!
    expect(created.status).toBe('pending')
    expect(after.pendingDays).toBe(2)
    expect(after.version).toBe(before.version + 1)
  })

  it('should reject when version is stale', () => {
    expect(() =>
      createRequest({
        employeeId: emp,
        locationId: loc,
        startDate: '2026-07-01',
        endDate: '2026-07-02',
        days: 2,
        reason: '',
        expectedVersion: 99,
      }),
    ).toThrow(HcmStoreError)
  })

  it('should reject when requesting more than available', () => {
    const before = readBalance(emp, loc)!
    try {
      createRequest({
        employeeId: emp,
        locationId: loc,
        startDate: '2026-07-01',
        endDate: '2026-09-01',
        days: 100,
        reason: '',
        expectedVersion: before.version,
      })
      throw new Error('expected throw')
    } catch (err) {
      expect(err).toBeInstanceOf(HcmStoreError)
      expect((err as HcmStoreError).code).toBe('INSUFFICIENT_BALANCE')
    }
  })

  it('should reject invalid dimension combo', () => {
    try {
      createRequest({
        employeeId: 'no-such' as EmployeeId,
        locationId: loc,
        startDate: '2026-07-01',
        endDate: '2026-07-02',
        days: 1,
        reason: '',
        expectedVersion: 1,
      })
      throw new Error('expected throw')
    } catch (err) {
      expect(err).toBeInstanceOf(HcmStoreError)
      expect((err as HcmStoreError).code).toBe('INVALID_DIMENSION')
    }
  })
})

describe('decideRequest', () => {
  it('should approve and debit available', () => {
    const before = readBalance(emp, loc)!
    const created = createRequest({
      employeeId: emp,
      locationId: loc,
      startDate: '2026-07-01',
      endDate: '2026-07-02',
      days: 2,
      reason: '',
      expectedVersion: before.version,
    })
    const afterCreate = readBalance(emp, loc)!
    const decision = decideRequest({
      requestId: created.id,
      managerId: 'mgr-001',
      decision: 'approved',
      expectedVersion: afterCreate.version,
    })
    expect(decision.balance.availableDays).toBe(before.availableDays - 2)
    expect(decision.balance.pendingDays).toBe(0)
    expect(decision.request.status).toBe('approved')
  })

  it('should reject second decision (already decided)', () => {
    const before = readBalance(emp, loc)!
    const created = createRequest({
      employeeId: emp,
      locationId: loc,
      startDate: '2026-07-01',
      endDate: '2026-07-02',
      days: 1,
      reason: '',
      expectedVersion: before.version,
    })
    const afterCreate = readBalance(emp, loc)!
    decideRequest({
      requestId: created.id,
      managerId: 'mgr-001',
      decision: 'approved',
      expectedVersion: afterCreate.version,
    })
    expect(() =>
      decideRequest({
        requestId: created.id,
        managerId: 'mgr-001',
        decision: 'denied',
        expectedVersion: afterCreate.version + 1,
      }),
    ).toThrow(/already approved/i)
  })

  it('should reject when balance version moved', () => {
    const before = readBalance(emp, loc)!
    const created = createRequest({
      employeeId: emp,
      locationId: loc,
      startDate: '2026-07-01',
      endDate: '2026-07-02',
      days: 1,
      reason: '',
      expectedVersion: before.version,
    })
    try {
      decideRequest({
        requestId: created.id,
        managerId: 'mgr-001',
        decision: 'approved',
        expectedVersion: 99,
      })
      throw new Error('expected throw')
    } catch (err) {
      expect(err).toBeInstanceOf(HcmStoreError)
      expect((err as HcmStoreError).code).toBe('VERSION_CONFLICT')
    }
  })
})

describe('applyAnniversaryBonus', () => {
  it('should add bonus days and bump version', () => {
    const before = readBalance(emp, loc)!
    const updated = applyAnniversaryBonus({
      employeeId: emp,
      locationId: loc,
      bonusDays: 5,
    })
    expect(updated.availableDays).toBe(before.availableDays + 5)
    expect(updated.version).toBe(before.version + 1)
  })
})
