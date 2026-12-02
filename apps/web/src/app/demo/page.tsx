import type { Metadata } from 'next'
import Link from 'next/link'
import { LandingNav } from '@/components/landing/landing-nav'
import { DemoPlayer } from './demo-player'

export const metadata: Metadata = {
  title: 'Demo',
  description:
    'Kannuki in under two minutes: a wallet whose 12 words are public, robbed live and refused by QoreChain, then the wallet around it.',
}

const STEPS: { at: string; what: string; href: string }[] = [
  { at: '0:00', what: 'The problem: seed phrases get phished', href: '/' },
  { at: '0:20', what: 'Our public wallet: its 12 words are on the page', href: '/rob-me?net=testnet' },
  {
    at: '0:25',
    what: 'Rob it with the words: refused by QoreChain, pqc 21 (today: Security → Test your protection)',
    href: '/app/security',
  },
  {
    at: '0:39',
    what: 'Why: the second key is random, behind your Face ID, registered first',
    href: '/docs/how-it-works',
  },
  {
    at: '0:51',
    what: 'The wallet around it: receive, swap, stake, vault, allowance, phone approval',
    href: '/app',
  },
  { at: '1:12', what: 'Ask Kannuki: say or type what you want; you approve', href: '/app?sheet=command' },
]

export default function Page() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[800px] bg-[image:var(--frame-glow)] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="relative">
        <LandingNav />
      </div>
      <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 pt-6 pb-20 sm:px-8">
        <h1 className="text-[40px] leading-[1.02] font-medium tracking-[-0.045em] sm:text-[60px]">
          Kannuki in 90 seconds
        </h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Recorded on kannuki.xyz against QoreChain testnet: the refusals are the chain’s real answers.
        </p>
        <DemoPlayer steps={STEPS} />
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/rob-me"
            className="flex h-12 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground"
          >
            Try to rob it yourself
          </Link>
          <Link
            href="/start"
            className="flex h-12 items-center rounded-full border bg-background px-6 font-semibold"
          >
            Make your own wallet
          </Link>
        </div>
      </main>
    </div>
  )
}
