'use client'

import { useMemo, useState } from 'react'
import { useAllBalances } from '@/features/balances/use-balances'
import { usePendingRequests, useDecideRequest } from '@/features/requests/use-requests'
import { ApprovalCard } from './ApprovalCard'
import { HcmStatusBanner } from '@/components/HcmStatusBanner'
import { HcmApiError, HcmSilentFailureError } from '@/lib/api-client'
import type { Balance, RequestId, TimeOffRequest } from '@/domain/types'

export type ManagerQueueProps = {
  managerId: string
}

function joinByCell(balances: readonly Balance[]) {
  const map = new Map<string, Balance>()
  for (const b of balances) {
    map.set(`${b.employeeId}::${b.locationId}`, b)
  }
  return map
}

export function ManagerQueue({ managerId }: ManagerQueueProps) {
  const balances = useAllBalances()
  const pending = usePendingRequests()
  const decide = useDecideRequest()
  const [reconcileNotices, setReconcileNotices] = useState<
    Record<string, string>
  >({})
  const [globalNotice, setGlobalNotice] = useState<string | null>(null)

  const cellMap = useMemo(
    () => joinByCell(balances.data ?? []),
    [balances.data],
  )

  const handleDecision = (
    request: TimeOffRequest,
    decision: 'approved' | 'denied',
    expectedVersion: number,
  ) => {
    setGlobalNotice(null)
    setReconcileNotices((s) => {
      const next = { ...s }
      delete next[request.id]
      return next
    })
    decide.mutate(
      {
        requestId: request.id as RequestId,
        managerId,
        decision,
        expectedVersion,
      },
      {
        onSuccess: (res) => {
          if (res.silentlyWrong) {
            setReconcileNotices((s) => ({
              ...s,
              [request.id]:
                'HCM accepted the decision but flagged it as possibly wrong. Refreshed truth from HCM.',
            }))
          }
        },
        onError: (err) => {
          if (err instanceof HcmApiError) {
            if (err.code === 'VERSION_CONFLICT') {
              setReconcileNotices((s) => ({
                ...s,
                [request.id]:
                  'Balance changed in HCM while you were deciding. Latest numbers loaded — please review again.',
              }))
            } else if (err.code === 'INSUFFICIENT_BALANCE') {
              setReconcileNotices((s) => ({
                ...s,
                [request.id]:
                  'HCM refused: balance dropped below the request. Refreshed truth.',
              }))
            } else {
              setGlobalNotice(err.message)
            }
          } else if (err instanceof HcmSilentFailureError) {
            setGlobalNotice(
              'HCM did not respond. We rolled back the optimistic decision. Try again.',
            )
          } else {
            setGlobalNotice(err.message)
          }
        },
      },
    )
  }

  return (
    <section className="space-y-4">
      <header className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-slate-900">
          Pending approvals
        </h2>
        <span className="text-xs text-slate-500" data-testid="manager-id">
          Manager {managerId}
        </span>
      </header>

      {globalNotice ? (
        <HcmStatusBanner
          kind="error"
          message={globalNotice}
          onDismiss={() => {
            setGlobalNotice(null)
          }}
        />
      ) : null}

      {pending.isLoading ? (
        <p className="text-sm text-slate-500" data-testid="pending-loading">
          Loading pending requests…
        </p>
      ) : pending.isError ? (
        <HcmStatusBanner
          kind="error"
          message="Could not load pending requests from HCM."
        />
      ) : pending.data && pending.data.length === 0 ? (
        <p
          className="rounded-md border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500"
          data-testid="pending-empty"
        >
          Nothing waiting. You’re all caught up.
        </p>
      ) : (
        <div className="grid gap-3">
          {pending.data?.map((req) => {
            const balance = cellMap.get(`${req.employeeId}::${req.locationId}`)
            const isDeciding =
              decide.isPending && decide.variables?.requestId === req.id
            return (
              <ApprovalCard
                key={req.id}
                request={req}
                balance={balance}
                isDeciding={isDeciding}
                isRefreshing={balances.isFetching}
                reconcileMessage={reconcileNotices[req.id] ?? null}
                onApprove={(version) => {
                  handleDecision(req, 'approved', version)
                }}
                onDeny={(version) => {
                  handleDecision(req, 'denied', version)
                }}
              />
            )
          })}
        </div>
      )}
    </section>
  )
}
