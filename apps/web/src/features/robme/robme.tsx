'use client'

/**
 * Try to rob me: the mainnet dare. A real Kannuki wallet whose 12 words are public, a clock, the money in dollars and
 * the score, then the words and three ways to try. The words reach this page only once the server has confirmed with
 * QoreChain mainnet that the wallet's second key is registered (and isn't the one the words derive). Every answer
 * shown is QoreChain's: the server relays the visitor's signed bytes and records the result.
 * The testnet public wallet stays reachable at ?net=testnet (unlisted), for demos.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, Code, Copy, Eye, Send, ShieldAlert, ShieldX, Unlock } from 'lucide-react'
import Link from 'next/link'
import { type ReactNode, useEffect, useState } from 'react'
import { Logo } from '@/components/brand/gate-mark'
import { ThemeToggle } from '@/components/landing/theme-toggle'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { Qr } from '@/components/wallet/qr'
import { seedOnlyAccount, shortAddress } from '@/lib/chain/account'
import { NETWORKS, type NetworkId } from '@/lib/chain/network'
import { formatAmount } from '@/lib/format'
import { usePrice } from '@/lib/queries'
import { ATTACKS, type AttackId, signAttack } from '@/lib/robme/attacks'
import type { RobState, Stats } from '@/lib/robme/types'

export type Tab = 'mainnet' | 'testnet'

/** Where "Send everything" points when the visitor leaves the address empty (any qor1 works; it never arrives). */
const DEFAULT_DEST = 'qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv'
const ICON = { send: Send, rotate: Unlock, window: Code } as const

/** A wallet whose words are on screen. */
interface Open {
  network: NetworkId
  words: string
  qor1: string
  evm: string
  balanceUqor: string | null
  stats: Stats
}

interface Run {
  phase: 'signing' | 'sending' | 'done' | 'error'
  code?: number
  codespace?: string
  rawLog?: string
  error?: string
}

function openWallet(d: RobState, tab: Tab): Open | null {
  if (tab === 'testnet')
    return d.ready
      ? {
          network: 'testnet',
          words: d.words,
          qor1: d.qor1,
          evm: d.evm,
          balanceUqor: d.balanceUqor,
          stats: d.stats,
        }
      : null
  const m = d.mainnet
  return m.phase === 'soon'
    ? null
    : {
        network: m.network,
        words: m.words,
        qor1: m.qor1,
        evm: m.evm,
        balanceUqor: m.balanceUqor,
        stats: m.stats,
      }
}

/** The clock, starting from the server's time so the first render matches the HTML. */
function useNow(serverNow: number): number {
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return now
}

function useCopy(): [string | null, (key: string, text: string) => void] {
  const [copied, setCopied] = useState<string | null>(null)
  return [
    copied,
    (key, text) => {
      void navigator.clipboard.writeText(text).then(() => {
        setCopied(key)
        setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600)
      })
    },
  ]
}

