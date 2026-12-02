'use client'

/**
 * "See what you can do": each card shows the real piece of the product, not an icon. The swap quote and the staking
 * bonus are read live from QoreChain testnet; the rest show the product's own screens.
 */
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Clock,
  type LucideIcon,
  Pause,
  PiggyBank,
  Play,
  ScanLine,
  Smartphone,
  Sprout,
  Wallet,
  X,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Qr } from '@/components/wallet/qr'
import { FEST_TOKENS, NETWORKS } from '@/lib/chain/network'
import { quoteExactIn } from '@/lib/chain/reads'
import { tierApr } from '@/lib/chain/staking'
import { listPools } from '@/lib/chain/swap'
import { formatAmount } from '@/lib/format'

const net = NETWORKS.testnet
const FUSD = `erc20:${FEST_TOKENS[0].address}`

function Frame({
  children,
  label,
  line,
  href,
  Icon,
}: {
  children: React.ReactNode
  label: string
  line: string
  href: string
  Icon: LucideIcon
}) {
  return (
    <Link href={href as Route} title={line} className="group w-[300px] shrink-0 snap-start sm:w-[400px]">
      <div className="flex h-[360px] flex-col justify-center rounded-[36px] bg-background p-6 transition-shadow dark:ring-1 dark:ring-white/10 group-hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)] sm:p-9">
        {children}
      </div>
      <p className="mt-5 flex items-center gap-3 px-2 text-[20px] font-medium tracking-tight">
        <span className="grid size-10 place-items-center rounded-full bg-link-muted text-link">
          <Icon className="size-5" />
        </span>
        {label}
      </p>
    </Link>
  )
}

function TokenPill({ src, symbol }: { src: string; symbol: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-background py-1 pr-3 pl-1 text-sm font-semibold">
      {/* biome-ignore lint/performance/noImgElement: small local logo */}
      <img src={src} alt="" width={24} height={24} className="size-6 rounded-full bg-white" />
      {symbol}
    </span>
  )
}

const BIG = 'text-[32px] leading-none font-semibold tracking-[-0.03em] tabular sm:text-[40px]'

function SwapCard() {
  const q = useQuery({
    queryKey: ['landing-quote'],
    queryFn: async () => {
      const pools = await listPools(net)
      const pool = pools.find((p) => [p.a, p.b].includes('uqor') && [p.a, p.b].includes(FUSD))
      if (!pool) return null
      const quote = await quoteExactIn(net, pool.id, 'uqor', 1_000_000n)
      return { out: quote.amountOut, pool: pool.id }
    },
    refetchInterval: 30_000,
  })
  return (
    <Frame
      Icon={ArrowLeftRight}
      label="Swap"
      line="On QoreChain’s own pools. The rate and the least you’ll get come first."
      href="/docs/features/swap-and-scan"
    >
      <div className="rounded-3xl bg-surface p-5">
        <p className="text-sm text-muted-foreground">You pay</p>
        <div className="mt-2 flex items-center justify-between">
          <span className={BIG}>1</span>
          <TokenPill src="/tokens/qor.png" symbol="QOR" />
        </div>
      </div>
      <div className="relative z-10 mx-auto -my-3.5 grid size-10 place-items-center rounded-full bg-background shadow-[0_2px_8px_rgb(14_16_22/0.12)]">
        <ArrowDown className="size-4" />
      </div>
      <div className="rounded-3xl bg-surface p-5">
        <p className="text-sm text-muted-foreground">You get, right now</p>
        <div className="mt-2 flex items-center justify-between">
          <span className={BIG}>{q.data ? formatAmount(q.data.out, FEST_TOKENS[0].decimals, 4) : '…'}</span>
          <TokenPill src="/tokens/fusd.svg" symbol="fUSD" />
        </div>
      </div>
    </Frame>
  )
}

function StakeCard() {
  const q = useQuery({ queryKey: ['landing-apr'], queryFn: () => tierApr(net), staleTime: 5 * 60_000 })
  const tiers = q.data?.tiers ?? []
  return (
    <Frame
      Icon={Sprout}
      label="Stake and lock"
      line="Pick a validator. Lock for 3, 6 or 12 months for the chain’s bonus."
      href="/docs/features/earn"
    >
      <p className="text-sm text-muted-foreground">Bonus for locking, read from the chain</p>
      <ul className="mt-4 space-y-2">
        {(tiers.length
          ? tiers
          : [
              { months: 3, bonusBps: 150 },
              { months: 6, bonusBps: 300 },
              { months: 12, bonusBps: 500 },
            ]
        ).map((t, i) => (
          <li
            key={t.months}
            className={`flex items-center justify-between rounded-2xl px-5 py-4 ${i === 2 ? 'bg-foreground text-background' : 'bg-surface'}`}
          >
            <span className="font-medium">{t.months} months</span>
            <span className="text-[22px] leading-none font-semibold tabular">
              +{(t.bonusBps / 100).toFixed(1)}%
            </span>
          </li>
        ))}
      </ul>
    </Frame>
  )
}

