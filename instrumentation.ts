const ANNIVERSARY_INTERVAL_MS = Number(
  process.env.HCM_ANNIVERSARY_INTERVAL_MS ?? 90_000,
)
const ANNIVERSARY_ENABLED =
  process.env.HCM_ANNIVERSARY_ENABLED !== 'false' &&
  process.env.NODE_ENV !== 'test'

export async function register(): Promise<void> {
  if (!ANNIVERSARY_ENABLED) return
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  const { applyAnniversaryBonus, listBalances } = await import(
    '@/server/hcm-store'
  )

  const tick = () => {
    try {
      const balances = listBalances()
      if (balances.length === 0) return
      const target = balances[Math.floor(Math.random() * balances.length)]
      const bonusDays = Math.floor(Math.random() * 3) + 1
      applyAnniversaryBonus({
        employeeId: target.employeeId,
        locationId: target.locationId,
        bonusDays,
      })
    } catch {
      // chaos engine; never break dev server
    }
  }

  setInterval(tick, ANNIVERSARY_INTERVAL_MS).unref?.()
}
