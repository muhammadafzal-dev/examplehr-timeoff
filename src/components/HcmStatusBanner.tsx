'use client'

export type HcmStatusBannerProps = {
  kind: 'info' | 'warning' | 'error' | 'success'
  message: string
  onDismiss?: () => void
}

const STYLES: Record<HcmStatusBannerProps['kind'], string> = {
  info: 'border-slate-200 bg-slate-50 text-slate-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-200 bg-red-50 text-red-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
}

export function HcmStatusBanner({
  kind,
  message,
  onDismiss,
}: HcmStatusBannerProps) {
  return (
    <div
      role="status"
      className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${STYLES[kind]}`}
      data-testid={`hcm-banner-${kind}`}
    >
      <p>{message}</p>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs underline"
          data-testid="hcm-banner-dismiss"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  )
}
