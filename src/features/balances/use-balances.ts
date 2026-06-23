'use client'

import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useHcmClient } from '@/lib/hcm-client-context'
import { queryKeys } from '@/lib/query-keys'
import type {
  Balance,
  EmployeeId,
  LocationId,
} from '@/domain/types'

const STALE_WHILE_REVALIDATE_MS = 30_000
const BACKGROUND_REFRESH_MS = 60_000

export function useAllBalances(): UseQueryResult<Balance[]> {
  const client = useHcmClient()
  return useQuery({
    queryKey: queryKeys.balances(),
    queryFn: async () => {
      const envelope = await client.fetchAllBalances()
      return envelope.content
    },
    staleTime: STALE_WHILE_REVALIDATE_MS,
    refetchInterval: BACKGROUND_REFRESH_MS,
    refetchOnWindowFocus: true,
  })
}

export function useEmployeeBalances(
  employeeId: EmployeeId,
): UseQueryResult<Balance[]> {
  const client = useHcmClient()
  return useQuery({
    queryKey: [...queryKeys.balances(), 'employee', employeeId],
    queryFn: async () => {
      const envelope = await client.fetchAllBalances()
      return envelope.content.filter((b) => b.employeeId === employeeId)
    },
    staleTime: STALE_WHILE_REVALIDATE_MS,
    refetchInterval: BACKGROUND_REFRESH_MS,
    refetchOnWindowFocus: true,
  })
}

export function useBalanceCell(
  employeeId: EmployeeId | null,
  locationId: LocationId | null,
): UseQueryResult<Balance> {
  const client = useHcmClient()
  const enabled = employeeId !== null && locationId !== null
  return useQuery({
    queryKey:
      enabled && employeeId && locationId
        ? queryKeys.balanceCell(employeeId, locationId)
        : ['hcm', 'balances', 'cell', 'disabled'],
    queryFn: async () => {
      if (!employeeId || !locationId) {
        throw new Error('employeeId and locationId required')
      }
      const { balance } = await client.fetchBalanceCell(employeeId, locationId)
      return balance
    },
    enabled,
    staleTime: 5_000,
    refetchOnMount: 'always',
  })
}
