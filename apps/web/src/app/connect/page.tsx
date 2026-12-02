import { ArrowRight, Check, X } from 'lucide-react'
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

const CAN: [boolean, string][] = [
  [true, 'See your address, once you connect. You can disconnect it any time.'],
  [true, 'Ask for a sign-in, a payment, a swap, staking or a contract call, one at a time.'],
  [false, 'Touch your keys, your allowance or your EVM window. Ever.'],
  [false, 'Hold a key, or reuse a signed message on another site.'],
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
          This page is an ordinary app. It finds Kannuki in your browser and asks it to sign; you approve each
          request in the extension’s own window.
        </p>
        <div className="mt-10">
          <ConnectDemo />
        </div>

        {/* What the person sees for each request: the extension's own windows, as they are. */}
        <section className="mt-16">
          <h2 className="text-[32px] leading-tight font-medium tracking-[-0.03em] sm:text-[40px]">
            What you approve
          </h2>
          {/* A swipeable row on a phone, a grid from a tablet up. */}
          <ul className="-mx-5 mt-8 flex snap-x gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
            {WINDOWS.map((w) => (
              <li key={w.shot} className="w-[250px] shrink-0 snap-start sm:w-auto">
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

        <section className="mt-16 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div className="min-w-0 rounded-[32px] bg-background p-6 sm:p-8 dark:ring-1 dark:ring-white/10">
            <h2 className="text-[22px] leading-tight font-medium tracking-tight">Add it to your app</h2>
            <p className="mt-1.5 mb-4 text-[15px] text-muted-foreground">
              No package to install. Two ways to find it.
            </p>
            <Code code={FIND} title="find-kannuki.ts" />
          </div>
          <div className="min-w-0 rounded-[32px] bg-background p-6 sm:p-8 dark:ring-1 dark:ring-white/10">
            <h2 className="text-[22px] leading-tight font-medium tracking-tight">
              What an app can and can’t do
            </h2>
            <ul className="mt-4 space-y-2.5 text-[15px]">
              {CAN.map(([can, line]) => (
                <li key={line} className="flex items-start gap-2.5">
                  {can ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  ) : (
                    <X className="mt-0.5 size-4 shrink-0 text-error" />
                  )}
                  <span className="text-muted-foreground">{line}</span>
                </li>
              ))}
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
