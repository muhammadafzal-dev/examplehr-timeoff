import type { EmployeeId, LocationId } from '@/domain/types'

export const queryKeys = {
  all: ['hcm'] as const,
  balances: () => [...queryKeys.all, 'balances'] as const,
  balanceCell: (emp: EmployeeId, loc: LocationId) =>
    [...queryKeys.all, 'balances', 'cell', emp, loc] as const,
  requests: () => [...queryKeys.all, 'requests'] as const,
}
