'use client'

/**
 * Every feature, one card each, grouped behind four tabs (Pay, Earn, Protect, More). Each card shows the real
 * piece of the product, not an icon, with one line saying what it does. The swap quote and the staking bonus are read
 * live from QoreChain testnet; the rest show the product's own screens.
 */
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  AtSign,
  Check,
  Clock,
  Copy,
  FileKey,
  Globe,
  Languages,
  type LucideIcon,
  Network,
  Pause,
  PiggyBank,
  Play,
  PlugZap,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  ShieldX,
  Smartphone,
  Sprout,
  Wallet,
  X,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { BrandMark } from '@/components/brand/brand-mark'
import { CurrencyFlag, LanguageFlag } from '@/components/wallet/flag'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { Qr } from '@/components/wallet/qr'
import { FEST_TOKENS, NETWORKS } from '@/lib/chain/network'
import { quoteExactIn } from '@/lib/chain/reads'
import { tierApr } from '@/lib/chain/staking'
import { listPools } from '@/lib/chain/swap'
import { formatAmount } from '@/lib/format'
import { CURRENCIES, LANGUAGES } from '@/lib/prefs'
import { Lock } from '@/lib/wallet/lock-name'

const net = NETWORKS.testnet
const FUSD = `erc20:${FEST_TOKENS[0].address}`

const GROUPS = [
  { id: 'pay', label: 'Pay' },
  { id: 'earn', label: 'Earn' },
  { id: 'protect', label: 'Protect' },
  { id: 'more', label: 'More' },
] as const
type GroupId = (typeof GROUPS)[number]['id']

function Frame({
  children,
  group,
  label,
  line,
  href,
  Icon,
}: {
  children: React.ReactNode
  group: GroupId
  label: string
  line: React.ReactNode
  href: string
  Icon: LucideIcon
}) {
  return (
    <Link
      href={href as Route}
      data-group={group}
      className="group w-[300px] shrink-0 snap-start sm:w-[400px]"
    >
      <div className="flex h-[360px] flex-col justify-center rounded-[36px] bg-background p-6 transition-shadow dark:ring-1 dark:ring-white/10 group-hover:shadow-[0_18px_50px_rgb(14_16_22/0.10)] sm:p-9">
        {children}
      </div>
      <div className="mt-5 flex gap-3 px-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-link-muted text-link">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[20px] leading-10 font-medium tracking-tight">{label}</p>
          <p className="text-[15px] leading-snug text-muted-foreground">{line}</p>
        </div>
      </div>
    </Link>
  )
}

/** One row inside a card: a mark, a name, a quieter note on the right. */
function Row({ mark, name, note }: { mark: React.ReactNode; name: string; note?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3.5">
      {mark}
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      {note && <span className="shrink-0 text-sm text-muted-foreground">{note}</span>}
    </li>
  )
}

const Refused = () => (
  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-error-muted px-2 py-1 text-[11px] font-semibold text-error sm:px-2.5 sm:text-xs">
    <ShieldX className="size-3.5" /> Refused
  </span>
)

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
      group="pay"
      Icon={ArrowLeftRight}
      label="Swap"
      line="On QoreChain’s own pools. You see the least you’ll get before you approve."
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
      group="earn"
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
      group="earn"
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
      group="protect"
      Icon={Wallet}
      label="Daily allowance"
      line={
        <>
          Small payments with no <Lock noun /> prompt. QoreChain itself holds the limit.
        </>
      }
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
      group="protect"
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
      group="pay"
      Icon={ScanLine}
      label="Scan to pay"
      line="Pay a request in a token you don’t hold. It swaps and sends in one approval."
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

function SendCard() {
  return (
    <Frame
      group="pay"
      Icon={ArrowUpRight}
      label="Send"
      line="To a contact, an @handle, a scanned QR or an address on another chain."
      href="/docs/features/send-and-receive"
    >
      <p className="text-sm text-muted-foreground">To</p>
      <ul className="mt-3 space-y-2">
        <Row
          mark={
            <span className="grid size-9 place-items-center rounded-full bg-foreground text-sm font-semibold text-background">
              M
            </span>
          }
          name="Mama"
          note="Contact"
        />
        <Row
          mark={
            <span className="grid size-9 place-items-center rounded-full bg-link-muted text-link">
              <AtSign className="size-4" />
            </span>
          }
          name="@ada"
          note="Handle"
        />
        <Row
          mark={
            // biome-ignore lint/performance/noImgElement: small local logo
            <img src="/tokens/osmo.png" alt="" width={36} height={36} className="size-9 rounded-full" />
          }
          name="osmo1…k2f"
          note="Osmosis"
        />
      </ul>
    </Frame>
  )
}

