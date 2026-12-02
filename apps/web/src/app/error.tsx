'use client'

import Link from 'next/link'
import { Logo } from '@/components/brand/gate-mark'

/**
 * A screen crashed. Keys and funds aren't affected (keys stay sealed in this browser, money stays on QoreChain):
 * say that first, then offer a retry.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col items-center justify-center px-6 text-center">
      <Logo />
      <h1 className="mt-10 font-display text-[40px] leading-none">This screen broke</h1>
      <p className="mt-3 text-muted-foreground">
        Your keys are still sealed in this browser and your money is still on QoreChain. Nothing was sent.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">ref {error.digest}</p>}
      <div className="mt-8 w-full space-y-3">
        <button
          type="button"
          onClick={reset}
          className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[17px] font-semibold text-primary-foreground"
        >
          Try again
        </button>
        <Link
          href="/app"
          className="flex h-12 items-center justify-center rounded-full bg-surface font-semibold"
        >
          Back to the wallet
        </Link>
      </div>
    </main>
  )
}
