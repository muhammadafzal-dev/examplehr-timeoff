import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ManagerQueue } from './ManagerQueue'
import { scenario } from '@/test/scenario-handlers'
import type {
  Balance,
  EmployeeId,
  LocationId,
  RequestId,
  TimeOffRequest,
} from '@/domain/types'

const balances: Balance[] = [
  {
    employeeId: 'emp-001' as EmployeeId,
    locationId: 'loc-sf' as LocationId,
    locationName: 'San Francisco',
    policyName: 'Standard PTO',
    availableDays: 14,
    pendingDays: 3,
    asOf: new Date().toISOString(),
    version: 4,
  },
]

const pending: TimeOffRequest[] = [
  {
    id: 'req-pending-1' as RequestId,
    employeeId: 'emp-001' as EmployeeId,
    locationId: 'loc-sf' as LocationId,
    startDate: '2026-07-04',
    endDate: '2026-07-06',
    days: 3,
    reason: 'long weekend',
    status: 'pending',
    createdAt: new Date().toISOString(),
    decidedAt: null,
    decidedBy: null,
    balanceVersionAtRequest: 4,
  },
]

const meta: Meta<typeof ManagerQueue> = {
  title: 'Features/ManagerQueue',
  component: ManagerQueue,
  args: { managerId: 'mgr-001' },
}

export default meta

type Story = StoryObj<typeof ManagerQueue>

export const EmptyQueue: Story = {
  parameters: { msw: { handlers: scenario({ state: { balances, requests: [] } }) } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(async () => {
      await expect(canvas.getByTestId('pending-empty')).toBeInTheDocument()
    })
  },
}

export const WithPending: Story = {
  parameters: {
    msw: { handlers: scenario({ state: { balances, requests: pending } }) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(async () => {
      await expect(
        canvas.getByTestId('approval-card-req-pending-1'),
      ).toBeInTheDocument()
    })
  },
}

export const ApproveOptimisticThenSucceed: Story = {
  parameters: {
    msw: { handlers: scenario({ state: { balances, requests: pending } }) },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('approve-req-pending-1')).toBeEnabled(),
    )
    await userEvent.click(canvas.getByTestId('approve-req-pending-1'))
    await waitFor(async () => {
      await expect(
        canvas.queryByTestId('approval-card-req-pending-1'),
      ).not.toBeInTheDocument()
    })
  },
}

export const ApproveHitsVersionConflict: Story = {
  parameters: {
    msw: {
      handlers: scenario({
        state: { balances, requests: pending },
        rejectDecisionWith: {
          code: 'VERSION_CONFLICT',
          message: 'server moved on',
          status: 409,
        },
      }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('approve-req-pending-1')).toBeEnabled(),
    )
    await userEvent.click(canvas.getByTestId('approve-req-pending-1'))
    await waitFor(async () => {
      await expect(
        canvas.getByTestId('approval-reconcile-req-pending-1'),
      ).toHaveTextContent(/changed in HCM/i)
    })
  },
}

export const ApproveSilentFailureRollsBack: Story = {
  parameters: {
    msw: {
      handlers: scenario({
        state: { balances, requests: pending },
        silentFailureOn: new Set(['POST_DECISION']),
      }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('approve-req-pending-1')).toBeEnabled(),
    )
    await userEvent.click(canvas.getByTestId('approve-req-pending-1'))
    await waitFor(async () => {
      await expect(canvas.getByTestId('hcm-banner-error')).toBeInTheDocument()
    })
  },
}
