import type { Balance } from '@/domain/types'

export const BALANCE_STALE_AFTER_MS = 45_000

export type BalanceFreshness = {
  isStale: boolean
  ageMs: number
}

export function balanceFreshness(
  balance: Balance,
  now: Date = new Date(),
): BalanceFreshness {
  const asOf = (() => {
    try {
      return new Date(balance.asOf).getTime()
    } catch {
      return now.getTime()
    }
  })()
  const ageMs = Math.max(0, now.getTime() - asOf)
  return { ageMs, isStale: ageMs > BALANCE_STALE_AFTER_MS }
}

export function reconcileOptimistic(
  serverBalance: Balance,
  optimisticPendingDays: number,
): Balance {
  return {
    ...serverBalance,
    pendingDays: Math.max(serverBalance.pendingDays, optimisticPendingDays),
  }
}
