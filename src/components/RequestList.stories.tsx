import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, within } from 'storybook/test'
import { RequestList } from './RequestList'
import type {
  EmployeeId,
  LocationId,
  RequestId,
  TimeOffRequest,
} from '@/domain/types'

const sample: TimeOffRequest[] = [
  {
    id: 'req-1' as RequestId,
    employeeId: 'emp-001' as EmployeeId,
    locationId: 'loc-sf' as LocationId,
    startDate: '2026-07-04',
    endDate: '2026-07-04',
    days: 1,
    reason: 'July 4 long weekend',
    status: 'pending',
    createdAt: '2026-06-23T10:00:00Z',
    decidedAt: null,
    decidedBy: null,
    balanceVersionAtRequest: 2,
  },
  {
    id: 'req-2' as RequestId,
    employeeId: 'emp-001' as EmployeeId,
    locationId: 'loc-sf' as LocationId,
    startDate: '2026-06-10',
    endDate: '2026-06-11',
    days: 2,
    reason: '',
    status: 'approved',
    createdAt: '2026-06-01T10:00:00Z',
    decidedAt: '2026-06-02T09:00:00Z',
    decidedBy: 'mgr-001',
    balanceVersionAtRequest: 1,
  },
  {
    id: 'req-3' as RequestId,
    employeeId: 'emp-001' as EmployeeId,
    locationId: 'loc-ny' as LocationId,
    startDate: '2026-05-20',
    endDate: '2026-05-20',
    days: 1,
    reason: 'family',
    status: 'denied',
    createdAt: '2026-05-15T10:00:00Z',
    decidedAt: '2026-05-16T09:00:00Z',
    decidedBy: 'mgr-001',
    balanceVersionAtRequest: 1,
  },
]

const meta: Meta<typeof RequestList> = {
  title: 'Components/RequestList',
  component: RequestList,
}

export default meta

type Story = StoryObj<typeof RequestList>

export const Mixed: Story = {
  args: { requests: sample },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByTestId('request-status-req-1')).toHaveTextContent(
      /pending/i,
    )
    await expect(canvas.getByTestId('request-status-req-2')).toHaveTextContent(
      /approved/i,
    )
    await expect(canvas.getByTestId('request-status-req-3')).toHaveTextContent(
      /denied/i,
    )
  },
}

export const Empty: Story = {
  args: { requests: [] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByTestId('requests-empty'),
    ).toBeInTheDocument()
  },
}
