import { ArrowRight, Code2, ExternalLink, KeyRound, ShieldX } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { BrandMark } from '@/components/brand/brand-mark'
import { Faq } from '@/components/landing/faq'
import { FeatureCards } from '@/components/landing/feature-cards'
import { HeroStack } from '@/components/landing/hero-stack'
import { LandingNav } from '@/components/landing/landing-nav'
import { LiveCounter, RefusedNumber } from '@/components/landing/live-counter'
import { RotatingLine } from '@/components/landing/rotating-word'
import { Scenes } from '@/components/landing/scenes'
import { NETWORKS } from '@/lib/chain/network'
import { Lock } from '@/lib/wallet/lock-name'

const REPO = 'https://github.com/Blockchain-Oracle/kannuki'
/** The account's first transaction: key two registered with proof of possession (testnet, from Kannuki's checks). */
const REGISTERED_TX = '2D704E59F6846C5B952AB6A82A247916D99EEE9D7A4CAA212E2CBD63A5061417'

const H2 = 'text-[36px] leading-[1.08] font-medium tracking-[-0.04em] text-balance sm:text-[52px]'
const H3 = 'text-[28px] leading-tight font-medium tracking-[-0.03em]'
const EYEBROW = 'text-[13px] font-semibold tracking-[0.2em] text-link uppercase'
const WRAP = 'mx-auto w-full max-w-[1280px] px-5 sm:px-8'
const PILL =
  'inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-semibold whitespace-nowrap transition-transform active:scale-[0.98]'
const CARD = 'relative overflow-hidden rounded-[36px] bg-background dark:ring-1 dark:ring-white/10'
const CHIP = 'grid size-9 place-items-center rounded-full bg-link-muted text-link'

