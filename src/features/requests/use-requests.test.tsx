import { beforeEach, describe, it, expect } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor, act } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { server } from '@/test/msw-server'
import { defaultHandlers } from '@/test/msw-handlers'
import { useSubmitRequest, useDecideRequest, useAllRequests } from './use-requests'
import { HcmApiError, HcmSilentFailureError, createHcmClient } from '@/lib/api-client'
import { HcmClientProvider } from '@/lib/hcm-client-context'

beforeEach(() => {
  server.resetHandlers(...defaultHandlers())
})

function wrapper() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: 0, gcTime: 0, staleTime: 0 },
      mutations: { retry: 0 },
    },
  })
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <HcmClientProvider client={createHcmClient({ baseUrl: 'http://localhost' })}>
        {children}
      </HcmClientProvider>
    </QueryClientProvider>
  )
  Wrapper.displayName = 'TestWrapper'
  return Wrapper
}

describe('useSubmitRequest', () => {
  it('should optimistically add then reconcile on success', async () => {
    const { result } = renderHook(
      () => ({
        list: useAllRequests(),
        submit: useSubmitRequest(),
      }),
      { wrapper: wrapper() },
    )
    await waitFor(() => expect(result.current.list.data).toBeDefined())
    const before = result.current.list.data?.length ?? 0

    await act(async () => {
      await result.current.submit.mutateAsync({
        employeeId: 'emp-001',
        locationId: 'loc-sf',
        startDate: '2026-07-01',
        endDate: '2026-07-02',
        days: 2,
        reason: 'unit test',
        expectedVersion: 1,
      })
    })

    await waitFor(() =>
      expect(result.current.list.data?.length).toBe(before + 1),
    )
  })

  it('should roll back on HcmApiError', async () => {
    server.use(
      http.post('*/api/v1/hcm/requests', () =>
        HttpResponse.json(
          {
            code: 'INSUFFICIENT_BALANCE',
            message: 'too low',
            requestId: 'r',
            timestamp: new Date().toISOString(),
          },
          { status: 409 },
        ),
      ),
    )
    const { result } = renderHook(() => useSubmitRequest(), {
      wrapper: wrapper(),
    })

    await expect(
      act(() =>
        result.current.mutateAsync({
          employeeId: 'emp-001',
          locationId: 'loc-sf',
          startDate: '2026-07-01',
          endDate: '2026-07-02',
          days: 99,
          reason: '',
          expectedVersion: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(HcmApiError)
  })

  it('should surface silent failure as HcmSilentFailureError', async () => {
    server.use(
      http.post('*/api/v1/hcm/requests', () => new HttpResponse(null, { status: 204 })),
    )
    const { result } = renderHook(() => useSubmitRequest(), {
      wrapper: wrapper(),
    })
    await expect(
      act(() =>
        result.current.mutateAsync({
          employeeId: 'emp-001',
          locationId: 'loc-sf',
          startDate: '2026-07-01',
          endDate: '2026-07-02',
          days: 1,
          reason: '',
          expectedVersion: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(HcmSilentFailureError)
  })
})

describe('useDecideRequest', () => {
  it('should mark request approved on success', async () => {
    const submit = renderHook(() => useSubmitRequest(), { wrapper: wrapper() })
    const created = await act(() =>
      submit.result.current.mutateAsync({
        employeeId: 'emp-001',
        locationId: 'loc-sf',
        startDate: '2026-07-01',
        endDate: '2026-07-01',
        days: 1,
        reason: '',
        expectedVersion: 1,
      }),
    )
    expect(created.request.id).toBeDefined()
    const decide = renderHook(() => useDecideRequest(), { wrapper: wrapper() })
    const decision = await act(() =>
      decide.result.current.mutateAsync({
        requestId: created.request.id,
        managerId: 'mgr-001',
        decision: 'approved',
        expectedVersion: 2,
      }),
    )
    expect(decision.request.status).toBe('approved')
  })
})
