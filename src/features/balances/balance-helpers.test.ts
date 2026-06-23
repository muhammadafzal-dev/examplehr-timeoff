import { describe, it, expect } from 'vitest'
import {
  balanceFreshness,
  reconcileOptimistic,
  BALANCE_STALE_AFTER_MS,
} from './balance-helpers'
import type { Balance, EmployeeId, LocationId } from '@/domain/types'

const baseBalance: Balance = {
  employeeId: 'emp-001' as EmployeeId,
  locationId: 'loc-sf' as LocationId,
  locationName: 'San Francisco',
  policyName: 'Standard PTO',
  availableDays: 14,
  pendingDays: 0,
  asOf: new Date('2026-06-23T12:00:00Z').toISOString(),
  version: 1,
}

describe('balanceFreshness', () => {
  it('should be fresh when asOf is now', () => {
    const now = new Date('2026-06-23T12:00:00Z')
    const result = balanceFreshness(baseBalance, now)
    expect(result.isStale).toBe(false)
    expect(result.ageMs).toBe(0)
  })

  it('should be stale when older than threshold', () => {
    const now = new Date(
      new Date(baseBalance.asOf).getTime() + BALANCE_STALE_AFTER_MS + 1,
    )
    const result = balanceFreshness(baseBalance, now)
    expect(result.isStale).toBe(true)
  })

  it('should treat invalid asOf as zero-age', () => {
    const bad: Balance = { ...baseBalance, asOf: 'not-a-date' }
    const now = new Date('2026-06-23T12:00:00Z')
    const result = balanceFreshness(bad, now)
    expect(typeof result.ageMs).toBe('number')
  })
})

describe('reconcileOptimistic', () => {
  it('should take the larger pending value', () => {
    const server: Balance = { ...baseBalance, pendingDays: 2 }
    const reconciled = reconcileOptimistic(server, 5)
    expect(reconciled.pendingDays).toBe(5)
  })

  it('should not overwrite when server has more', () => {
    const server: Balance = { ...baseBalance, pendingDays: 7 }
    const reconciled = reconcileOptimistic(server, 3)
    expect(reconciled.pendingDays).toBe(7)
  })
})
