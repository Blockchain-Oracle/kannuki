import { ArrowRight, ExternalLink, Puzzle } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/brand/gate-mark'
import { AskStage } from '@/components/landing/ask-stage'
import { Faq } from '@/components/landing/faq'
import { FeatureCards } from '@/components/landing/feature-cards'
import { HeroStack } from '@/components/landing/hero-stack'
import { LandingNav } from '@/components/landing/landing-nav'
import { LiveCounter, RefusedNumber } from '@/components/landing/live-counter'
import { ThemeToggle } from '@/components/landing/theme-toggle'
import { TwoKeys } from '@/components/landing/two-keys'
import { Qr } from '@/components/wallet/qr'
import { NETWORKS } from '@/lib/chain/network'

const REPO = 'https://github.com/Blockchain-Oracle/kannuki'
/** The account's first transaction: key two registered with proof of possession (testnet, from Kannuki's checks). */
const REGISTERED_TX = '2D704E59F6846C5B952AB6A82A247916D99EEE9D7A4CAA212E2CBD63A5061417'

const H2 = 'text-[36px] leading-[1.05] font-medium tracking-[-0.04em] sm:text-[52px]'
const EYEBROW = 'text-[13px] font-semibold tracking-[0.2em] text-link uppercase'
const LEAD = 'mt-5 text-[19px] leading-relaxed text-muted-foreground'
const WRAP = 'mx-auto w-full max-w-[1280px] px-5 sm:px-8'
const PILL =
  'inline-flex h-14 items-center gap-2 rounded-full px-7 text-[17px] font-semibold transition-transform active:scale-[0.98]'
const CARD = 'relative overflow-hidden rounded-[36px] bg-background p-8 sm:p-10'

