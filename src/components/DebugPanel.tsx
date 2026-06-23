'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useHcmClient } from '@/lib/hcm-client-context'
import { useAllBalances } from '@/features/balances/use-balances'
import { queryKeys } from '@/lib/query-keys'

type ChaosPreset = 'off' | 'slow' | 'flaky' | 'lying'

const PRESETS: Record<ChaosPreset, {
  latencyMs?: number
  silentFailureRate?: number
  silentlyWrongRate?: number
}> = {
  off: { latencyMs: 0, silentFailureRate: 0, silentlyWrongRate: 0 },
  slow: { latencyMs: 1200 },
  flaky: { silentFailureRate: 0.3 },
  lying: { silentlyWrongRate: 0.5 },
}

export function DebugPanel() {
  const qc = useQueryClient()
  const client = useHcmClient()
  const balances = useAllBalances()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  const baseUrl =
    typeof window !== 'undefined' ? window.location.origin : ''

  const post = async (path: string, body: unknown) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return res.ok
  }

  const triggerBonus = async () => {
    const target = balances.data?.[0]
    if (!target) {
      setStatus('No balances loaded yet')
      return
    }
    const ok = await post('/api/v1/hcm/anniversary-bonus', {
      employeeId: target.employeeId,
      locationId: target.locationId,
      bonusDays: 3,
    })
    setStatus(
      ok
        ? `+3 days bonus applied to ${target.locationName}. Watch the card refresh…`
        : 'Bonus failed',
    )
    void qc.invalidateQueries({ queryKey: queryKeys.balances() })
    void client
  }

  const resetStore = async (preset: ChaosPreset) => {
    const ok = await post('/api/v1/hcm/reset', {
      reset: true,
      behavior: PRESETS[preset],
    })
    setStatus(ok ? `HCM reset · chaos preset: ${preset}` : 'Reset failed')
    void qc.invalidateQueries({ queryKey: queryKeys.balances() })
    void qc.invalidateQueries({ queryKey: queryKeys.requests() })
  }

  return (
    <div className="border-b border-dashed border-amber-200 bg-amber-50/60 text-xs">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-2">
        <button
          type="button"
          onClick={() => {
            setOpen((s) => !s)
          }}
          className="rounded border border-amber-300 bg-white px-2 py-1 font-medium text-amber-800"
          data-testid="debug-toggle"
        >
          {open ? 'Hide' : 'Show'} HCM chaos controls
        </button>
        {status ? (
          <span className="truncate text-amber-800" data-testid="debug-status">
            {status}
          </span>
        ) : null}
      </div>
      {open ? (
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-6 pb-2">
          <button
            type="button"
            onClick={() => {
              void triggerBonus()
            }}
            className="rounded bg-slate-900 px-2 py-1 text-white"
            data-testid="debug-bonus"
          >
            Trigger anniversary bonus
          </button>
          <span className="ml-2 text-slate-500">Chaos preset:</span>
          {(Object.keys(PRESETS) as ChaosPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                void resetStore(p)
              }}
              className="rounded border border-slate-300 bg-white px-2 py-1 capitalize text-slate-700 hover:bg-slate-100"
              data-testid={`debug-preset-${p}`}
            >
              {p}
            </button>
          ))}
          <span className="ml-2 text-slate-500">
            (resets store + applies preset)
          </span>
        </div>
      ) : null}
    </div>
  )
}