const pad = (n: number) => String(n).padStart(2, '0')
function split(ms: number): [string, string, string] {
  const s = Math.max(0, Math.floor(ms / 1000))
  return [pad(Math.floor(s / 3600)), pad(Math.floor((s % 3600) / 60)), pad(s % 60)]
}
function utc(iso: string): string {
  const d = new Date(iso)
  const day = d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
  return `${day} at ${time} UTC`
}
const usdOf = (uqor: string | null, usd: number | null) =>
  uqor === null || usd === null
    ? null
    : `$${((Number(uqor) / 1e6) * usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const refusedByKey = (r: Run) =>
  r.phase === 'done' && r.codespace === 'pqc' && (r.code === 21 || r.code === 20)

function plain(r: Run): string {
  if (r.code === 0) return 'The chain took it.'
  if (r.codespace === 'pqc' && (r.code === 21 || r.code === 20))
    return 'The second signature didn’t match the key this wallet registered.'
  if (r.codespace === 'sdk' && r.code === 32) return 'Someone else’s attempt landed first; try again.'
  return 'QoreChain refused it.'
}

export function RobMe({
  initial,
  tab,
  initialUsd,
}: {
  initial: RobState
  tab: Tab
  initialUsd: number | null
}) {
  const qc = useQueryClient()
  const price = usePrice()
  const q = useQuery({
    queryKey: ['rob', 'page'],
    queryFn: async () => (await fetch('/api/rob').then((r) => r.json())) as RobState,
    initialData: initial,
    refetchInterval: 5_000,
  })
  const d = q.data
  const now = useNow(initial.now)
  const [runs, setRuns] = useState<Partial<Record<AttackId, Run>>>({})
  const [busy, setBusy] = useState(false)
  const [to, setTo] = useState('')
  const [key, setKey] = useState<string | null>(null)
  const [details, setDetails] = useState<AttackId | null>(null)
  const [copied, copy] = useCopy()

  const usd = price.data?.qor?.usd ?? initialUsd
  const w = openWallet(d, tab)
  const m = d.mainnet
  const dare = tab === 'mainnet' && m.phase !== 'soon' ? m : null
  const startsAt = tab === 'mainnet' && m.phase === 'soon' ? m.startsAt : null
  const left = dare ? Date.parse(dare.endsAt) - now : 0
  const state: 'soon' | 'live' | 'over' | 'taken' | 'open' =
    tab === 'testnet'
      ? 'open'
      : !dare
        ? 'soon'
        : dare.phase === 'taken'
          ? 'taken'
          : left > 0
            ? 'live'
            : 'over'
  const canTry = w !== null && (state === 'live' || state === 'open')
  const words = w?.words.split(' ') ?? []

  async function attack(id: AttackId) {
    if (!w || !canTry) return
    setBusy(true)
    setRuns((r) => ({ ...r, [id]: { phase: 'signing' } }))
    try {
      const dest = /^qor1[02-9ac-hj-np-z]{38}$/.test(to.trim()) ? to.trim() : DEFAULT_DEST
      const { txBytes } = await signAttack(
        NETWORKS[w.network],
        w.words,
        id,
        BigInt(w.balanceUqor ?? '0'),
        dest,
      )
      setRuns((r) => ({ ...r, [id]: { phase: 'sending' } }))
      const res = await fetch('/api/rob', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ network: tab, action: id, txBytes }),
      })
      const body = (await res.json()) as Run & { error?: string; retryAfterSeconds?: number }
      if (!res.ok || body.error) {
        const error =
          body.error === 'rate-limited'
            ? `That’s a lot of attempts. Try again in ${Math.max(1, Math.ceil((body.retryAfterSeconds ?? 60) / 60))} min.`
            : body.error === 'dare-not-live'
              ? 'The dare isn’t live right now.'
              : 'Couldn’t reach QoreChain. Try again.'
        setRuns((r) => ({ ...r, [id]: { phase: 'error', error } }))
      } else setRuns((r) => ({ ...r, [id]: { ...body, phase: 'done' } }))
      await qc.invalidateQueries({ queryKey: ['rob', 'page'] })
    } catch (e) {
      setRuns((r) => ({
        ...r,
        [id]: { phase: 'error', error: e instanceof Error ? e.message : 'Something went wrong.' },
      }))
    } finally {
      setBusy(false)
    }
  }

  const [h, mi, s] = split(startsAt ? Date.parse(startsAt) - now : left)
  const money = w ? usdOf(w.balanceUqor, usd) : null
  const qorAmount = w?.balanceUqor ? formatAmount(BigInt(w.balanceUqor), 6, 0) : null
  const headline = 'mx-auto mt-5 text-[44px] leading-[1.02] font-medium tracking-[-0.045em] sm:text-[76px]'

  return (
    <div className="relative isolate flex-1 bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[image:var(--frame-glow)] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="mx-auto w-full max-w-[880px] px-4 pb-16 sm:px-8 lg:max-w-[1180px]">
        <header className="flex items-center justify-between gap-3 py-3.5 sm:py-6">
          <Link href="/" aria-label="Kannuki, home">
            <Logo className="[&>span]:text-[19px] [&>svg]:size-7 sm:[&>span]:text-[22px]" />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle className="size-10 rounded-full bg-background hover:bg-surface" />
            <Link
              href="/app"
              className="inline-flex h-10 items-center rounded-full border border-foreground/15 bg-background px-4 text-[14px] font-semibold hover:bg-surface sm:h-11 sm:px-5 sm:text-[15px]"
            >
              Get your own
            </Link>
          </div>
        </header>

        {/* The dare at a glance: the clock, the money, the score. */}
        <section className="pt-3 text-center sm:pt-8" aria-label="The dare">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
            <h1 className="text-[13px] font-bold tracking-[0.2em] text-[#A82633] uppercase sm:text-[14px] dark:text-[#FF7584]">
              Try to rob me
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1 text-[13px] font-semibold dark:bg-surface">
              {state === 'live' && <span className="size-2 animate-pulse rounded-full bg-error" />}
              <NetworkLogo size={16} />
              {(w?.network ?? 'mainnet') === 'mainnet' ? 'QoreChain Mainnet' : 'QoreChain Testnet'}
            </span>
          </div>

          {state === 'taken' || state === 'over' ? (
            <p className={headline}>
              {state === 'taken' ? (
                'Someone took it.'
              ) : dare?.historyKnown ? (
                <>
                  Time’s up.
                  <br />
                  Nobody took it.
                </>
              ) : (
                'Time’s up.'
              )}
            </p>
          ) : state === 'open' ? (
            <p className={`${headline} max-w-[16ch]`}>Here are my 12 words. Take the money.</p>
          ) : state === 'soon' && !startsAt ? (
            <p className={`${headline} max-w-[14ch]`}>Starting soon.</p>
          ) : (
            <div
              className="mt-3 sm:mt-6"
              role="timer"
              aria-label={`${Number(h)} hours ${Number(mi)} minutes left`}
            >
              <p className="flex items-start justify-center text-[clamp(64px,21vw,148px)] leading-[0.95] font-semibold tracking-[-0.05em] tabular">
                <Digits value={h} unit="hours" />
                <span className="px-[0.06em] text-muted-foreground/50">:</span>
                <Digits value={mi} unit="minutes" />
                <span className="px-[0.06em] text-muted-foreground/50">:</span>
                <Digits value={s} unit="seconds" />
              </p>
              <p className="mt-2 text-[14px] text-muted-foreground sm:text-[15px]">
                {startsAt
                  ? `until the words go up · ${utc(startsAt)}`
                  : `left to take it · ends ${dare ? utc(dare.endsAt) : ''}`}
              </p>
            </div>
          )}

          {w ? (
            <>
              <div className="mt-6 sm:mt-9">
                <p className="text-[13px] text-muted-foreground">In this wallet right now</p>
                <p className="mt-1 text-[48px] leading-none font-semibold tracking-[-0.04em] tabular sm:text-[72px]">
                  {w.network === 'mainnet' ? (money ?? '$—') : `${qorAmount ?? '—'} QOR`}
                </p>
                <p className="mt-2 inline-flex items-center gap-1.5 text-[15px] text-muted-foreground">
                  {/* biome-ignore lint/performance/noImgElement: tiny local token logo */}
                  <img
                    src="/tokens/qor.png"
                    alt=""
                    width={18}
                    height={18}
                    className="rounded-full bg-white"
                  />
                  {w.network === 'mainnet' ? `${qorAmount ?? '—'} QOR` : 'test QOR · no market value'}
                </p>
              </div>
              <Score stats={w.stats} taken={state === 'taken'} />
              {state === 'taken' && dare?.takenTx && (
                <a
                  href={NETWORKS[dare.network].explorerTx(dare.takenTx)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground"
                >
                  {/* biome-ignore lint/performance/noImgElement: the explorer's own small mark */}
                  <img src="/brand/qore-explorer.png" alt="" width={18} height={18} className="rounded" />
                  Their transaction <ArrowRight className="size-4" />
                </a>
              )}
              {state === 'over' && dare && (
                <p className="mt-4 text-[15px] text-muted-foreground">
                  Ended {utc(dare.endsAt)}.{' '}
                  {dare.takeoutTx ? (
                    <a
                      href={NETWORKS[dare.network].explorerTx(dare.takeoutTx)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-link"
                    >
                      {/* biome-ignore lint/performance/noImgElement: the explorer's own small mark */}
                      <img src="/brand/qore-explorer.png" alt="" width={16} height={16} className="rounded" />
                      I took it out myself →
                    </a>
                  ) : (
                    'I take it out myself next, on video.'
                  )}
                </p>
              )}
            </>
          ) : (
            <>
              {tab === 'mainnet' && (
                <div className="mx-auto mt-6 grid max-w-xl grid-cols-3 gap-2 sm:mt-8">
                  {[
                    ['~$100', 'in QOR'],
                    ['72 h', 'to take it'],
                    ['12 words', 'public'],
                  ].map(([big, small]) => (
                    <div key={big} className="rounded-3xl bg-background px-2 py-4">
                      <p className="text-[24px] leading-none font-semibold tracking-[-0.03em] sm:text-[32px]">
                        {big}
                      </p>
                      <p className="mt-1.5 text-[13px] text-muted-foreground">{small}</p>
                    </div>
                  ))}
                </div>
              )}
              <p className="mx-auto mt-5 max-w-md text-[15px] leading-relaxed text-muted-foreground">
                {tab === 'testnet'
                  ? 'The public wallet is being funded. Back in a moment.'
                  : 'A real wallet on QoreChain mainnet. Its 12 words go up here the moment its second key is registered on chain, never before.'}
              </p>
            </>
          )}
        </section>

        {w && (
          <div className="mt-8 grid gap-3 sm:mt-10 sm:gap-5 lg:grid-cols-2 lg:items-start">
            <section className="rounded-[32px] bg-background p-5 sm:p-8" aria-labelledby="words-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="words-title" className="text-[20px] font-semibold tracking-tight sm:text-[24px]">
                  The 12 words
                </h2>
                <button
                  type="button"
                  onClick={() => copy('words', w.words)}
                  className={`inline-flex h-11 items-center gap-1.5 rounded-full px-5 text-[15px] font-semibold transition-colors ${copied === 'words' ? 'bg-success-muted text-success' : 'bg-primary text-primary-foreground'}`}
                >
                  {copied === 'words' ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied === 'words' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <ol className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-4 sm:gap-2">
                {words.map((word, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: the 12 words are a fixed, ordered list
                    key={`${i}-${word}`}
                    className="rounded-xl bg-surface px-2.5 py-2.5 text-[16px] sm:px-3.5 sm:py-3"
                  >
                    <span className="mr-1.5 text-xs text-muted-foreground tabular">{i + 1}</span>
                    {word}
                  </li>
                ))}
              </ol>
              <dl className="mt-3 divide-y rounded-2xl bg-surface text-sm">
                <Row label="Address">
                  <a
                    href={NETWORKS[w.network].explorerAddress(w.qor1)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-link"
                    title="Watch it on explore.qore.network"
                  >
                    {/* biome-ignore lint/performance/noImgElement: the explorer's own small mark */}
                    <img src="/brand/qore-explorer.png" alt="" width={16} height={16} className="rounded" />
                    {shortAddress(w.qor1)}
                  </a>
                  <CopyButton
                    on={copied === 'qor1'}
                    onClick={() => copy('qor1', w.qor1)}
                    label="Copy the address"
                  />
                </Row>
                <Row label="Private key">
                  {key ? (
                    <>
                      <span className="font-mono text-xs">{shortAddress(key, 8, 6)}</span>
                      <CopyButton
                        on={copied === 'key'}
                        onClick={() => copy('key', key)}
                        label="Copy the private key"
                      />
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => setKey((await seedOnlyAccount(w.words)).privateKey)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-background px-3 text-xs font-semibold"
                    >
                      <Eye className="size-3.5" /> Show
                    </button>
                  )}
                </Row>
              </dl>
              <p className="mt-3 flex items-start gap-2 text-[13px] font-medium text-warning">
                <ShieldAlert className="mt-px size-4 shrink-0" />
                Nobody needs to send this wallet anything. Anyone asking you for gas is a scammer.
              </p>
            </section>

            <section id="try" className="rounded-[32px] bg-background p-5 sm:p-8">
              <h2 className="text-[20px] font-semibold tracking-tight sm:text-[24px]">Try it</h2>
              {canTry && (
                <p className="mt-1 text-sm text-muted-foreground">
                  Signed in your browser with only the 12 words, or paste them into any wallet you like.
                </p>
              )}
              {canTry ? (
                <>
                  <ul className="mt-4 space-y-2">
                    {(Object.keys(ATTACKS) as AttackId[]).map((id) => {
                      const Icon = ICON[id]
                      const r = runs[id]
                      const working = r?.phase === 'signing' || r?.phase === 'sending'
                      return (
                        <li key={id} className="rounded-2xl bg-surface p-3.5 sm:p-4">
                          <div className="flex items-center gap-3">
                            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background">
                              {working ? (
                                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                              ) : (
                                <Icon className="size-[18px]" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">{ATTACKS[id].title}</span>
                              <span className="hidden text-[13px] leading-snug text-muted-foreground sm:block">
                                {ATTACKS[id].what}
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => attack(id)}
                              className="h-11 shrink-0 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground disabled:opacity-40"
                            >
                              Try
                            </button>
                          </div>
                          {id === 'send' && (
                            <input
                              value={to}
                              onChange={(e) => setTo(e.target.value)}
                              placeholder="Send it to: your qor1 address (optional)"
                              aria-label="Where Send everything sends the money (your qor1 address, optional)"
                              spellCheck={false}
                              autoComplete="off"
                              className="mt-3 h-10 w-full rounded-xl bg-background px-3 font-mono text-[13px] outline-none placeholder:font-sans focus:ring-2 focus:ring-ring"
                            />
                          )}
                          {r && (
                            <div className="mt-3 border-t pt-3 text-sm" aria-live="polite">
                              {r.phase === 'signing' && (
                                <p className="text-muted-foreground">Signing with the 12 words…</p>
                              )}
                              {r.phase === 'sending' && (
                                <p className="text-muted-foreground">Sending it to QoreChain…</p>
                              )}
                              {r.phase === 'error' && <p className="text-warning">{r.error}</p>}
                              {r.phase === 'done' && (
                                <>
                                  <p
                                    className={`flex flex-wrap items-center gap-x-2 font-semibold ${r.code === 0 ? 'text-success' : 'text-error'}`}
                                  >
                                    {r.code === 0 ? (
                                      <Check className="size-4" />
                                    ) : (
                                      <ShieldX className="size-4" />
                                    )}
                                    {r.code === 0 ? 'accepted' : `refused · ${r.codespace} ${r.code}`}
                                    {r.code !== 0 && (
                                      <span className="font-normal text-muted-foreground">
                                        · no block, no fee
                                      </span>
                                    )}
                                  </p>
                                  {!refusedByKey(r) && (
                                    <p className="mt-0.5 text-muted-foreground">{plain(r)}</p>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setDetails(details === id ? null : id)}
                                    className="mt-0.5 text-[13px] font-semibold text-link"
                                  >
                                    {details === id ? 'Hide' : 'What QoreChain said'}
                                  </button>
                                  {details === id && (
                                    <p className="mt-1.5 rounded-xl bg-background px-3 py-2 font-mono text-[11px] break-all text-muted-foreground">
                                      {r.codespace} {r.code}: {r.rawLog}
                                    </p>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {Object.values(runs).some((r) => r && refusedByKey(r)) && (
                    <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
                      pqc 21: the second signature didn’t match the key this wallet registered. Refused before
                      any block, so nothing moved and nobody paid a fee.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-4 rounded-2xl bg-surface px-4 py-5 text-sm text-muted-foreground">
                  {state === 'taken'
                    ? 'Someone moved money out with both signatures. Their transaction is above.'
                    : 'The dare is over. The words still work in any wallet; QoreChain still asks for the second key.'}
                </p>
              )}
            </section>
          </div>
        )}

        <div className="mt-3 grid gap-3 sm:mt-5 sm:gap-5 md:grid-cols-2">
          <section className="rounded-[32px] bg-background p-5 sm:p-7">
            <Rules tab={tab} d={d} usd={usd} />
          </section>
          <div className="space-y-3 sm:space-y-5">
            <section className="rounded-[32px] bg-background p-5 sm:p-7">
              <h2 className="text-[17px] font-semibold tracking-tight">Why it holds</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                QoreChain checks two signatures on every transaction. The 12 words make only the first;{' '}
                {tab === 'mainnet' ? 'the second is behind my fingerprint.' : 'the second was never in them.'}
              </p>
              <Link
                href="/docs/how-it-works"
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-link"
              >
                How it works <ArrowRight className="size-4" />
              </Link>
            </section>
            <section className="hidden items-center gap-4 rounded-[32px] bg-background p-5 md:flex">
              <Qr value="https://kannuki.xyz/rob-me" size={88} label="QR code for kannuki.xyz/rob-me" />
              <div>
                <p className="font-semibold">Open it on your phone</p>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">kannuki.xyz/rob-me</p>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}

function Digits({ value, unit }: { value: string; unit: string }) {
  return (
    <span className="flex flex-col items-center">
      {value}
      <span className="mt-1 text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase sm:text-[12px]">
        {unit}
      </span>
    </span>
  )
}

/**
 * Attempts made through this page, and how many the chain accepted. When the wallet was taken (from any wallet),
 * at least one got through, whatever this page counted: a loss is never shown as "0 got through".
 */
function Score({ stats, taken }: { stats: Stats; taken: boolean }) {
  const through = taken ? Math.max(1, stats.through) : stats.through
  return (
    <p className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[15px]">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold ${through === 0 ? 'bg-success-muted text-success' : 'bg-error-muted text-error'}`}
      >
        {through === 0 ? <Check className="size-4" /> : <ShieldX className="size-4" />}
        {through} got through
      </span>
      <span className="text-muted-foreground">
        {stats.total} {stats.total === 1 ? 'try' : 'tries'} through this page
      </span>
    </p>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2">{children}</dd>
    </div>
  )
}

