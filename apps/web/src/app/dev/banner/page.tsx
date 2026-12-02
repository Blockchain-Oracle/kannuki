import { Globe } from 'lucide-react'
import type { Metadata } from 'next'
import { BrandMark } from '@/components/brand/brand-mark'
import { Logo } from '@/components/brand/gate-mark'
import { PriceCard } from '@/components/landing/hero-stack'
import { RefusalStage } from '@/components/landing/refusal-stage'

export const metadata: Metadata = { title: 'Banner', robots: { index: false } }

const CHIP =
  'inline-flex h-11 items-center gap-2 rounded-full bg-background px-4 text-[15px] font-semibold shadow-[0_1px_2px_rgb(14_16_22/0.06)] dark:ring-1 dark:ring-white/10'

/**
 * The README banner and the project cover, as a page: the product's lines beside the live public wallet, the live
 * price and the extension's own approval window. `context/docs/banner.mjs` photographs it from production at
 * 1440 × 720 (banner) and 1440 × 810 (cover), in both themes. Lines: context/brand/lines.md.
 */
export default function Banner() {
  return (
    <div className="relative isolate flex h-screen w-screen items-center overflow-hidden bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[image:var(--frame-glow)]"
      />
      <div className="mx-auto grid w-full max-w-[1376px] grid-cols-[560px_minmax(0,1fr)] items-center gap-6 pl-16">
        <div>
          <Logo size="lg" />
          <p className="mt-10 text-[17px] font-semibold text-link">
            Your 12 words can leak. Your coins stay.
          </p>
          <h1 className="mt-4 text-[56px] leading-[1.06] font-medium tracking-[-0.04em] whitespace-nowrap">
            The QoreChain wallet
            <br />a stolen seed phrase
            <br />
            can’t empty.
          </h1>
          <p className="mt-6 max-w-[31rem] text-[21px] leading-8 text-muted-foreground">
            A post-quantum second key, locked behind your Face ID and never in your 12 words.
          </p>
          <ul className="mt-9 flex gap-2.5">
            <li className={CHIP}>
              <Globe className="size-4" /> Web
            </li>
            <li className={CHIP}>
              <BrandMark name="android" className="size-4" /> Android app
            </li>
            <li className={CHIP}>
              <BrandMark name="chrome" className="size-4" /> Chrome extension
            </li>
          </ul>
        </div>
        {/* The fan: the extension asking for a site, the live public wallet with its latest refusal, the live price. */}
        <div className="relative h-[640px] w-[860px]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-[60px] -z-10 w-[720px] bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-70 blur-2xl"
          />
          <div className="absolute top-[84px] left-0 w-[290px] origin-bottom-right -rotate-[6deg] overflow-hidden rounded-[28px] bg-background shadow-[0_24px_60px_rgb(14_16_22/0.14)] dark:ring-1 dark:ring-white/10">
            {/* biome-ignore lint/performance/noImgElement: a static capture of the extension's approval window */}
            <img src="/docs/shots/ext-approve-connect-light.webp" alt="" className="w-full dark:hidden" />
            {/* biome-ignore lint/performance/noImgElement: a static capture of the extension's approval window */}
            <img
              src="/docs/shots/ext-approve-connect-dark.webp"
              alt=""
              className="hidden w-full dark:block"
            />
          </div>
          <div className="absolute top-[140px] left-[610px] origin-bottom-left rotate-[7deg]">
            <PriceCard />
          </div>
          <div className="absolute top-[10px] left-[262px] w-[400px]">
            <RefusalStage />
          </div>
        </div>
      </div>
    </div>
  )
}
