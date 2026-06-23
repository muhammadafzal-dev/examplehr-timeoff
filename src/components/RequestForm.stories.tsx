import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, within, fn } from 'storybook/test'
import { RequestForm } from './RequestForm'
import type { Balance, EmployeeId, LocationId } from '@/domain/types'

const balance: Balance = {
  employeeId: 'emp-001' as EmployeeId,
  locationId: 'loc-sf' as LocationId,
  locationName: 'San Francisco',
  policyName: 'Standard PTO',
  availableDays: 10,
  pendingDays: 0,
  asOf: new Date().toISOString(),
  version: 1,
}

const meta: Meta<typeof RequestForm> = {
  title: 'Components/RequestForm',
  component: RequestForm,
  args: { balance, onCancel: fn(), onSubmit: fn() },
}

export default meta

type Story = StoryObj<typeof RequestForm>

export const Empty: Story = {}

export const FillsAndComputesDays: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const start = canvas.getByTestId('form-start')
    const end = canvas.getByTestId('form-end')
    await userEvent.type(start, '2026-07-01')
    await userEvent.type(end, '2026-07-03')
    await expect(canvas.getByTestId('form-days')).toHaveTextContent('3')
    await userEvent.click(canvas.getByTestId('form-submit'))
    await expect(args.onSubmit).toHaveBeenCalled()
  },
}

export const ExceedsAvailable: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.type(canvas.getByTestId('form-start'), '2026-07-01')
    await userEvent.type(canvas.getByTestId('form-end'), '2026-07-31')
    await expect(canvas.getByTestId('form-exceeds')).toBeInTheDocument()
    await expect(canvas.getByTestId('form-submit')).toBeDisabled()
  },
}

export const Submitting: Story = {
  args: { isSubmitting: true },
}

export const HcmRejectedShowsError: Story = {
  args: {
    submitError:
      'HCM says your balance is too low. We rolled the optimistic update back.',
  },
  play: async ({ canvasElement }) => {
    const err = within(canvasElement).getByTestId('form-error')
    await expect(err).toHaveTextContent(/too low/i)
  },
}
