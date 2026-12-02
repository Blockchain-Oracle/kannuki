import { ArrowRight } from 'lucide-react'
import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { BrandMark } from '@/components/brand/brand-mark'
import { Code } from '@/components/code'
import { LandingNav } from '@/components/landing/landing-nav'
import { ConnectDemo } from '@/features/connect/connect-demo'

export const metadata: Metadata = {
  title: 'Connect an app',
  description:
    'A live app using Kannuki’s extension: it finds the wallet, connects, signs in with both keys, pays, sends a multi-step QoreChain transaction and calls a contract from ordinary EVM code.',
}

const WINDOWS = [
  { shot: 'ext-approve-connect', title: 'Connect', line: 'Which site, which account, and what it will see.' },
  {
    shot: 'ext-approve-tx',
    title: 'Transaction request',
    line: 'Each step in plain words, decoded by the wallet.',
  },
  {
    shot: 'ext-approve-call',
    title: 'Contract call',
    line: 'What the call does, and that no EVM window opens.',
  },
  { shot: 'ext-approve-sign', title: 'Sign in', line: 'The exact text both keys will sign.' },
]

const FIND = `// Find Kannuki the way you find any wallet (EIP-6963).
window.addEventListener('eip6963:announceProvider', (e) => {
  if (e.detail.info.rdns === 'xyz.kannuki') use(e.detail.provider)
})
window.dispatchEvent(new Event('eip6963:requestProvider'))

// Or use it directly.
const account = await window.kannuki.request({ method: 'kannuki_connect' })`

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
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-5 pt-6 pb-20 sm:px-8">
        <p className="text-[13px] font-semibold tracking-[0.2em] text-link uppercase">For apps</p>
        <h1 className="mt-4 max-w-3xl text-[40px] leading-[1.04] font-medium tracking-[-0.04em] sm:text-[60px]">
          Any app can use Kannuki
        </h1>
        <p className="mt-4 max-w-2xl text-[19px] leading-relaxed text-muted-foreground">
          This page is an app like any other. It finds the wallets in your browser, connects to Kannuki and
          asks it to sign. You approve each request in the extension’s own window, and a stolen seed phrase
          still gets nothing.
        </p>
        <div className="mt-10">
          <ConnectDemo />
        </div>

        {/* What the person sees for each request: the extension's own windows, as they are. */}
        <section className="mt-16">
          <h2 className="text-[32px] leading-tight font-medium tracking-[-0.03em] sm:text-[40px]">
            What you approve
          </h2>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WINDOWS.map((w) => (
              <li key={w.shot}>
                <div className="overflow-hidden rounded-[28px] bg-background dark:ring-1 dark:ring-white/10">
                  {/* biome-ignore lint/performance/noImgElement: a static capture of the extension's window */}
                  <img
                    src={`/docs/shots/${w.shot}-light.webp`}
                    alt=""
                    loading="lazy"
                    className="w-full dark:hidden"
                  />
                  {/* biome-ignore lint/performance/noImgElement: a static capture of the extension's window */}
                  <img
                    src={`/docs/shots/${w.shot}-dark.webp`}
                    alt=""
                    loading="lazy"
                    className="hidden w-full dark:block"
                  />
                </div>
                <p className="mt-4 px-1 text-[19px] font-medium tracking-tight">{w.title}</p>
                <p className="px-1 text-[15px] text-muted-foreground">{w.line}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div className="rounded-[32px] bg-background p-6 sm:p-8 dark:ring-1 dark:ring-white/10">
            <h2 className="text-[22px] leading-tight font-medium tracking-tight">Add it to your app</h2>
            <p className="mt-1.5 mb-4 text-[15px] text-muted-foreground">
              No package to install. Two ways to find it.
            </p>
            <Code code={FIND} title="find-kannuki.ts" />
          </div>
          <div className="rounded-[32px] bg-background p-6 sm:p-8 dark:ring-1 dark:ring-white/10">
            <h2 className="text-[22px] leading-tight font-medium tracking-tight">
              What an app can and can’t do
            </h2>
            <ul className="mt-4 space-y-2.5 text-[15px] text-muted-foreground">
              <li>It sees an address only after you connect, and you can disconnect it any time.</li>
              <li>
                Every signature and transaction is asked for one at a time, with the site’s address shown.
              </li>
              <li>
                It can ask for payments, swaps, staking and contract calls. Nothing about your keys, ever.
              </li>
              <li>It never gets a key. A signed message can’t be reused on another site.</li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Link
                href={'/docs/developers/connect' as Route}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground"
              >
                Read the reference <ArrowRight className="size-4" />
              </Link>
              <Link
                href={'/docs/extension' as Route}
                className="inline-flex h-12 items-center gap-2 rounded-full border px-6 text-[15px] font-semibold"
              >
                <BrandMark name="chrome" className="size-4" /> Get the extension
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
