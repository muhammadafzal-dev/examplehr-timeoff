'use client'

import type { EmployeeId } from '@/domain/types'
import { RequestList } from '@/components/RequestList'
import { useAllRequests } from '@/features/requests/use-requests'

export function EmployeeRequestsPanel({
  employeeId,
}: {
  employeeId: EmployeeId
}) {
  const all = useAllRequests()
  const mine = all.data?.filter((r) => r.employeeId === employeeId) ?? []
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold text-slate-900">Your requests</h2>
      {all.isLoading ? (
        <p className="text-sm text-slate-500" data-testid="requests-loading">
          Loading requests…
        </p>
      ) : all.isError ? (
        <p
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          data-testid="requests-error"
        >
          Could not load requests.
        </p>
      ) : (
        <RequestList requests={mine} />
      )}
    </section>
  )
}
