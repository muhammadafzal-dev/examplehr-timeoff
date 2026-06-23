'use client'

import { formatDistanceToNowStrict } from 'date-fns'
import type { Balance, TimeOffRequest } from '@/domain/types'
import { balanceFreshness } from '@/features/balances/balance-helpers'

export type ApprovalCardProps = {
  request: TimeOffRequest
  balance: Balance | undefined
  isDeciding: boolean
  isRefreshing: boolean
  onApprove: (expectedVersion: number) => void
  onDeny: (expectedVersion: number) => void
  reconcileMessage?: string | null
}

export function ApprovalCard({
  request,
  balance,
  isDeciding,
  isRefreshing,
  onApprove,
  onDeny,
  reconcileMessage,
}: ApprovalCardProps) {
  const freshness = balance ? balanceFreshness(balance) : null
  const wouldGoNegative =
    balance !== undefined && balance.availableDays < request.days
  const isStale = freshness?.isStale ?? false

  return (
    <article
      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
      data-testid={`approval-card-${request.id}`}
      data-stale={isStale ? 'true' : 'false'}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {request.employeeId} · {request.days} day(s)
          </h3>
          <p className="text-xs text-slate-500">
            {request.startDate} → {request.endDate} · location {request.locationId}
          </p>
          {request.reason ? (
            <p className="mt-1 text-xs italic text-slate-600">
              “{request.reason}”
            </p>
          ) : null}
        </div>
        <span className="rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
          PENDING
        </span>
      </header>

      <div
        className={`mt-3 rounded-md border px-3 py-2 text-xs ${
          balance === undefined
            ? 'border-slate-200 bg-slate-50 text-slate-600'
            : wouldGoNegative
              ? 'border-red-200 bg-red-50 text-red-700'
              : isStale
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
        }`}
        data-testid={`approval-balance-${request.id}`}
      >
        {balance === undefined ? (
          <span>Fetching live HCM balance…</span>
        ) : (
          <span>
            HCM balance (v{balance.version}, as of{' '}
            {formatDistanceToNowStrict(new Date(balance.asOf), {
              addSuffix: true,
            })}
            ): <strong>{balance.availableDays}</strong> available,{' '}
            {balance.pendingDays} pending.
            {wouldGoNegative
              ? ' Approving would overdraw.'
              : isStale
                ? ' Possibly stale — refreshing.'
                : ''}
          </span>
        )}
      </div>

      {reconcileMessage ? (
        <p
          className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
          data-testid={`approval-reconcile-${request.id}`}
        >
          {reconcileMessage}
        </p>
      ) : null}

      <footer className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={isDeciding || balance === undefined}
          onClick={() => {
            if (balance) onDeny(balance.version)
          }}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50"
          data-testid={`deny-${request.id}`}
        >
          Deny
        </button>
        <button
          type="button"
          disabled={
            isDeciding ||
            balance === undefined ||
            wouldGoNegative ||
            isRefreshing
          }
          onClick={() => {
            if (balance) onApprove(balance.version)
          }}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-400"
          data-testid={`approve-${request.id}`}
        >
          {isDeciding ? 'Submitting…' : 'Approve'}
        </button>
      </footer>
    </article>
  )
}
