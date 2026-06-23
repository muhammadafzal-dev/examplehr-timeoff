'use client'

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { useHcmClient } from '@/lib/hcm-client-context'
import { HcmApiError, HcmSilentFailureError } from '@/lib/api-client'
import { queryKeys } from '@/lib/query-keys'
import type {
  Balance,
  CreateRequestInput,
  DecideRequestInput,
  EmployeeId,
  LocationId,
  RequestId,
  TimeOffRequest,
} from '@/domain/types'

const BACKGROUND_REFRESH_MS = 60_000

export function useAllRequests(): UseQueryResult<TimeOffRequest[]> {
  const client = useHcmClient()
  return useQuery({
    queryKey: queryKeys.requests(),
    queryFn: async () => {
      const env = await client.fetchAllRequests()
      return env.content
    },
    staleTime: 15_000,
    refetchInterval: BACKGROUND_REFRESH_MS,
  })
}

export function usePendingRequests(): UseQueryResult<TimeOffRequest[]> {
  const client = useHcmClient()
  return useQuery({
    queryKey: [...queryKeys.requests(), 'pending'],
    queryFn: async () => {
      const env = await client.fetchAllRequests()
      return env.content.filter((r) => r.status === 'pending')
    },
    staleTime: 5_000,
    refetchInterval: BACKGROUND_REFRESH_MS,
    refetchOnWindowFocus: true,
  })
}

export type SubmitRequestVariables = CreateRequestInput

export type SubmitRequestContext = {
  previousBalances: Balance[] | undefined
  previousRequests: TimeOffRequest[] | undefined
  optimisticRequestId: RequestId
}

function makeOptimisticRequest(
  input: CreateRequestInput,
  optimisticId: RequestId,
): TimeOffRequest {
  return {
    id: optimisticId,
    employeeId: input.employeeId as EmployeeId,
    locationId: input.locationId as LocationId,
    startDate: input.startDate,
    endDate: input.endDate,
    days: input.days,
    reason: input.reason ?? '',
    status: 'pending',
    createdAt: new Date().toISOString(),
    decidedAt: null,
    decidedBy: null,
    balanceVersionAtRequest: input.expectedVersion,
  }
}

export function useSubmitRequest(): UseMutationResult<
  { request: TimeOffRequest; silentlyWrong: boolean },
  Error,
  SubmitRequestVariables,
  SubmitRequestContext
> {
  const client = useHcmClient()
  const qc = useQueryClient()

  return useMutation<
    { request: TimeOffRequest; silentlyWrong: boolean },
    Error,
    SubmitRequestVariables,
    SubmitRequestContext
  >({
    mutationFn: (input) => client.submitRequest(input),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: queryKeys.balances() })
      await qc.cancelQueries({ queryKey: queryKeys.requests() })
      const previousBalances = qc.getQueryData<Balance[]>(queryKeys.balances())
      const previousRequests = qc.getQueryData<TimeOffRequest[]>(
        queryKeys.requests(),
      )
      const optimisticRequestId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` as RequestId
      if (previousBalances) {
        qc.setQueryData<Balance[]>(
          queryKeys.balances(),
          previousBalances.map((b) =>
            b.employeeId === input.employeeId && b.locationId === input.locationId
              ? { ...b, pendingDays: b.pendingDays + input.days }
              : b,
          ),
        )
      }
      if (previousRequests) {
        qc.setQueryData<TimeOffRequest[]>(
          queryKeys.requests(),
          [...previousRequests, makeOptimisticRequest(input, optimisticRequestId)],
        )
      }
      return { previousBalances, previousRequests, optimisticRequestId }
    },
    onError: (_err, _input, ctx) => {
      if (!ctx) return
      if (ctx.previousBalances) {
        qc.setQueryData(queryKeys.balances(), ctx.previousBalances)
      }
      if (ctx.previousRequests) {
        qc.setQueryData(queryKeys.requests(), ctx.previousRequests)
      }
    },
    onSuccess: ({ request, silentlyWrong }, _vars, ctx) => {
      if (ctx?.previousRequests) {
        qc.setQueryData<TimeOffRequest[]>(queryKeys.requests(), (curr) => {
          const base = curr ?? ctx.previousRequests ?? []
          const withoutOptimistic = base.filter(
            (r) => r.id !== ctx.optimisticRequestId,
          )
          return [...withoutOptimistic, request]
        })
      }
      if (silentlyWrong) {
        void qc.invalidateQueries({ queryKey: queryKeys.balances() })
        void qc.invalidateQueries({ queryKey: queryKeys.requests() })
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.balances() })
      void qc.invalidateQueries({ queryKey: queryKeys.requests() })
    },
  })
}

export type DecideVariables = DecideRequestInput & { requestId: RequestId }

export type DecideContext = {
  previousRequests: TimeOffRequest[] | undefined
  previousBalances: Balance[] | undefined
}

export function useDecideRequest(): UseMutationResult<
  { request: TimeOffRequest; balance: Balance; silentlyWrong: boolean },
  Error,
  DecideVariables,
  DecideContext
> {
  const client = useHcmClient()
  const qc = useQueryClient()

  return useMutation<
    { request: TimeOffRequest; balance: Balance; silentlyWrong: boolean },
    Error,
    DecideVariables,
    DecideContext
  >({
    mutationFn: ({ requestId, ...rest }) => client.decideRequest(requestId, rest),
    onMutate: async (variables) => {
      await qc.cancelQueries({ queryKey: queryKeys.requests() })
      await qc.cancelQueries({ queryKey: queryKeys.balances() })
      const previousRequests = qc.getQueryData<TimeOffRequest[]>(
        queryKeys.requests(),
      )
      const previousBalances = qc.getQueryData<Balance[]>(queryKeys.balances())
      if (previousRequests) {
        qc.setQueryData<TimeOffRequest[]>(
          queryKeys.requests(),
          previousRequests.map((r) =>
            r.id === variables.requestId
              ? {
                  ...r,
                  status: variables.decision,
                  decidedBy: variables.managerId,
                  decidedAt: new Date().toISOString(),
                }
              : r,
          ),
        )
      }
      return { previousRequests, previousBalances }
    },
    onError: (err, _vars, ctx) => {
      if (!ctx) return
      if (ctx.previousRequests) {
        qc.setQueryData(queryKeys.requests(), ctx.previousRequests)
      }
      if (ctx.previousBalances) {
        qc.setQueryData(queryKeys.balances(), ctx.previousBalances)
      }
      if (err instanceof HcmApiError && err.code === 'VERSION_CONFLICT') {
        void qc.invalidateQueries({ queryKey: queryKeys.balances() })
        void qc.invalidateQueries({ queryKey: queryKeys.requests() })
      }
      if (err instanceof HcmSilentFailureError) {
        void qc.invalidateQueries({ queryKey: queryKeys.balances() })
        void qc.invalidateQueries({ queryKey: queryKeys.requests() })
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.balances() })
      void qc.invalidateQueries({ queryKey: queryKeys.requests() })
    },
  })
}
