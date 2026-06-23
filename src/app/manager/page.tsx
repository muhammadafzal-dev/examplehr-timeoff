'use client'

import { useAppSelector } from '@/providers/redux/hooks'
import { ManagerQueue } from '@/features/manager/ManagerQueue'

export default function ManagerPage() {
  const managerId = useAppSelector((s) => s.ui.activeManagerId)
  return <ManagerQueue managerId={managerId} />
}
