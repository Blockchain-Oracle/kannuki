'use client'

/**
 * The hero's fan of real product cards on a soft glow: the live public wallet with its latest refused robbery in
 * front, the live QOR price behind it on one side and the review a person approves on the other. The front card and
 * the price are live reads; the review card shows the product's own review screen.
 */
import { ShieldCheck } from 'lucide-react'
import { GateMark } from '@/components/brand/gate-mark'
import { PriceChart } from '@/components/wallet/price-chart'
import { useFiat } from '@/lib/prefs'
import { usePrice } from '@/lib/queries'
import { Lock } from '@/lib/wallet/lock-name'
import { RefusalStage } from './refusal-stage'

const CARD =
  'rounded-[32px] bg-background p-6 text-foreground shadow-[0_24px_60px_rgb(14_16_22/0.14)] dark:ring-1 dark:ring-white/10'

export function PriceCard() {
  const price = usePrice()
  const fiat = useFiat()
  const pct = price.data?.qor?.changePct ?? null
  return (
    <div className={`w-[320px] ${CARD}`}>
      <div className="flex items-center gap-2 text-[15px] font-semibold">
        {/* biome-ignore lint/performance/noImgElement: small local logo */}
        <img src="/tokens/qor.png" alt="" width={28} height={28} className="size-7 rounded-full bg-white" />
        QoreChain
        <span className="ml-auto text-xs font-normal text-muted-foreground">MEXC</span>
      </div>
      <p className="mt-4 text-[34px] leading-none font-semibold tracking-tight tabular">
        {fiat.price(price.data?.qor?.usd)}
      </p>
      {pct !== null && (
        <p className={`mt-1.5 text-sm font-medium ${pct >= 0 ? 'text-success' : 'text-error'}`}>
          {pct >= 0 ? '+' : ''}
          {pct.toFixed(2)}% today
        </p>
      )}
      <div className="mt-4">
        <PriceChart />
      </div>
    </div>
  )
}

function ReviewCard() {
  return (
    <div className={`w-[320px] ${CARD}`}>
      <p className="text-center text-[15px] font-semibold">Review</p>
      <p className="mt-5 text-xs text-muted-foreground">Sending</p>
      <div className="mt-1 flex items-center justify-between">
        <span className="text-[34px] leading-none font-semibold tracking-tight">5 QOR</span>
        {/* biome-ignore lint/performance/noImgElement: small local logo */}
        <img src="/tokens/qor.png" alt="" width={40} height={40} className="size-10 rounded-full bg-white" />
      </div>
      <dl className="mt-5 divide-y rounded-2xl bg-surface text-sm">
        <div className="flex justify-between p-3.5">
          <dt className="text-muted-foreground">To</dt>
          <dd className="font-medium">Mama</dd>
        </div>
        <div className="flex justify-between p-3.5">
          <dt className="text-muted-foreground">Network fee</dt>
          <dd className="tabular">0.02 QOR</dd>
        </div>
        <div className="flex justify-between p-3.5">
          <dt className="text-muted-foreground">Arrives in</dt>
          <dd>about 2 seconds</dd>
        </div>
      </dl>
      <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
        Approved with both keys: your 12 words and your <Lock noun />.
      </p>
      <div className="mt-5 flex h-12 items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground">
        <GateMark className="size-4" /> Approve with <Lock />
      </div>
    </div>
  )
}

export function HeroStack() {
  return (
    <div className="relative mx-auto w-full max-w-[420px] lg:mx-0 lg:h-[660px] lg:w-[860px] lg:max-w-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-10 -top-10 -bottom-10 -z-10 bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-70 blur-2xl lg:inset-x-0 lg:left-[40px] lg:w-[720px]"
      />
      <div
        className="absolute top-[130px] left-0 hidden origin-bottom-right -rotate-[7deg] lg:block"
        aria-hidden="true"
        inert
      >
        <PriceCard />
      </div>
      <div
        className="absolute top-[110px] left-[530px] hidden origin-bottom-left rotate-[7deg] lg:block"
        aria-hidden="true"
        inert
      >
        <ReviewCard />
      </div>
      <div className="relative lg:absolute lg:top-0 lg:left-[200px] lg:w-[400px]">
        <RefusalStage />
      </div>
    </div>
  )
}
