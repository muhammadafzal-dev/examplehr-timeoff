import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, within } from 'storybook/test'
import { BalanceCard } from './BalanceCard'
import type { Balance, EmployeeId, LocationId } from '@/domain/types'

const baseBalance: Balance = {
  employeeId: 'emp-001' as EmployeeId,
  locationId: 'loc-sf' as LocationId,
  locationName: 'San Francisco',
  policyName: 'Standard PTO',
  availableDays: 14,
  pendingDays: 0,
  asOf: new Date().toISOString(),
  version: 3,
}

const meta: Meta<typeof BalanceCard> = {
  title: 'Components/BalanceCard',
  component: BalanceCard,
  args: { balance: baseBalance },
}

export default meta

type Story = StoryObj<typeof BalanceCard>

export const Fresh: Story = {
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByTestId('balance-card-loc-sf')
    await expect(card).toHaveAttribute('data-stale', 'false')
  },
}

export const Stale: Story = {
  args: {
    balance: {
      ...baseBalance,
      asOf: new Date(Date.now() - 5 * 60_000).toISOString(),
    },
    isStale: true,
  },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByTestId('balance-card-loc-sf')
    await expect(card).toHaveAttribute('data-stale', 'true')
  },
}

export const OptimisticPending: Story = {
  args: {
    balance: { ...baseBalance, pendingDays: 2 },
    isOptimistic: true,
  },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByTestId('balance-card-loc-sf')
    await expect(card).toHaveAttribute('data-optimistic', 'true')
  },
}

export const RefreshedMidSession: Story = {
  args: {
    balance: { ...baseBalance, availableDays: 19, version: 5 },
    isRefreshing: true,
  },
  play: async ({ canvasElement }) => {
    const asOf = within(canvasElement).getByTestId('balance-asof-loc-sf')
    await expect(asOf).toHaveTextContent(/Refreshing from HCM/i)
  },
}

export const ExhaustedBalance: Story = {
  args: {
    balance: { ...baseBalance, availableDays: 0, pendingDays: 0 },
  },
}

export const PendingExceedsAvailable: Story = {
  args: {
    balance: { ...baseBalance, availableDays: 5, pendingDays: 5 },
  },
}
