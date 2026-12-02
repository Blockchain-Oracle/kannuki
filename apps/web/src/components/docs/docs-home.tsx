import {
  ArrowLeftRight,
  ArrowRight,
  Bot,
  Boxes,
  ExternalLink,
  FileCheck,
  KeyRound,
  type LucideIcon,
  MessageCircle,
  Puzzle,
  RefreshCcw,
  Rocket,
  ScanLine,
  ShieldCheck,
  ShieldX,
  Smartphone,
  Sprout,
  Timer,
  Wallet,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { NETWORKS, VAULT_FACTORY } from '@/lib/chain/network'
import { TwoKeysDiagram } from './diagrams'

const net = NETWORKS.testnet

const START: { Icon: LucideIcon; title: string; line: string; href: string }[] = [
  {
    Icon: Rocket,
    title: 'Get started',
    line: 'Make a wallet with one Face ID, get test QOR, send your first payment.',
    href: '/docs/get-started',
  },
  {
    Icon: Puzzle,
    title: 'Browser extension',
    line: 'The same wallet in Chrome’s toolbar and side panel. Five steps to install.',
    href: '/docs/extension',
  },
  {
    Icon: KeyRound,
    title: 'How it works',
    line: 'Two keys, one registration, and why the chain refuses the words alone.',
    href: '/docs/how-it-works',
  },
  {
    Icon: ShieldCheck,
    title: 'Security model',
    line: 'What a thief can and can’t do with each thing they might get.',
    href: '/docs/security-model',
  },
]

const FEATURES: { Icon: LucideIcon; title: string; line: string; href: string }[] = [
  {
    Icon: ArrowLeftRight,
    title: 'Send and receive',
    line: 'Contacts, @handles, QR, other chains over IBC.',
    href: '/docs/features/send-and-receive',
  },
  {
    Icon: ScanLine,
    title: 'Swap and scan to pay',
    line: 'QoreChain’s own pools; pay in a token you don’t hold.',
    href: '/docs/features/swap-and-scan',
  },
  {
    Icon: Sprout,
    title: 'Earn',
    line: 'Staking, locks for a bonus, and the savings vault.',
    href: '/docs/features/earn',
  },
  {
    Icon: Wallet,
    title: 'Daily allowance',
    line: 'Small payments with no Face ID, inside a limit.',
    href: '/docs/features/allowance',
  },
  {
    Icon: Smartphone,
    title: 'Phone approval',
    line: 'The second key on your phone; approve there.',
    href: '/docs/features/phone-approval',
  },
  {
    Icon: RefreshCcw,
    title: 'Change lock',
    line: 'A new second key for every account, any time.',
    href: '/docs/features/change-lock',
  },
  {
    Icon: MessageCircle,
    title: 'Ask Kannuki',
    line: 'Type or say it in four languages. You approve.',
    href: '/docs/features/ask-kannuki',
  },
  {
    Icon: ShieldX,
    title: 'Try to rob me',
    line: 'A funded wallet with its 12 words published.',
    href: '/docs/features/try-to-rob-me',
  },
]

const DEV: { Icon: LucideIcon; title: string; line: string; href: string }[] = [
  {
    Icon: Boxes,
    title: 'Architecture',
    line: 'What runs in the browser, on the server and on chain.',
    href: '/docs/developers/architecture',
  },
  {
    Icon: FileCheck,
    title: 'Contracts and audit',
    line: 'The savings vault, its tests and both QCAI stages.',
    href: '/docs/developers/contracts',
  },
  {
    Icon: ExternalLink,
    title: 'On-chain evidence',
    line: 'Every claim with its transaction on the explorer.',
    href: '/docs/developers/evidence',
  },
]

const H2 = 'text-[26px] leading-tight font-semibold tracking-[-0.03em]'

function Tile({ Icon, title, line, href }: { Icon: LucideIcon; title: string; line: string; href: string }) {
  return (
    <Link
      href={href as Route}
      className="group flex flex-col rounded-3xl bg-surface p-5 transition-colors hover:bg-surface-2"
    >
      <span className="grid size-10 place-items-center rounded-full bg-background">
        <Icon className="size-5" />
      </span>
      <span className="mt-4 text-[17px] font-semibold">{title}</span>
      <span className="mt-1 text-sm text-muted-foreground">{line}</span>
    </Link>
  )
}

/** The docs' front page: where to start, every feature, what developers and AI reviewers can check. */
export function DocsHome() {
  return (
    <div className="not-prose pb-10">
      <section className="relative overflow-hidden rounded-[32px] bg-surface p-7 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 -right-24 size-[520px] bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-60 blur-2xl"
        />
        <div className="relative max-w-2xl">
          <p className="text-[13px] font-semibold tracking-[0.2em] text-link uppercase">Kannuki docs</p>
          <h1 className="mt-4 text-[40px] leading-[1.04] font-medium tracking-[-0.04em] sm:text-[52px]">
            A wallet a stolen seed phrase can’t empty
          </h1>
          <p className="mt-5 text-[18px] leading-relaxed text-muted-foreground">
            How Kannuki keeps your second key out of your 12 words, how to use every part of it, and how to
            check each claim on QoreChain yourself.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href={'/docs/get-started' as Route}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
            >
              Get started <ArrowRight className="size-4" />
            </Link>
            <Link
              href={'/docs/judges' as Route}
              className="inline-flex h-12 items-center gap-2 rounded-full border bg-background px-6 font-semibold hover:bg-surface-2"
            >
              <Timer className="size-4" /> Two minutes for judges
            </Link>
          </div>
        </div>
      </section>

      <section className="mt-12">
        <h2 className={H2}>The idea in one picture</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          QoreChain asks every transaction for two signatures. Kannuki makes the second key at random on your
          device, so the 12 words never contain it.
        </p>
        <TwoKeysDiagram />
      </section>

      <section className="mt-12">
        <h2 className={H2}>Start here</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {START.map((t) => (
            <Tile key={t.title} {...t} />
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className={H2}>Use the wallet</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((t) => (
            <Tile key={t.title} {...t} />
          ))}
        </div>
      </section>

      <section className="mt-12 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div>
          <h2 className={H2}>Check it yourself</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {DEV.map((t) => (
              <Tile key={t.title} {...t} />
            ))}
          </div>
        </div>
        <div className="rounded-3xl border p-5">
          <p className="text-sm font-semibold">On QoreChain testnet</p>
          <dl className="mt-3 space-y-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Network</dt>
              <dd className="font-mono text-[13px]">qorechain-diana · EVM 9800</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Vault factory</dt>
              <dd>
                <a
                  href={net.explorerAddress(VAULT_FACTORY)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[13px] break-all text-link"
                >
                  {VAULT_FACTORY.slice(0, 10)}…{VAULT_FACTORY.slice(-8)}{' '}
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Source</dt>
              <dd>
                <a
                  href="https://github.com/Blockchain-Oracle/kannuki"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-link"
                >
                  github.com/Blockchain-Oracle/kannuki <ExternalLink className="size-3 shrink-0" />
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl bg-surface p-5">
        <span className="grid size-10 place-items-center rounded-full bg-background">
          <Bot className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Reading with an AI?</p>
          <p className="text-sm text-muted-foreground">
            The whole docs as one text file, an index, and every page as Markdown (add .md to its address).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/llms-full.txt"
            className="rounded-full bg-background px-4 py-2 font-mono text-[13px] hover:bg-surface-2"
          >
            /llms-full.txt
          </a>
          <a
            href="/llms.txt"
            className="rounded-full bg-background px-4 py-2 font-mono text-[13px] hover:bg-surface-2"
          >
            /llms.txt
          </a>
        </div>
      </section>
    </div>
  )
}
