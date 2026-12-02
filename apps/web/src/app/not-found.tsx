import type { Route } from 'next'
import Link from 'next/link'
import { FundArt } from '@/components/brand/fund-art'
import { Logo } from '@/components/brand/gate-mark'

export const metadata = { title: 'Not here' }

/** 404: say so in the product's voice and offer the three places people actually want. */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col items-center justify-center px-6 text-center">
      <Logo />
      <FundArt className="mt-10 h-28 w-36" />
      <h1 className="mt-6 font-display text-[40px] leading-none">Nothing behind this gate</h1>
      <p className="mt-3 text-muted-foreground">That page doesn’t exist, or it moved.</p>
      <div className="mt-8 w-full space-y-3">
        <Link
          href="/app"
          className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[17px] font-semibold text-primary-foreground"
        >
          Open the wallet
        </Link>
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/rob-me"
            className="flex h-12 items-center justify-center rounded-full bg-surface font-semibold"
          >
            Try to rob me
          </Link>
          <Link
            href={'/docs' as Route}
            className="flex h-12 items-center justify-center rounded-full bg-surface font-semibold"
          >
            Docs
          </Link>
        </div>
      </div>
    </main>
  )
}
