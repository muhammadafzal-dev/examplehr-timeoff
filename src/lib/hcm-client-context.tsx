'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { createHcmClient, type HcmClient } from '@/lib/api-client'

const Ctx = createContext<HcmClient | null>(null)

export function HcmClientProvider({
  children,
  client,
}: {
  children: ReactNode
  client?: HcmClient
}) {
  const value = useMemo(() => client ?? createHcmClient(), [client])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useHcmClient(): HcmClient {
  const value = useContext(Ctx)
  if (!value) {
    throw new Error('useHcmClient must be used within HcmClientProvider')
  }
  return value
}
