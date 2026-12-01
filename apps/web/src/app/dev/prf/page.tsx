import type { Metadata } from 'next'
import { PrfProbe } from './prf-probe'

export const metadata: Metadata = { title: 'Lock check · Kannuki', robots: { index: false } }

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 p-6">
      <h1 className="text-xl font-medium">Lock check</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Tests the Face ID lock and signing speed in this browser. Nothing is sent to the chain.
      </p>
      <PrfProbe />
    </main>
  )
}