function ReceiveCard() {
  return (
    <Frame
      group="pay"
      Icon={ArrowDownToLine}
      label="Receive"
      line="One account, two address forms. Or share a link that asks for an exact amount."
      href="/docs/features/send-and-receive"
    >
      <p className="text-sm text-muted-foreground">Your address</p>
      <ul className="mt-3 space-y-2">
        <Row mark={<NetworkLogo size={36} />} name="qor1w57…g926" note={<Copy className="size-4" />} />
        <Row mark={<NetworkLogo size={36} evm />} name="0x4aa3…6a91" note={<Copy className="size-4" />} />
      </ul>
      <span className="mt-5 flex h-12 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
        Request an amount
      </span>
    </Frame>
  )
}

function SelfTestCard() {
  return (
    <Frame
      group="protect"
      Icon={ShieldCheck}
      label="Test your protection"
      line="Attack your own wallet with your own 12 words. QoreChain refuses each one."
      href="/docs/features/try-to-rob-me"
    >
      <p className="text-sm text-muted-foreground">
        Signed with your 12 words, no <Lock noun />
      </p>
      <ul className="mt-3 space-y-2">
        {/* The same three attacks the product runs (lib/robme/attacks.ts). */}
        {['Send everything', 'Change the lock', 'Open the EVM side'].map((t) => (
          <li
            key={t}
            className="flex items-center justify-between gap-2 rounded-2xl bg-surface px-3.5 py-3.5 text-[15px] font-medium sm:px-4 sm:text-base"
          >
            <span className="truncate">{t}</span>
            <Refused />
          </li>
        ))}
      </ul>
    </Frame>
  )
}

function ChangeLockCard() {
  const done = (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-success">
      <Check className="size-4" /> Moved
    </span>
  )
  return (
    <Frame
      group="protect"
      Icon={RefreshCw}
      label="Change lock"
      line="A new second key and a new backup code for every account, whenever you like."
      href="/docs/features/change-lock"
    >
      <p className="text-sm text-muted-foreground">New second key</p>
      <ul className="mt-3 space-y-2">
        <Row mark={<NetworkLogo size={28} />} name="Account 1" note={done} />
        <Row mark={<NetworkLogo size={28} />} name="Savings" note={done} />
        <Row
          mark={<NetworkLogo size={28} />}
          name="Shop"
          note={
            <span className="inline-flex items-center gap-1.5 text-sm font-medium">
              <RefreshCw className="size-3.5 motion-safe:animate-spin" /> Moving
            </span>
          }
        />
      </ul>
    </Frame>
  )
}

function BackupCard() {
  return (
    <Frame
      group="protect"
      Icon={FileKey}
      label="Backup code"
      line="One paper code brings your second key back on a new device, for every account."
      href="/docs/security-model"
    >
      <p className="text-sm text-muted-foreground">Backup code, on paper</p>
      <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[15px] font-semibold">
        {['QRC1', '••••', '••••', '••••', '••••', '••••'].map((g, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of masked groups
          <span key={i} className="rounded-xl bg-surface py-3 text-center tracking-widest">
            {g}
          </span>
        ))}
      </div>
      <p className="mt-5 text-[15px] text-muted-foreground">
        Keep it apart from your 12 words. Either one alone moves nothing.
      </p>
    </Frame>
  )
}

function SitesCard() {
  return (
    <Frame
      group="more"
      Icon={PlugZap}
      label="Apps connect and sign"
      line="It shows up in an app’s wallet list. Sign in, pay, swap or stake there, each in its own window."
      href="/connect"
    >
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Globe className="size-4" /> kannuki.xyz
      </p>
      <p className="mt-3 text-[24px] leading-tight font-semibold tracking-tight">wants to connect</p>
      <ul className="mt-4 space-y-1.5 text-[15px] text-muted-foreground">
        <li className="flex items-center gap-2">
          <Check className="size-4 text-success" /> See your address
        </li>
        <li className="flex items-center gap-2">
          <Check className="size-4 text-success" /> Ask you to sign in or pay
        </li>
      </ul>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <span className="flex h-12 items-center justify-center rounded-full bg-surface font-semibold">
          Decline
        </span>
        <span className="flex h-12 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
          Connect
        </span>
      </div>
    </Frame>
  )
}

function AndroidCard() {
  return (
    <Frame
      group="more"
      Icon={Smartphone}
      label="Android app"
      line="The same wallet, full screen, opened with your fingerprint. Install it from our site."
      href="/docs/android"
    >
      <div className="flex items-center gap-5">
        {/* The real app on a phone, top of its first screen. */}
        <div className="h-[230px] w-[150px] shrink-0 overflow-hidden rounded-[26px] border-[5px] border-foreground bg-background">
          {/* biome-ignore lint/performance/noImgElement: a static capture of the Android app */}
          <img
            src="/docs/shots/android-app-light.webp"
            alt=""
            loading="lazy"
            className="w-full dark:hidden"
          />
          {/* biome-ignore lint/performance/noImgElement: a static capture of the Android app */}
          <img
            src="/docs/shots/android-app-dark.webp"
            alt=""
            loading="lazy"
            className="hidden w-full dark:block"
          />
        </div>
        <div className="min-w-0">
          <BrandMark name="android" className="size-9" />
          <p className="mt-3 text-[22px] leading-tight font-semibold tracking-tight">Kannuki for Android</p>
          <p className="mt-1 text-sm text-muted-foreground">1 MB · Android 7 and newer</p>
        </div>
      </div>
    </Frame>
  )
}

