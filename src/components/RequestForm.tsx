'use client'

import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { useEffect, useMemo } from 'react'
import type { Balance } from '@/domain/types'

function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

const FormSchema = z
  .object({
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    reason: z.string().max(280),
  })
  .refine(
    (data) => {
      try {
        return parseISO(data.endDate) >= parseISO(data.startDate)
      } catch {
        return false
      }
    },
    { message: 'End date must be after start date', path: ['endDate'] },
  )

export type RequestFormValues = z.infer<typeof FormSchema>

export type RequestFormProps = {
  balance: Balance
  isSubmitting?: boolean
  submitError?: string | null
  onCancel: () => void
  onSubmit: (values: RequestFormValues & { days: number }) => void
}

export function RequestForm({
  balance,
  isSubmitting = false,
  submitError,
  onCancel,
  onSubmit,
}: RequestFormProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<RequestFormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: { startDate: '', endDate: '', reason: '' },
  })

  const startDate = watch('startDate')
  const endDate = watch('endDate')
  const minStart = todayIso()

  useEffect(() => {
    if (startDate && endDate && endDate < startDate) {
      setValue('endDate', '', { shouldValidate: true })
    }
  }, [startDate, endDate, setValue])

  const computedDays = useMemo(() => {
    if (!startDate || !endDate) return 0
    try {
      const days = differenceInCalendarDays(parseISO(endDate), parseISO(startDate)) + 1
      return days > 0 ? days : 0
    } catch {
      return 0
    }
  }, [startDate, endDate])

  const available = balance.availableDays - balance.pendingDays
  const exceedsAvailable = computedDays > available

  return (
    <form
      className="space-y-4"
      onSubmit={handleSubmit((values) => {
        onSubmit({ ...values, days: computedDays })
      })}
      data-testid="request-form"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="block text-xs font-medium text-slate-700">
            Start date
          </span>
          <input
            type="date"
            min={minStart}
            {...register('startDate')}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            data-testid="form-start"
          />
          {errors.startDate ? (
            <span className="mt-1 block text-xs text-red-600">
              {errors.startDate.message}
            </span>
          ) : null}
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-slate-700">
            End date
          </span>
          <input
            type="date"
            min={startDate || minStart}
            disabled={!startDate}
            {...register('endDate')}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 disabled:cursor-not-allowed"
            data-testid="form-end"
          />
          {errors.endDate ? (
            <span className="mt-1 block text-xs text-red-600">
              {errors.endDate.message}
            </span>
          ) : null}
        </label>
      </div>

      <label className="block">
        <span className="block text-xs font-medium text-slate-700">
          Reason (optional)
        </span>
        <textarea
          rows={2}
          maxLength={280}
          {...register('reason')}
          className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          data-testid="form-reason"
        />
      </label>

      <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span>
          Requesting <strong data-testid="form-days">{computedDays}</strong> day(s)
          against {balance.locationName} ({available} available)
        </span>
        {exceedsAvailable ? (
          <span
            className="font-medium text-red-600"
            data-testid="form-exceeds"
          >
            Exceeds available balance
          </span>
        ) : null}
      </div>

      {submitError ? (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          data-testid="form-error"
        >
          {submitError}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700"
          data-testid="form-cancel"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting || computedDays === 0 || exceedsAvailable}
          className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-400"
          data-testid="form-submit"
        >
          {isSubmitting ? 'Submitting…' : 'Submit request'}
        </button>
      </div>
    </form>
  )
}
