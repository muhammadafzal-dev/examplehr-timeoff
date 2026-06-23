'use client'

import type { ReactNode } from 'react'
import { ReduxProvider } from './redux/store-provider'
import { QueryProvider } from './query-provider'
import { HcmClientProvider } from '@/lib/hcm-client-context'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ReduxProvider>
      <QueryProvider>
        <HcmClientProvider>{children}</HcmClientProvider>
      </QueryProvider>
    </ReduxProvider>
  )
}
