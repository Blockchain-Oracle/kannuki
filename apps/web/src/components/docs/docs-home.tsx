import {
  ArrowRight,
  Bot,
  Boxes,
  ChevronRight,
  ExternalLink,
  type LucideIcon,
  Timer,
  Wallet,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { NETWORKS, VAULT_FACTORY } from '@/lib/chain/network'
import { TwoKeysDiagram } from './diagrams'

const net = NETWORKS.testnet

type L = [label: string, href: string]
const PATHS: { Icon: LucideIcon; title: string; line: string; links: L[]; more?: L[] }[] = [
  {
    Icon: Timer,
    title: 'Judging it',
    line: 'The shortest way to see the claim hold.',
    links: [
      ['Two minutes for judges', '/docs/judges'],
      ['Try to rob me', '/docs/features/try-to-rob-me'],
      ['On-chain evidence', '/docs/developers/evidence'],
      ['Contracts and audit', '/docs/developers/contracts'],
    ],
  },
  {
    Icon: Wallet,
    title: 'Using it',
    line: 'Make a wallet, then everything it does.',
    links: [
      ['Get started', '/docs/get-started'],
      ['Browser extension', '/docs/extension'],
    ],
    more: [
      ['Send and receive', '/docs/features/send-and-receive'],
      ['Swap and scan', '/docs/features/swap-and-scan'],
      ['Earn', '/docs/features/earn'],
      ['Daily allowance', '/docs/features/allowance'],
      ['Phone approval', '/docs/features/phone-approval'],
      ['Change lock', '/docs/features/change-lock'],
      ['Ask Kannuki', '/docs/features/ask-kannuki'],
      ['FAQ', '/docs/faq'],
    ],
  },
  {
    Icon: Boxes,
    title: 'Building on it',
    line: 'How it’s put together, and why it holds.',
    links: [
      ['How it works', '/docs/how-it-works'],
      ['Security model', '/docs/security-model'],
      ['Architecture', '/docs/developers/architecture'],
      ['Connect a site', '/docs/developers/connect'],
      ['Contracts and audit', '/docs/developers/contracts'],
    ],
  },
]

const H2 = 'text-[26px] leading-tight font-semibold tracking-[-0.03em]'

/** The docs' front page: the idea, then one card per kind of reader with that reader's pages. */
export function DocsHome() {
  return (
    <div className="not-prose pb-10">
      <section className="relative overflow-hidden rounded-[32px] bg-surface">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 -right-24 size-[520px] bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-60 blur-2xl"
        />
        <div className="relative grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
          <div className="p-7 sm:p-10">
            <p className="text-[13px] font-semibold tracking-[0.2em] text-link uppercase">Kannuki docs</p>
            <h1 className="mt-4 text-[38px] leading-[1.04] font-medium tracking-[-0.04em] sm:text-[48px]">
              A wallet a stolen seed phrase can’t empty
            </h1>
            <p className="mt-4 max-w-md text-[17px] leading-relaxed text-muted-foreground">
              How it works, how to use it, and how to check every claim on QoreChain.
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
          {/* The wallet itself, cropped by the card's corner. */}
          <div className="hidden self-end pt-10 lg:block" aria-hidden="true">
            {/* biome-ignore lint/performance/noImgElement: a static capture from /public */}
            <img
              src="/docs/shots/home-light.webp"
              alt=""
              className="w-[640px] max-w-none rounded-tl-[20px] border-t border-l shadow-[0_24px_60px_rgb(14_16_22/0.14)] dark:hidden"
            />
            {/* biome-ignore lint/performance/noImgElement: a static capture from /public */}
            <img
              src="/docs/shots/home-dark.webp"
              alt=""
              className="hidden w-[640px] max-w-none rounded-tl-[20px] border-t border-l dark:block"
            />
          </div>
        </div>
      </section>

      <section className="mt-10 grid gap-4 lg:grid-cols-3">
        {PATHS.map((p) => (
          <div key={p.title} className="rounded-3xl bg-surface p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background">
                <p.Icon className="size-5" />
              </span>
              <div>
                <h2 className="text-[19px] leading-tight font-semibold tracking-tight">{p.title}</h2>
                <p className="text-sm text-muted-foreground">{p.line}</p>
              </div>
            </div>
            <ul className="mt-4 divide-y rounded-2xl bg-background">
              {p.links.map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href as Route}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-[15px] font-medium hover:text-link"
                  >
                    {label} <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
            {p.more && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {p.more.map(([label, href]) => (
                  <li key={href}>
                    <Link
                      href={href as Route}
                      className="inline-flex rounded-full bg-background px-3 py-1.5 text-[13px] font-medium hover:text-link"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>

      <section className="mt-12">
        <h2 className={H2}>The idea in one picture</h2>
        <TwoKeysDiagram />
      </section>

      <section className="mt-2 grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border p-5">
          <p className="text-sm font-semibold">On QoreChain testnet</p>
          <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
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
                  className="inline-flex items-center gap-1 font-mono text-[13px] text-link"
                >
                  {VAULT_FACTORY.slice(0, 10)}…{VAULT_FACTORY.slice(-8)}{' '}
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              </dd>
            </div>
            <div className="sm:col-span-2">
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
        <div className="flex flex-col justify-between gap-4 rounded-3xl bg-surface p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background">
              <Bot className="size-5" />
            </span>
            <div>
              <p className="font-semibold">Reading with an AI?</p>
              <p className="text-sm text-muted-foreground">
                Everything as text. Any page as Markdown: add .md.
              </p>
            </div>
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
        </div>
      </section>
    </div>
  )
}
