import {
  ArrowLeftRight,
  ArrowRight,
  ExternalLink,
  MessageCircle,
  PiggyBank,
  RefreshCcw,
  ScanLine,
  Smartphone,
  Sprout,
  Wallet,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/brand/gate-mark'
import { LiveCounter } from '@/components/landing/live-counter'
import { RefusalStage } from '@/components/landing/refusal-stage'
import { NETWORKS } from '@/lib/chain/network'

/** Real testnet transactions from Kannuki's own checks (context: probes). */
const PROOF = {
  registered: '2D704E59F6846C5B952AB6A82A247916D99EEE9D7A4CAA212E2CBD63A5061417',
  sent: 'F6C56207C1FDA262BBFD5213079BDCFB16F4CDA5097A095038AE7DF467913FD6',
}

const FEATURES = [
  {
    Icon: ArrowLeftRight,
    title: 'Send, receive, swap',
    body: 'Contacts, @handles, QR, QoreChain’s own pools.',
    href: '/docs/features/send-and-receive' as Route,
  },
  {
    Icon: ScanLine,
    title: 'Scan to pay',
    body: 'Pay a request in a token you don’t hold, with QOR.',
    href: '/docs/features/swap-and-scan' as Route,
  },
  {
    Icon: Sprout,
    title: 'Stake',
    body: 'Validators and staking-tier locks for a bonus.',
    href: '/docs/features/earn' as Route,
  },
  {
    Icon: PiggyBank,
    title: 'Savings vault',
    body: 'Withdrawals checked by pqcVerify on chain.',
    href: '/docs/features/earn' as Route,
  },
  {
    Icon: Wallet,
    title: 'Daily allowance',
    body: 'Small payments without Face ID; the chain holds the limit.',
    href: '/docs/features/allowance' as Route,
  },
  {
    Icon: Smartphone,
    title: 'Phone approval',
    body: 'Keep key two on your phone; approve there.',
    href: '/docs/features/phone-approval' as Route,
  },
  {
    Icon: RefreshCcw,
    title: 'Change lock',
    body: 'A new second key for every account, any time.',
    href: '/docs/features/change-lock' as Route,
  },
  {
    Icon: MessageCircle,
    title: 'Ask Kannuki',
    body: 'Type or say it, in four languages. You approve.',
    href: '/docs/features/ask-kannuki' as Route,
  },
]

export default function Landing() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href={'/demo' as Route}
            className="rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            Demo
          </Link>
          <Link
            href={'/docs' as Route}
            className="rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            Docs
          </Link>
          <a
            href="https://github.com/Blockchain-Oracle/kannuki"
            target="_blank"
            rel="noreferrer"
            className="hidden rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground sm:inline"
          >
            GitHub
          </a>
          <Link
            href="/app"
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Open wallet
          </Link>
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5">
        <section className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1fr_420px]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-xs font-semibold text-muted-foreground">
              {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
              <img src="/tokens/qor.png" alt="" width={16} height={16} className="size-4 rounded-full" />{' '}
              Built on QoreChain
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
          </div>
          <RefusalStage />
        </section>
        <section className="grid gap-3 pb-6 sm:grid-cols-2">
          <div className="rounded-3xl bg-surface p-6">
            <p className="text-sm text-muted-foreground">Key one</p>
            <p className="mt-1 text-2xl font-semibold">Your 12 words</p>
            <p className="mt-2 text-sm text-muted-foreground">
              The classical key. The thing scammers phish. On its own, it gets nothing past QoreChain.
            </p>
          </div>
          <div className="rounded-3xl bg-surface p-6">
            <p className="text-sm text-muted-foreground">Key two</p>
            <p className="mt-1 text-2xl font-semibold text-success">Behind your Face ID</p>
            <p className="mt-2 text-sm text-muted-foreground">
              A post-quantum ML-DSA-87 key made on your device, never from the words, registered on chain
              first. QoreChain checks both on every transaction.
            </p>
          </div>
        </section>
        <section className="py-14">
          <h2 className="text-[28px] font-semibold">A whole wallet around it</h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <Link
                key={f.title}
                href={f.href}
                className="rounded-3xl bg-surface p-5 transition-colors hover:bg-surface-2"
              >
                <f.Icon className="size-5 text-link" />
                <p className="mt-3 font-semibold">{f.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
              </Link>
            ))}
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
      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
            <img src="/tokens/qor.png" alt="" width={16} height={16} className="size-4 rounded-full" /> Built
            on QoreChain · MIT
          </span>
          <span className="flex gap-4">
            <Link href={'/docs' as Route} className="hover:text-foreground">
              Docs
            </Link>
            <Link href="/rob-me" className="hover:text-foreground">
              Try to rob me
            </Link>
            <a
              href="https://github.com/Blockchain-Oracle/kannuki"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground"
            >
              GitHub
            </a>
          </span>
        </div>
      </footer>
    </div>
  )
}