function NetworksCard() {
  return (
    <Frame
      group="more"
      Icon={Network}
      label="Testnet and mainnet"
      line="Everything on testnet. Send, receive and stake with real QOR on mainnet."
      href="/docs/get-started"
    >
      <p className="text-sm text-muted-foreground">Network</p>
      <ul className="mt-3 space-y-2">
        <Row
          mark={<NetworkLogo size={36} />}
          name="QoreChain Testnet"
          note={<Check className="size-5 text-foreground" />}
        />
        <Row mark={<NetworkLogo size={36} />} name="QoreChain Mainnet" note="Real QOR" />
      </ul>
      <p className="mt-5 text-[15px] text-muted-foreground">
        Every review on mainnet says so, and it asks for your backup first.
      </p>
    </Frame>
  )
}

function LanguageCard() {
  const chip = 'inline-flex items-center gap-2 rounded-full bg-surface py-2 pr-3.5 pl-2 text-sm font-medium'
  return (
    <Frame
      group="more"
      Icon={Languages}
      label="Your language, your currency"
      line="Four languages, and balances shown in the money you think in."
      href="/docs/get-started"
    >
      <p className="text-sm text-muted-foreground">Language</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {LANGUAGES.map((l) => (
          <span key={l.code} className={chip}>
            <LanguageFlag code={l.code} size={22} /> {l.name}
          </span>
        ))}
      </div>
      <p className="mt-5 text-sm text-muted-foreground">Local currency</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {CURRENCIES.map((c) => (
          <span key={c.code} className={chip}>
            <CurrencyFlag code={c.code} size={22} /> {c.code}
          </span>
        ))}
      </div>
    </Frame>
  )
}

export function FeatureCards() {
  const scroller = useRef<HTMLDivElement>(null)
  const [group, setGroup] = useState<GroupId>('pay')
  /** Where a card sits when it is the first one showing: its left edge at the row's own left padding. */
  const restOf = (card: HTMLElement) => {
    const el = scroller.current
    return el ? card.offsetLeft - Number.parseFloat(getComputedStyle(el).paddingLeft) : 0
  }
  const move = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * 420, behavior: 'smooth' })
  const goTo = (id: GroupId) => {
    const card = scroller.current?.querySelector<HTMLElement>(`[data-group="${id}"]`)
    if (card) scroller.current?.scrollTo({ left: restOf(card), behavior: 'smooth' })
    setGroup(id)
  }
  // The tab follows the row: whichever group owns the first card showing (the last group once the row ends).
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const cards = [...el.querySelectorAll<HTMLElement>('[data-group]')]
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8
    const first = atEnd ? cards.at(-1) : cards.findLast((c) => restOf(c) <= el.scrollLeft + 210)
    const id = (first ?? cards[0])?.dataset.group as GroupId | undefined
    if (id) setGroup(id)
  }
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
      {/* Phone: heading and pause on one row, the tabs under them. Laptop: heading, then tabs and controls. */}
      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 gap-y-6 px-5 sm:gap-y-8 sm:px-8">
        <h2 className="max-w-3xl text-[36px] leading-[1.05] font-medium tracking-[-0.04em] text-balance sm:col-span-2 sm:text-[52px]">
          A whole wallet behind the lock
        </h2>
        <div
          role="tablist"
          aria-label="Features by kind"
          className="col-span-2 row-start-2 flex min-w-0 gap-1 justify-self-start overflow-x-auto rounded-full bg-background p-1.5 [scrollbar-width:none] sm:col-span-1 dark:ring-1 dark:ring-white/10 [&::-webkit-scrollbar]:hidden"
        >
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              onClick={() => goTo(g.id)}
              className={`h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap transition-colors sm:px-5 ${group === g.id ? 'bg-primary text-primary-foreground' : 'hover:bg-surface'}`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="col-start-2 row-start-1 flex shrink-0 gap-2 sm:row-start-2">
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
        onScroll={onScroll}
        onPointerEnter={() => {
          hovering.current = true
        }}
        onPointerLeave={() => {
          hovering.current = false
        }}
        className="relative mt-8 flex snap-x scroll-pl-5 gap-5 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:scroll-pl-8 sm:px-8 xl:scroll-pl-[max(2rem,calc((100vw-1280px)/2+2rem))] xl:px-[max(2rem,calc((100vw-1280px)/2+2rem))] [&::-webkit-scrollbar]:hidden"
      >
        <SendCard />
        <ReceiveCard />
        <SwapCard />
        <ScanCard />
        <StakeCard />
        <VaultCard />
        <SelfTestCard />
        <PhoneCard />
        <AllowanceCard />
        <ChangeLockCard />
        <BackupCard />
        <SitesCard />
        <AndroidCard />
        <NetworksCard />
        <LanguageCard />
      </div>
    </section>
  )
}
