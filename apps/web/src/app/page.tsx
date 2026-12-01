import { ArrowRight, ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { Logo } from '@/components/brand/gate-mark'
import { LiveCounter } from '@/components/landing/live-counter'
import { NETWORKS } from '@/lib/chain/network'

/** Real testnet transactions from Kannuki's own checks (context: probes). */
const PROOF = {
  registered: '2D704E59F6846C5B952AB6A82A247916D99EEE9D7A4CAA212E2CBD63A5061417',
  sent: 'F6C56207C1FDA262BBFD5213079BDCFB16F4CDA5097A095038AE7DF467913FD6',
}

export default function Landing() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <Link
          href="/app"
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          Open wallet
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5">
        <section className="py-16 sm:py-24">
          <p className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-muted-foreground">
            {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
            <img src="/tokens/qor.png" alt="" width={16} height={16} className="size-4 rounded-full" /> Built
            on QoreChain
          </p>
          <h1 className="mt-6 max-w-3xl font-display text-[56px] leading-[0.95] sm:text-[88px]">
            Your 12 words can leak. Your coins stay.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Your second key lives behind your Face ID, not in your 12 words. Phish the words and QoreChain
            still says no.
          </p>
          <div className="mt-6">
            <LiveCounter />
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/app"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
            >
              Open wallet <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/rob-me"
              className="inline-flex h-12 items-center rounded-full bg-surface px-6 font-semibold hover:bg-surface-2"
            >
              Try to rob me
            </Link>
          </div>
        </section>
        <section className="grid gap-3 pb-20 sm:grid-cols-3">
          <Link href="/rob-me" className="rounded-3xl bg-surface p-6 transition-colors hover:bg-surface-2">
            <p className="text-sm text-muted-foreground">Someone has your 12 words</p>
            <p className="mt-2 font-display text-3xl text-error">Refused</p>
            <p className="mt-2 text-sm text-muted-foreground">The chain turns it down. Nothing moves.</p>
            <p className="mt-2 text-xs font-semibold text-link">Try it on our public wallet →</p>
          </Link>
          <a
            href={NETWORKS.testnet.explorerTx(PROOF.registered)}
            target="_blank"
            rel="noreferrer"
            className="rounded-3xl bg-surface p-6 transition-colors hover:bg-hover"
          >
            <p className="text-sm text-muted-foreground">Your second key, registered</p>
            <p className="mt-2 font-display text-3xl text-success">Protected</p>
            <p className="mt-2 inline-flex items-center gap-1 font-mono text-xs text-link">
              {PROOF.registered.slice(0, 10)}… <ExternalLink className="size-3" />
            </p>
          </a>
          <a
            href={NETWORKS.testnet.explorerTx(PROOF.sent)}
            target="_blank"
            rel="noreferrer"
            className="rounded-3xl bg-surface p-6 transition-colors hover:bg-hover"
          >
            <p className="text-sm text-muted-foreground">You pay with Face ID</p>
            <p className="mt-2 font-display text-3xl">Both keys</p>
            <p className="mt-2 inline-flex items-center gap-1 font-mono text-xs text-link">
              {PROOF.sent.slice(0, 10)}… <ExternalLink className="size-3" />
            </p>
          </a>
        </section>
      </main>
    </div>
  )
}
