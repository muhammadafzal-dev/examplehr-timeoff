import type { Preview } from '@storybook/nextjs-vite'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { initialize, mswLoader } from 'msw-storybook-addon'
import { HcmClientProvider } from '../src/lib/hcm-client-context'
import { createHcmClient } from '../src/lib/api-client'
import { defaultHandlers } from '../src/test/msw-handlers'
import '../src/app/globals.css'

initialize({ onUnhandledRequest: 'bypass' })

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: { test: 'todo' },
    msw: {
      handlers: defaultHandlers(),
    },
    layout: 'padded',
  },
  loaders: [mswLoader],
  decorators: [
    (Story) => {
      const [client] = useState(
        () =>
          new QueryClient({
            defaultOptions: {
              queries: { retry: 0, gcTime: 0, staleTime: 0 },
              mutations: { retry: 0 },
            },
          }),
      )
      const hcm = createHcmClient({ baseUrl: '' })
      return (
        <QueryClientProvider client={client}>
          <HcmClientProvider client={hcm}>
            <div className="bg-slate-50 text-slate-900 p-4">
              <Story />
            </div>
          </HcmClientProvider>
        </QueryClientProvider>
      )
    },
  ],
}

export default preview
