'use client'

import { useAppSelector } from '@/providers/redux/hooks'
import { EmployeeBalancesPanel } from '@/features/balances/EmployeeBalancesPanel'
import { EmployeeRequestsPanel } from '@/features/requests/EmployeeRequestsPanel'
import { employeeId } from '@/domain/types'

export default function EmployeePage() {
  const activeEmployeeId = useAppSelector((s) => s.ui.activeEmployeeId)
  const id = employeeId(activeEmployeeId)
  return (
    <div className="space-y-8">
      <EmployeeBalancesPanel employeeId={id} />
      <EmployeeRequestsPanel employeeId={id} />
    </div>
  )
}
