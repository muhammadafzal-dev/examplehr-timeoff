import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { EmployeeBalancesPanel } from './EmployeeBalancesPanel'
import { scenario } from '@/test/scenario-handlers'
import { employeeId } from '@/domain/types'

const meta: Meta<typeof EmployeeBalancesPanel> = {
  title: 'Features/EmployeeBalancesPanel',
  component: EmployeeBalancesPanel,
  args: { employeeId: employeeId('emp-001') },
}

export default meta

type Story = StoryObj<typeof EmployeeBalancesPanel>

export const Loading: Story = {
  parameters: {
    msw: { handlers: scenario({ latencyMs: 9999 }) },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByTestId('balances-loading'),
    ).toBeInTheDocument()
  },
}

export const HappyPath: Story = {
  parameters: { msw: { handlers: scenario() } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(async () => {
      await expect(canvas.getByTestId('balance-card-loc-sf')).toBeInTheDocument()
    })
  },
}

export const SubmitOptimisticallyThenSucceed: Story = {
  parameters: { msw: { handlers: scenario() } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('balance-card-loc-sf')).toBeInTheDocument(),
    )
    await userEvent.click(canvas.getByTestId('request-loc-sf'))
    await userEvent.type(canvas.getByTestId('form-start'), '2026-07-01')
    await userEvent.type(canvas.getByTestId('form-end'), '2026-07-02')
    await userEvent.click(canvas.getByTestId('form-submit'))
    await waitFor(async () => {
      const card = canvas.getByTestId('balance-card-loc-sf')
      await expect(card).toBeInTheDocument()
    })
  },
}

export const HcmRejectsInsufficient: Story = {
  parameters: {
    msw: {
      handlers: scenario({
        rejectCreateWith: {
          code: 'INSUFFICIENT_BALANCE',
          message: 'Not enough balance after pending',
          status: 409,
        },
      }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('balance-card-loc-sf')).toBeInTheDocument(),
    )
    await userEvent.click(canvas.getByTestId('request-loc-sf'))
    await userEvent.type(canvas.getByTestId('form-start'), '2026-07-01')
    await userEvent.type(canvas.getByTestId('form-end'), '2026-07-02')
    await userEvent.click(canvas.getByTestId('form-submit'))
    await waitFor(async () => {
      await expect(canvas.getByTestId('form-error')).toHaveTextContent(
        /balance is too low/i,
      )
    })
  },
}

export const HcmSilentFailureRollsBack: Story = {
  parameters: {
    msw: {
      handlers: scenario({
        silentFailureOn: new Set(['POST_REQUESTS']),
      }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('balance-card-loc-sf')).toBeInTheDocument(),
    )
    await userEvent.click(canvas.getByTestId('request-loc-sf'))
    await userEvent.type(canvas.getByTestId('form-start'), '2026-07-01')
    await userEvent.type(canvas.getByTestId('form-end'), '2026-07-02')
    await userEvent.click(canvas.getByTestId('form-submit'))
    await waitFor(async () => {
      await expect(canvas.getByTestId('form-error')).toHaveTextContent(
        /no answer/i,
      )
    })
  },
}

export const HcmSilentlyWrongShowsReconcileBanner: Story = {
  parameters: {
    msw: {
      handlers: scenario({
        silentlyWrongOn: new Set(['POST_REQUESTS']),
      }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('balance-card-loc-sf')).toBeInTheDocument(),
    )
    await userEvent.click(canvas.getByTestId('request-loc-sf'))
    await userEvent.type(canvas.getByTestId('form-start'), '2026-07-01')
    await userEvent.type(canvas.getByTestId('form-end'), '2026-07-02')
    await userEvent.click(canvas.getByTestId('form-submit'))
    await waitFor(async () => {
      await expect(canvas.getByTestId('hcm-banner-warning')).toBeInTheDocument()
    })
  },
}

export const VersionConflictDuringSubmit: Story = {
  parameters: {
    msw: {
      handlers: scenario({
        rejectCreateWith: {
          code: 'VERSION_CONFLICT',
          message: 'server v9, client v3',
          status: 409,
        },
      }),
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await waitFor(() =>
      expect(canvas.getByTestId('balance-card-loc-sf')).toBeInTheDocument(),
    )
    await userEvent.click(canvas.getByTestId('request-loc-sf'))
    await userEvent.type(canvas.getByTestId('form-start'), '2026-07-01')
    await userEvent.type(canvas.getByTestId('form-end'), '2026-07-02')
    await userEvent.click(canvas.getByTestId('form-submit'))
    await waitFor(async () => {
      await expect(canvas.getByTestId('form-error')).toHaveTextContent(
        /changed in HCM/i,
      )
    })
  },
}
