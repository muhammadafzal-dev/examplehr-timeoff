'use client'

import { useState } from 'react'
import type { Balance, EmployeeId, LocationId } from '@/domain/types'
import { BalanceCard } from '@/components/BalanceCard'
import { RequestForm } from '@/components/RequestForm'
import { HcmStatusBanner } from '@/components/HcmStatusBanner'
import { useEmployeeBalances } from '@/features/balances/use-balances'
import { useSubmitRequest } from '@/features/requests/use-requests'
import { HcmApiError, HcmSilentFailureError } from '@/lib/api-client'
import { balanceFreshness } from '@/features/balances/balance-helpers'

export type EmployeeBalancesPanelProps = {
  employeeId: EmployeeId
}

export function EmployeeBalancesPanel({
  employeeId,
}: EmployeeBalancesPanelProps) {
  const balances = useEmployeeBalances(employeeId)
  const submit = useSubmitRequest()
  const [draftLocation, setDraftLocation] = useState<LocationId | null>(null)
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)

  const handleRequest = (b: Balance) => {
    setErrorNotice(null)
    setReconcileNotice(null)
    setDraftLocation(b.locationId)
  }

  const handleCancel = () => {
    setDraftLocation(null)
    submit.reset()
  }

  const activeBalance =
    draftLocation !== null
      ? balances.data?.find((b) => b.locationId === draftLocation)
      : undefined

  return (
    <section className="space-y-6">
      <header className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-slate-900">Your balances</h2>
        <span className="text-xs text-slate-500" data-testid="balance-employee">
          Employee {employeeId}
        </span>
      </header>

      {balances.isLoading ? (
        <p className="text-sm text-slate-500" data-testid="balances-loading">
          Loading balances…
        </p>
      ) : balances.isError ? (
        <HcmStatusBanner
          kind="error"
          message={`Could not load balances from HCM. ${balances.error?.message ?? ''}`.trim()}
        />
      ) : balances.data && balances.data.length === 0 ? (
        <p
          className="rounded-md border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500"
          data-testid="balances-empty"
        >
          No balance rows for this employee.
        </p>
      ) : null}

      {reconcileNotice ? (
        <HcmStatusBanner
          kind="warning"
          message={reconcileNotice}
          onDismiss={() => {
            setReconcileNotice(null)
          }}
        />
      ) : null}

      {balances.data ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {balances.data.map((b) => {
            const { isStale } = balanceFreshness(b)
            const isOptimistic =
              submit.isPending &&
              submit.variables?.employeeId === b.employeeId &&
              submit.variables?.locationId === b.locationId
            return (
              <BalanceCard
                key={b.locationId}
                balance={b}
                isStale={isStale}
                isOptimistic={isOptimistic}
                isRefreshing={balances.isFetching}
                onRequest={() => {
                  handleRequest(b)
                }}
              />
            )
          })}
        </div>
      ) : null}

      {activeBalance ? (
        <div
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
          data-testid="request-drawer"
        >
          <h3 className="mb-3 text-base font-semibold text-slate-900">
            Request time off — {activeBalance.locationName}
          </h3>
          <RequestForm
            balance={activeBalance}
            isSubmitting={submit.isPending}
            submitError={errorNotice}
            onCancel={handleCancel}
            onSubmit={(vals) => {
              setErrorNotice(null)
              submit.mutate(
                {
                  employeeId: activeBalance.employeeId,
                  locationId: activeBalance.locationId,
                  startDate: vals.startDate,
                  endDate: vals.endDate,
                  days: vals.days,
                  reason: vals.reason,
                  expectedVersion: activeBalance.version,
                },
                {
                  onSuccess: (res) => {
                    if (res.silentlyWrong) {
                      setReconcileNotice(
                        'HCM accepted your request but flagged it as possibly wrong. We re-fetched the truth.',
                      )
                    }
                    setDraftLocation(null)
                  },
                  onError: (err) => {
                    if (err instanceof HcmApiError) {
                      if (err.code === 'INSUFFICIENT_BALANCE') {
                        setErrorNotice(
                          'HCM says your balance is too low. We rolled the optimistic update back.',
                        )
                      } else if (err.code === 'VERSION_CONFLICT') {
                        setErrorNotice(
                          'Your balance changed in HCM while you were filling this out. Re-check and resubmit.',
                        )
                      } else {
                        setErrorNotice(err.message)
                      }
                    } else if (err instanceof HcmSilentFailureError) {
                      setErrorNotice(
                        'HCM returned no answer. We rolled the optimistic update back. Please retry.',
                      )
                    } else {
                      setErrorNotice(err.message)
                    }
                  },
                },
              )
            }}
          />
        </div>
      ) : null}
    </section>
  )
}
