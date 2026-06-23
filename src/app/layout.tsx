import type { Metadata } from 'next'
import './globals.css'
import { AppProviders } from '@/providers/app-providers'
import { TopNav } from '@/components/TopNav'
import { DebugPanel } from '@/components/DebugPanel'

export const metadata: Metadata = {
  title: 'ExampleHR — Time Off',
  description: 'Request and approve time off with confidence in HCM-backed balances.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <AppProviders>
          <TopNav />
          <DebugPanel />
          <main className="flex-1 mx-auto w-full max-w-6xl p-6">{children}</main>
        </AppProviders>
      </body>
    </html>
  )
}
