import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, within, fn } from 'storybook/test'
import { ApprovalCard } from './ApprovalCard'
import type {
  Balance,
  EmployeeId,
  LocationId,
  RequestId,
  TimeOffRequest,
} from '@/domain/types'

const request: TimeOffRequest = {
  id: 'req-42' as RequestId,
  employeeId: 'emp-001' as EmployeeId,
  locationId: 'loc-sf' as LocationId,
  startDate: '2026-07-04',
  endDate: '2026-07-05',
  days: 2,
  reason: 'Long weekend',
  status: 'pending',
  createdAt: new Date().toISOString(),
  decidedAt: null,
  decidedBy: null,
  balanceVersionAtRequest: 2,
}

const balance: Balance = {
  employeeId: 'emp-001' as EmployeeId,
  locationId: 'loc-sf' as LocationId,
  locationName: 'San Francisco',
  policyName: 'Standard PTO',
  availableDays: 14,
  pendingDays: 2,
  asOf: new Date().toISOString(),
  version: 3,
}

const meta: Meta<typeof ApprovalCard> = {
  title: 'Features/ApprovalCard',
  component: ApprovalCard,
  args: {
    request,
    balance,
    isDeciding: false,
    isRefreshing: false,
    onApprove: fn(),
    onDeny: fn(),
  },
}

export default meta

type Story = StoryObj<typeof ApprovalCard>

export const WithFreshBalance: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByTestId('approve-req-42'),
    ).toBeEnabled()
  },
}

export const StaleBalance: Story = {
  args: {
    balance: {
      ...balance,
      asOf: new Date(Date.now() - 5 * 60_000).toISOString(),
    },
  },
}

export const InsufficientBalance: Story = {
  args: {
    balance: { ...balance, availableDays: 1 },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByTestId('approve-req-42'),
    ).toBeDisabled()
  },
}

export const BalanceUnknownStillLoading: Story = {
  args: { balance: undefined },
}

export const VersionConflictReconcile: Story = {
  args: {
    balance: { ...balance, version: 9 },
    reconcileMessage:
      'Balance changed in HCM while you were deciding. Latest numbers loaded — please review again.',
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByTestId('approval-reconcile-req-42'),
    ).toBeInTheDocument()
  },
}

export const Deciding: Story = {
  args: { isDeciding: true },
}
