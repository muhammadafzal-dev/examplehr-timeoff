'use client'

import type { TimeOffRequest } from '@/domain/types'

const STATUS_STYLE: Record<TimeOffRequest['status'], string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  denied: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-slate-50 text-slate-600 border-slate-200',
}

export function RequestList({ requests }: { requests: readonly TimeOffRequest[] }) {
  if (requests.length === 0) {
    return (
      <p
        className="rounded-md border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500"
        data-testid="requests-empty"
      >
        No requests yet. Submit one to see it here.
      </p>
    )
  }
  return (
    <ul className="space-y-2" data-testid="requests-list">
      {[...requests]
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((r) => (
          <li
            key={r.id}
            className="flex flex-col gap-1 rounded-md border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
            data-testid={`request-row-${r.id}`}
          >
            <div>
              <p className="text-sm font-medium text-slate-900">
                {r.days} day(s) · {r.startDate} → {r.endDate}
              </p>
              <p className="text-xs text-slate-500">
                Location {r.locationId} · v{r.balanceVersionAtRequest} · submitted{' '}
                {new Date(r.createdAt).toLocaleString()}
              </p>
              {r.reason ? (
                <p className="text-xs italic text-slate-600">“{r.reason}”</p>
              ) : null}
            </div>
            <span
              className={`inline-flex items-center self-start rounded border px-2 py-1 text-xs font-medium uppercase tracking-wide ${STATUS_STYLE[r.status]}`}
              data-testid={`request-status-${r.id}`}
            >
              {r.status}
            </span>
          </li>
        ))}
    </ul>
  )
}