function VaultCard() {
  return (
    <Frame
      Icon={PiggyBank}
      label="Savings vault"
      line="Small withdrawals are instant. Big ones wait 24 hours, and you can cancel."
      href="/docs/features/earn"
    >
      <p className="text-sm text-muted-foreground">Withdrawal waiting</p>
      <p className={`mt-2 ${BIG}`}>250 QOR</p>
      <p className="mt-4 flex items-center gap-2 text-[15px] font-medium text-warning">
        <Clock className="size-4" /> 23h 41m left
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
        <div className="h-full w-[6%] rounded-full bg-warning" />
      </div>
      <div className="mt-6 flex items-center gap-2">
        <span className="rounded-full bg-error-muted px-5 py-2.5 text-sm font-semibold text-error">
          Cancel
        </span>
        <span className="text-sm text-muted-foreground">Checked on chain by pqcVerify</span>
      </div>
    </Frame>
  )
}

function AllowanceCard() {
  return (
    <Frame
      Icon={Wallet}
      label="Daily allowance"
      line="Small payments with no Face ID. QoreChain itself holds the limit."
      href="/docs/features/allowance"
    >
      <p className="text-sm text-muted-foreground">Left today</p>
      <p className={`mt-2 ${BIG}`}>3.5 QOR</p>
      <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-surface">
        <div className="h-full w-[30%] rounded-full bg-foreground" />
      </div>
      <p className="mt-3 text-[15px] text-muted-foreground">1.5 spent of 5 QOR · up to 1 QOR a payment</p>
    </Frame>
  )
}

function PhoneCard() {
  return (
    <Frame
      Icon={Smartphone}
      label="Phone approval"
      line="Keep the second key on your phone. The laptop prepares; the phone decides."
      href="/docs/features/phone-approval"
    >
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Smartphone className="size-4" /> Your laptop is asking
      </p>
      <p className="mt-3 text-[24px] leading-tight font-semibold tracking-tight">
        Send 5 QOR to qor1w57dgy…65g926
      </p>
      <div className="mt-7 grid grid-cols-2 gap-2">
        <span className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-surface font-semibold">
          <X className="size-4" /> Decline
        </span>
        <span className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-primary font-semibold text-primary-foreground">
          <Check className="size-4" /> Approve
        </span>
      </div>
    </Frame>
  )
}

function ScanCard() {
  return (
    <Frame
      Icon={ScanLine}
      label="Scan to pay"
      line="Pay a request in a token you don’t hold. Kannuki swaps and sends in one approval."
      href="/docs/features/swap-and-scan"
    >
      <div className="flex items-center gap-5">
        <div className="shrink-0 [&>div]:rounded-2xl [&>div]:p-2.5">
          <Qr value="https://kannuki.xyz/app" size={112} label="A payment request" />
        </div>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Mama asks for</p>
          <p className="mt-1 text-[28px] leading-none font-semibold tracking-tight">12 fUSD</p>
          <p className="mt-3 text-sm text-muted-foreground">You pay with</p>
          <TokenPill src="/tokens/qor.png" symbol="QOR" />
        </div>
      </div>
    </Frame>
  )
}

export function FeatureCards() {
  const scroller = useRef<HTMLDivElement>(null)
  const move = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * 420, behavior: 'smooth' })
  // The row moves on by itself until someone pauses it, points at it, or asks for less motion.
  const [playing, setPlaying] = useState(true)
  const hovering = useRef(false)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(false)
  }, [])
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      const el = scroller.current
      if (!el || hovering.current) return
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + 420, behavior: 'smooth' })
    }, 3400)
    return () => clearInterval(t)
  }, [playing])
  return (
    <section className="py-16 sm:py-24">
      <div className="mx-auto flex w-full max-w-[1280px] items-end justify-between gap-4 px-5 sm:px-8">
        <h2 className="max-w-3xl text-[36px] leading-[1.05] font-medium tracking-[-0.04em] text-balance sm:text-[52px]">
          A whole wallet behind the lock
        </h2>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause the row' : 'Play the row'}
            aria-pressed={!playing}
            className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground"
          >
            {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label="Earlier features"
            className="hidden size-12 place-items-center rounded-full bg-background transition-colors hover:bg-surface-2 sm:grid"
          >
            <ArrowLeft className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label="More features"
            className="hidden size-12 place-items-center rounded-full bg-background transition-colors hover:bg-surface-2 sm:grid"
          >
            <ArrowRight className="size-5" />
          </button>
        </div>
      </div>
      <div
        ref={scroller}
        onPointerEnter={() => {
          hovering.current = true
        }}
        onPointerLeave={() => {
          hovering.current = false
        }}
        className="mt-10 flex snap-x scroll-pl-5 gap-5 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:scroll-pl-8 sm:px-8 xl:scroll-pl-[max(2rem,calc((100vw-1280px)/2+2rem))] xl:px-[max(2rem,calc((100vw-1280px)/2+2rem))] [&::-webkit-scrollbar]:hidden"
      >
        <SwapCard />
        <StakeCard />
        <VaultCard />
        <AllowanceCard />
        <PhoneCard />
        <ScanCard />
      </div>
    </section>
  )
}
