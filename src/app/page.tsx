import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">
          ExampleHR — Time Off
        </h1>
        <p className="text-sm text-slate-600">
          Fast, honest time-off requests on top of an HCM source of truth.
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/employee"
          className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-400"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Employee view
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            See per-location balances and submit requests with optimistic
            feedback. Honest about stale data.
          </p>
        </Link>
        <Link
          href="/manager"
          className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-400"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Manager view
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Approve pending requests with a live HCM balance shown at decision
            time.
          </p>
        </Link>
      </div>
    </div>
  )
}