function Glow({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-60 blur-2xl ${className}`}
    />
  )
}

export default function Landing() {
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-x-clip bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[900px] bg-[image:var(--frame-glow)] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="relative">
        <LandingNav />
      </div>
      <main className="flex-1">
        <section
          className={`${WRAP} grid items-center gap-14 pt-8 pb-10 lg:grid-cols-[440px_minmax(0,1fr)] lg:gap-6 lg:pt-14 lg:pb-20 xl:grid-cols-[560px_minmax(0,1fr)]`}
        >
          <div>
            <h1 className="text-[48px] leading-[1.02] font-medium tracking-[-0.045em] sm:text-[64px] lg:text-[60px] xl:text-[76px]">
              Your 12 words can leak. Your coins stay.
            </h1>
            <p className="mt-6 max-w-md text-[20px] leading-snug text-muted-foreground">
              A QoreChain wallet with a second key behind your Face ID. Phish the words and the chain still
              says no.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/app" className={`${PILL} bg-primary text-primary-foreground`}>
                Open wallet <ArrowRight className="size-5" />
              </Link>
              <Link href="/rob-me" className={`${PILL} border bg-background hover:bg-surface`}>
                Try to rob it
              </Link>
            </div>
            <div className="mt-8">
              <LiveCounter />
            </div>
          </div>
          <div className="lg:origin-top-left lg:scale-[0.8] xl:scale-100">
            <HeroStack />
          </div>
        </section>

        <FeatureCards />

        <section
          className={`${WRAP} grid items-center gap-14 py-16 lg:grid-cols-[minmax(0,460px)_1fr] lg:gap-24 lg:py-24`}
        >
          <div>
            <p className={EYEBROW}>Two keys</p>
            <h2 className={`mt-4 ${H2}`}>Phish the words. Get nothing.</h2>
            <p className={LEAD}>
              QoreChain asks for two signatures on every transaction. Most wallets make both from your 12
              words, so a leaked phrase takes everything. Kannuki makes the second key at random on your
              device and seals it behind your Face ID or fingerprint.
            </p>
            <Link
              href={'/docs/how-it-works' as Route}
              className="mt-6 inline-flex items-center gap-1.5 font-semibold text-link"
            >
              How it works <ArrowRight className="size-4" />
            </Link>
          </div>
          <TwoKeys />
        </section>

        <section className={`${WRAP} grid gap-5 py-10 lg:grid-cols-3`}>
          <div className={CARD}>
            <Glow className="-right-24 -bottom-32 size-[420px]" />
            <div className="relative flex items-start justify-between gap-6">
              <div>
                <h3 className="text-[30px] leading-tight font-medium tracking-[-0.03em]">
                  Take Kannuki with you
                </h3>
                <p className="mt-3 max-w-xs text-[17px] text-muted-foreground">
                  It runs in Safari and Chrome on your phone. Add it to your Home Screen and it opens like an
                  app.
                </p>
                <Link
                  href="/app"
                  className={`${PILL} mt-8 h-12 bg-primary px-6 text-[15px] text-primary-foreground`}
                >
                  Open on this device
                </Link>
              </div>
              <div className="hidden shrink-0 sm:block lg:hidden 2xl:block [&>div]:rounded-[28px]">
                <Qr value="https://kannuki.xyz/app" size={132} label="Open Kannuki on your phone" />
                <p className="mt-2 text-center text-xs text-muted-foreground">Scan with your phone</p>
              </div>
            </div>
          </div>
          <div className={CARD}>
            <Glow className="-right-24 -bottom-32 size-[420px]" />
            <div className="relative">
              <h3 className="text-[30px] leading-tight font-medium tracking-[-0.03em]">
                Kannuki in your browser
              </h3>
              <p className="mt-3 max-w-sm text-[17px] text-muted-foreground">
                The same wallet in Chrome’s toolbar and side panel. Install it in about a minute.
              </p>
              <Link
                href={'/docs/extension' as Route}
                className={`${PILL} mt-8 h-12 bg-primary px-6 text-[15px] text-primary-foreground`}
              >
                <Puzzle className="size-4" /> Get the extension
              </Link>
            </div>
          </div>
          <div className={CARD}>
            <Glow className="-right-24 -bottom-32 size-[420px]" />
            <div className="relative">
              <h3 className="text-[30px] leading-tight font-medium tracking-[-0.03em]">
                Two devices, if you want
              </h3>
              <p className="mt-3 max-w-sm text-[17px] text-muted-foreground">
                Move the second key to your phone. Your laptop prepares the payment; your phone shows it and
                approves with Face ID.
              </p>
              <Link
                href={'/docs/features/phone-approval' as Route}
                className={`${PILL} mt-8 h-12 bg-primary px-6 text-[15px] text-primary-foreground`}
              >
                How phone approval works
              </Link>
            </div>
          </div>
        </section>

        <section
          className={`${WRAP} grid items-center gap-14 py-16 lg:grid-cols-[1fr_minmax(0,460px)] lg:gap-24 lg:py-24`}
        >
          <div className="order-2 lg:order-1">
            <AskStage />
          </div>
          <div className="order-1 lg:order-2">
            <p className={EYEBROW}>Ask Kannuki</p>
            <h2 className={`mt-4 ${H2}`}>Say it. It fills the screen. You approve.</h2>
            <p className={LEAD}>
              Type or speak in English, French, Turkish or Pidgin. Kannuki opens the right screen with
              everything filled in. It never signs for you.
            </p>
            <Link
              href={'/docs/features/ask-kannuki' as Route}
              className="mt-6 inline-flex items-center gap-1.5 font-semibold text-link"
            >
              How Ask Kannuki works <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>

        <section className={`${WRAP} grid gap-5 py-10 md:grid-cols-3`}>
          <Link
            href="/rob-me"
            className={`${CARD} transition-shadow hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)]`}
          >
            <RefusedNumber className="text-[88px] leading-none font-semibold tracking-[-0.05em] tabular" />
            <p className={`mt-1 ${EYEBROW}`}>Robberies refused</p>
            <p className="mt-10 text-[21px] font-medium tracking-tight">The words are public</p>
            <p className="mt-2 text-[17px] text-muted-foreground">
              Every attempt was signed with the wallet’s real 12 words. QoreChain refused each one.
            </p>
          </Link>
          <a
            href={NETWORKS.testnet.explorerTx(REGISTERED_TX)}
            target="_blank"
            rel="noreferrer"
            className={`${CARD} transition-shadow hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)]`}
          >
            <p className="text-[88px] leading-none font-semibold tracking-[-0.05em]">2</p>
            <p className={`mt-1 ${EYEBROW}`}>Signatures, every time</p>
            <p className="mt-10 text-[21px] font-medium tracking-tight">Checked by the chain</p>
            <p className="mt-2 text-[17px] text-muted-foreground">
              A classical signature and an ML-DSA-87 one. The second key is registered on chain first.
            </p>
            <p className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-link">
              See a registration <ExternalLink className="size-3.5" />
            </p>
          </a>
          <a
            href={`${REPO}/blob/main/docs/AUDIT.md`}
            target="_blank"
            rel="noreferrer"
            className={`${CARD} transition-shadow hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)]`}
          >
            {/* biome-ignore lint/performance/noImgElement: local logo */}
            <img src="/tokens/qor.png" alt="" width={88} height={88} className="size-[88px] rounded-full" />
            <p className={`mt-1 pt-0.5 ${EYEBROW}`}>Built on QoreChain</p>
            <p className="mt-10 text-[21px] font-medium tracking-tight">Open source, audited twice</p>
            <p className="mt-2 text-[17px] text-muted-foreground">
              MIT licence. The savings vault went through QoreChain’s own QCAI audit in two stages.
            </p>
            <p className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-link">
              Read the audit <ExternalLink className="size-3.5" />
            </p>
          </a>
        </section>

        <section
          className={`${WRAP} grid gap-10 py-16 lg:grid-cols-[minmax(0,420px)_1fr] lg:gap-24 lg:py-24`}
        >
          <div>
            <h2 className={H2}>Questions people ask</h2>
            <Link
              href={'/docs/faq' as Route}
              className={`${PILL} mt-8 h-12 bg-primary px-6 text-[15px] text-primary-foreground`}
            >
              More answers <ArrowRight className="size-4" />
            </Link>
          </div>
          <Faq />
        </section>

        <section className={`${WRAP} pb-20`}>
          <div className={`${CARD} text-center sm:p-16`}>
            <Glow className="-bottom-40 left-1/2 size-[640px] -translate-x-1/2" />
            <div className="relative">
              <h2 className={`mx-auto max-w-2xl ${H2}`}>One Face ID. About ten seconds.</h2>
              <p className="mx-auto mt-4 max-w-md text-[19px] text-muted-foreground">
                Make a wallet on QoreChain testnet. Then try to rob it yourself.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/app" className={`${PILL} bg-primary text-primary-foreground`}>
                  Open wallet <ArrowRight className="size-5" />
                </Link>
                <Link href={'/demo' as Route} className={`${PILL} border bg-background hover:bg-surface`}>
                  Watch the demo
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className={`${WRAP} pb-10`}>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 border-t pt-8">
          <Logo />
          <nav
            aria-label="Footer"
            className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-muted-foreground"
          >
            <Link href="/app" className="hover:text-foreground">
              Wallet
            </Link>
            <Link href="/rob-me" className="hover:text-foreground">
              Try to rob it
            </Link>
            <Link href={'/demo' as Route} className="hover:text-foreground">
              Demo
            </Link>
            <Link href={'/docs' as Route} className="hover:text-foreground">
              Docs
            </Link>
            <Link href={'/docs/judges' as Route} className="hover:text-foreground">
              For judges
            </Link>
            <a href={REPO} target="_blank" rel="noreferrer" className="hover:text-foreground">
              GitHub
            </a>
          </nav>
          <ThemeToggle />
        </div>
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
          <img src="/tokens/qor.png" alt="" width={16} height={16} className="size-4 rounded-full" />
          Built on QoreChain · MIT licence
        </p>
      </footer>
    </div>
  )
}
