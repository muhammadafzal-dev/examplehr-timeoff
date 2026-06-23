'use client'

import { formatDistanceToNowStrict } from 'date-fns'
import type { Balance } from '@/domain/types'

export type BalanceCardProps = {
  balance: Balance
  isStale?: boolean
  isOptimistic?: boolean
  isRefreshing?: boolean
  onRequest?: () => void
}

export function BalanceCard({
  balance,
  isStale = false,
  isOptimistic = false,
  isRefreshing = false,
  onRequest,
}: BalanceCardProps) {
  const available = balance.availableDays - balance.pendingDays
  const asOfRelative = (() => {
    try {
      return formatDistanceToNowStrict(new Date(balance.asOf), {
        addSuffix: true,
      })
    } catch {
      return balance.asOf
    }
  })()

  return (
    <article
      data-testid={`balance-card-${balance.locationId}`}
      data-stale={isStale ? 'true' : 'false'}
      data-optimistic={isOptimistic ? 'true' : 'false'}
      className={`rounded-lg border bg-white p-4 shadow-sm transition ${
        isStale
          ? 'border-amber-300 ring-1 ring-amber-200'
          : 'border-slate-200'
      } ${isOptimistic ? 'border-blue-300 ring-1 ring-blue-200' : ''}`}
    >
      <header className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {balance.locationName}
          </h3>
          <p className="text-xs text-slate-500">{balance.policyName}</p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-semibold tabular-nums text-slate-900">
            {available}
          </p>
          <p className="text-xs uppercase tracking-wide text-slate-500">
            days available
          </p>
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-xs text-slate-600">
        <div>
          <dt>Granted</dt>
          <dd className="font-medium text-slate-900">
            {balance.availableDays}
          </dd>
        </div>
        <div>
          <dt>Pending</dt>
          <dd className="font-medium text-slate-900">{balance.pendingDays}</dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd className="font-medium text-slate-900">v{balance.version}</dd>
        </div>
      </dl>

      <footer className="mt-4 flex items-center justify-between">
        <p
          className={`text-xs ${isStale ? 'text-amber-700' : 'text-slate-500'}`}
          data-testid={`balance-asof-${balance.locationId}`}
        >
          {isOptimistic
            ? 'Awaiting HCM confirmation…'
            : isRefreshing
              ? 'Refreshing from HCM…'
              : isStale
                ? `Possibly stale · last seen ${asOfRelative}`
                : `Last confirmed ${asOfRelative}`}
        </p>
        {onRequest ? (
          <button
            type="button"
            onClick={onRequest}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
            data-testid={`request-${balance.locationId}`}
          >
            Request time off
          </button>
        ) : null}
      </footer>
    </article>
  )
}