function Glow({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-60 blur-2xl ${className}`}
    />
  )
}

function OpenWallet({ className = '' }: { className?: string }) {
  return (
    <Link href="/app" className={`${PILL} bg-primary text-primary-foreground ${className}`}>
      Open wallet <ArrowRight className="size-4" />
    </Link>
  )
}

function GetExtension({ solid = false, className = '' }: { solid?: boolean; className?: string }) {
  return (
    <Link
      href={'/docs/extension' as Route}
      className={`${PILL} ${solid ? 'bg-primary text-primary-foreground' : 'border bg-background hover:bg-surface'} ${className}`}
    >
      <BrandMark name="chrome" className="size-4" /> Get extension
    </Link>
  )
}

/** A capture of the real product, in the reader's theme. */
function Shot({ name, className }: { name: string; className?: string }) {
  return (
    <>
      {/* biome-ignore lint/performance/noImgElement: a static capture from /public */}
      <img src={`/docs/shots/${name}-light.webp`} alt="" className={`${className} dark:hidden`} />
      {/* biome-ignore lint/performance/noImgElement: a static capture from /public */}
      <img src={`/docs/shots/${name}-dark.webp`} alt="" className={`${className} hidden dark:block`} />
    </>
  )
}

/** Faint columns of the product's own words down the closing card's edges. */
function WordColumns({ side }: { side: 'left' | 'right' }) {
  const words = 'A STOLEN SEED PHRASE CAN’T EMPTY IT · SEND · SWAP · STAKE · SAVE · TWO KEYS · OPEN SOURCE · '
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-y-0 hidden gap-3 overflow-hidden font-mono text-[9px] leading-none tracking-[0.35em] text-foreground/20 select-none [mask-image:linear-gradient(to_bottom,transparent,black_18%,black_82%,transparent)] md:flex ${side === 'left' ? 'left-8' : 'right-8'}`}
    >
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className="whitespace-nowrap [writing-mode:vertical-rl]"
          style={{ marginTop: `${-i * 41}px` }}
        >
          {words.repeat(3)}
        </span>
      ))}
    </div>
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
        {/* Hero: words left, the live cards right; centred with the cards beneath on a phone. */}
        <section
          className={`${WRAP} grid items-center gap-12 pt-6 pb-10 lg:grid-cols-[440px_minmax(0,1fr)] lg:gap-6 lg:pt-12 lg:pb-16 xl:grid-cols-[560px_minmax(0,1fr)] 2xl:grid-cols-[600px_minmax(0,1fr)]`}
        >
          <div className="text-center lg:text-left">
            {/* The feeling, small; the last words change. */}
            <p className="flex items-center justify-center gap-[0.3em] text-[15px] leading-6 font-semibold text-link lg:justify-start">
              <span className="whitespace-nowrap">Your 12 words can leak. Your</span>
              <RotatingLine lines={['coins stay.', 'tokens stay.', 'savings stay.', 'rewards stay.']} />
            </p>
            {/* What it is, in one line a stranger can repeat. */}
            <h1 className="mt-4 text-[40px] leading-[1.08] font-medium tracking-[-0.04em] text-balance sm:text-[56px] lg:text-[44px] xl:text-[56px] 2xl:text-[60px]">
              The QoreChain wallet <br className="hidden lg:block" />a stolen seed phrase{' '}
              <br className="hidden lg:block" />
              can’t empty.
            </h1>
            {/* The phone form of the same line (context/brand/lines.md): two lines there instead of four. */}
            <p className="mx-auto mt-4 max-w-[22rem] text-[18px] leading-7 text-muted-foreground sm:hidden">
              A post-quantum second key behind your <Lock noun />, never in your 12 words.
            </p>
            <p className="mx-auto mt-5 hidden max-w-[30rem] text-[20px] leading-8 text-muted-foreground sm:block lg:mx-0">
              A post-quantum second key, locked behind your <Lock noun /> and never in your 12 words.
              QoreChain itself refuses the words alone.
            </p>
            <div className="mt-8 hidden flex-wrap gap-2.5 sm:flex sm:justify-center lg:justify-start">
              <OpenWallet />
              <GetExtension />
            </div>
            <div className="mt-7">
              <LiveCounter />
            </div>
          </div>
          <div className="lg:origin-top-left lg:scale-[0.8] xl:scale-100">
            <HeroStack />
          </div>
        </section>

        <Scenes />

        <FeatureCards />

        {/* Where it runs: the phone and Chrome, each with the real thing peeking out of its card. */}
        <section className={`${WRAP} grid gap-5 py-10 md:grid-cols-2`}>
          <div className={`${CARD} flex min-h-[430px] flex-col px-8 pt-9 sm:px-10 sm:pt-10`}>
            <Glow className="-bottom-40 left-1/2 size-[620px] -translate-x-1/2 opacity-90" />
            <div className="relative">
              <h3 className={H3}>On your phone</h3>
              <p className="mt-2 text-[17px] text-muted-foreground">
                An Android app, or straight from Safari and Chrome. The same wallet either way.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <OpenWallet />
                <Link
                  href={'/docs/android' as Route}
                  className={`${PILL} border bg-background hover:bg-surface`}
                >
                  <BrandMark name="android" className="size-4" /> Get the Android app
                </Link>
              </div>
            </div>
            {/* The phone is the picture: big, on its glow, the wallet's own Home in it. */}
            <div className="relative mx-auto mt-10 h-[380px] w-[300px] overflow-hidden rounded-t-[46px] border-[10px] border-b-0 border-foreground bg-background shadow-[0_30px_80px_rgb(14_16_22/0.22)]">
              <Shot name="home-phone" className="w-full" />
            </div>
          </div>
          <div className={`${CARD} flex min-h-[430px] flex-col px-8 pt-9 sm:px-10 sm:pt-10`}>
            <Glow className="-right-24 -bottom-40 size-[520px]" />
            <div className="relative">
              <h3 className={H3}>In Chrome’s toolbar</h3>
              <p className="mt-2 text-[17px] text-muted-foreground">
                A popup, the side panel or a full tab. Apps find it in their wallet list and ask it to sign.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
                <GetExtension solid />
                <Link
                  href={'/connect' as Route}
                  className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-link"
                >
                  See an app use it <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
            <div className="relative mt-10 ml-auto h-[380px] w-full max-w-[460px] overflow-hidden rounded-t-[20px] border border-b-0 bg-surface shadow-[0_30px_80px_rgb(14_16_22/0.14)]">
              <div className="flex h-11 items-center gap-2 border-b px-4">
                <span className="size-2.5 rounded-full bg-surface-2" />
                <span className="size-2.5 rounded-full bg-surface-2" />
                <span className="size-2.5 rounded-full bg-surface-2" />
                <span className="ml-2 h-6 flex-1 rounded-full bg-background" />
                {/* biome-ignore lint/performance/noImgElement: the extension's own icon */}
                <img src="/icon-128.png" alt="" className="size-6 rounded-md" />
              </div>
              <Shot
                name="ext-popup-home"
                className="mt-2 mr-3 ml-auto w-[270px] rounded-xl shadow-[0_18px_50px_rgb(14_16_22/0.18)]"
              />
            </div>
          </div>
        </section>

        {/* Three facts, each one checkable. */}
        <section className={`${WRAP} grid gap-5 py-10 md:grid-cols-3`}>
          <Link
            href="/rob-me"
            className={`${CARD} p-8 transition-shadow hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)] sm:p-10`}
          >
            <span className={CHIP}>
              <ShieldX className="size-4" />
            </span>
            <p className="mt-8 flex h-[88px] items-end text-[88px] leading-none font-semibold tracking-[-0.05em]">
              <RefusedNumber className="tabular [line-height:1]" />
            </p>
            <p className={`mt-1 ${EYEBROW}`}>Robberies refused</p>
            <p className="mt-9 text-[21px] font-medium tracking-tight">The words are public</p>
            <p className="mt-2 text-[17px] text-muted-foreground">
              Every attempt was signed with the wallet’s real 12 words. QoreChain refused each one.
            </p>
            <p className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-link">
              Try it yourself <ArrowRight className="size-3.5" />
            </p>
          </Link>
          <a
            href={NETWORKS.testnet.explorerTx(REGISTERED_TX)}
            target="_blank"
            rel="noreferrer"
            className={`${CARD} p-8 transition-shadow hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)] sm:p-10`}
          >
            <span className={CHIP}>
              <KeyRound className="size-4" />
            </span>
            <p className="mt-8 flex h-[88px] items-end text-[88px] leading-none font-semibold tracking-[-0.05em]">
              2
            </p>
            <p className={`mt-1 ${EYEBROW}`}>Signatures, every time</p>
            <p className="mt-9 text-[21px] font-medium tracking-tight">Checked by the chain</p>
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
            className={`${CARD} p-8 transition-shadow hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)] sm:p-10`}
          >
            <span className={CHIP}>
              <Code2 className="size-4" />
            </span>
            {/* biome-ignore lint/performance/noImgElement: local logo */}
            <img
              src="/tokens/qor.png"
              alt=""
              width={88}
              height={88}
              className="mt-8 size-[88px] rounded-full"
            />
            <p className={`mt-1 pt-0.5 ${EYEBROW}`}>Built on QoreChain</p>
            <p className="mt-9 text-[21px] font-medium tracking-tight">Open source, audited twice</p>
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
            <Link href={'/docs/faq' as Route} className={`${PILL} mt-7 bg-primary text-primary-foreground`}>
              More answers <ArrowRight className="size-4" />
            </Link>
          </div>
          <Faq />
        </section>

        {/* The close: one card, the mark, every way in. */}
        <section className={`${WRAP} pb-8`}>
          <div className={`${CARD} px-6 py-16 text-center sm:py-24`}>
            <WordColumns side="left" />
            <WordColumns side="right" />
            <div className="relative">
              {/* biome-ignore lint/performance/noImgElement: the product's own icon */}
              <img src="/icon-512.png" alt="" className="mx-auto size-[72px] rounded-[18px]" />
              <h2 className="mt-6 text-[40px] leading-none font-medium tracking-[-0.04em]">Get Kannuki</h2>
              <p className="mt-3 text-[17px] text-muted-foreground">
                In your browser, as an Android app, or in Chrome’s toolbar.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
                <OpenWallet />
                <GetExtension solid />
                <Link href="/rob-me" className={`${PILL} bg-primary text-primary-foreground`}>
                  <ShieldX className="size-4" /> Try to rob it
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer
        className={`${WRAP} flex flex-col gap-6 pt-4 pb-10 text-[13px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between`}
      >
        <p className="order-2 sm:order-1">© 2026 Kannuki · MIT · Built on QoreChain</p>
        <nav
          aria-label="Footer"
          className="order-1 grid grid-cols-2 gap-x-8 gap-y-3 sm:order-2 sm:flex sm:items-center sm:gap-x-5"
        >
          <Link href={'/docs' as Route} className="hover:text-foreground">
            Docs
          </Link>
          <Link href={'/demo' as Route} className="hover:text-foreground">
            Demo
          </Link>
          <Link href={'/docs/extension' as Route} className="hover:text-foreground">
            Extension
          </Link>
          <Link href={'/docs/android' as Route} className="hover:text-foreground">
            Android app
          </Link>
          <Link href={'/connect' as Route} className="hover:text-foreground">
            For apps
          </Link>
          <Link href="/rob-me" className="hover:text-foreground">
            Try to rob it
          </Link>
          <Link href={'/docs/judges' as Route} className="hover:text-foreground">
            For judges
          </Link>
          <a href={REPO} target="_blank" rel="noreferrer" className="hover:text-foreground">
            GitHub
          </a>
        </nav>
      </footer>
    </div>
  )
}