function CopyButton({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid size-8 shrink-0 place-items-center rounded-full ${on ? 'bg-success-muted text-success' : 'bg-background hover:bg-surface-2'}`}
    >
      {on ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  )
}

function Rules({ tab, d, usd }: { tab: Tab; d: RobState; usd: number | null }) {
  const m = d.mainnet
  const mainnet = tab === 'mainnet'
  const bal = mainnet ? (m.phase === 'soon' ? null : m.balanceUqor) : d.ready ? d.balanceUqor : null
  const inside = mainnet
    ? bal
      ? `${formatAmount(BigInt(bal), 6, 0)} QOR, about ${usdOf(bal, usd) ?? '$100'}.`
      : 'about $100 in QOR.'
    : 'test QOR. No market value; the same lock as mainnet.'
  const ends =
    mainnet && m.phase !== 'soon'
      ? `${utc(m.endsAt)}. Then I take it out myself, on video.`
      : mainnet
        ? '72 hours after it starts. Then I take it out myself, on video.'
        : 'never. It stays open.'
  const rules: [string, string][] = [
    ['Public:', 'the 12 words. That’s the whole seed phrase.'],
    ['Inside:', inside],
    ['Move it out and it’s yours.', 'No form, no catch.'],
    [
      mainnet ? 'Never send it anything.' : 'You never need to send it anything.',
      'Trying costs nothing: a refused attempt pays no fee.',
    ],
    ['Not included:', 'my phone, my laptop, my backup code. You have my words, not my device.'],
    ['Ends:', ends],
  ]
  return (
    <>
      <h2 className="text-[17px] font-semibold tracking-tight">The rules</h2>
      <ol className="mt-3 space-y-2.5">
        {rules.map(([lead, rest], i) => (
          <li key={lead} className="flex gap-3 text-[15px] leading-snug">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-xs font-semibold tabular">
              {i + 1}
            </span>
            <span>
              <span className="font-semibold">{lead}</span> {rest}
            </span>
          </li>
        ))}
      </ol>
    </>
  )
}
