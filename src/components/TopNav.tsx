'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useAppDispatch, useAppSelector } from '@/providers/redux/hooks'
import { setRole, type Role } from '@/providers/redux/ui-slice'

const linkBase =
  'px-3 py-2 rounded-md text-sm font-medium transition-colors'

function pathForRole(role: Role): string {
  return role === 'manager' ? '/manager' : '/employee'
}

export function TopNav() {
  const pathname = usePathname()
  const router = useRouter()
  const role = useAppSelector((s) => s.ui.role)
  const dispatch = useAppDispatch()

  useEffect(() => {
    if (pathname === '/employee' && role !== 'employee') {
      dispatch(setRole('employee'))
    } else if (pathname === '/manager' && role !== 'manager') {
      dispatch(setRole('manager'))
    }
  }, [pathname, role, dispatch])

  const handleRoleChange = (next: Role) => {
    dispatch(setRole(next))
    const target = pathForRole(next)
    if (pathname !== target) {
      router.push(target)
    }
  }

  return (
    <nav className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between p-4">
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-900 px-2 py-1 text-xs font-semibold text-white">
            ExampleHR
          </span>
          <span className="text-sm text-slate-600">Time Off</span>
        </div>
        <div className="flex items-center gap-1">
          <Link
            href="/employee"
            className={`${linkBase} ${pathname?.startsWith('/employee') ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
            data-testid="nav-employee"
          >
            Employee
          </Link>
          <Link
            href="/manager"
            className={`${linkBase} ${pathname?.startsWith('/manager') ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
            data-testid="nav-manager"
          >
            Manager
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Active role</span>
          <select
            value={role}
            onChange={(e) => {
              handleRoleChange(e.target.value as Role)
            }}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-sm"
            data-testid="role-select"
          >
            <option value="employee">Employee</option>
            <option value="manager">Manager</option>
          </select>
        </div>
      </div>
    </nav>
  )
}
