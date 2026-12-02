'use client'

/**
 * Try to rob me: two Kannuki wallets whose 12 words are public, on one page.
 *   - the mainnet dare: real money for a fixed time, shown only once the server has confirmed with QoreChain mainnet
 *     that the wallet's second key is registered (and isn't the one the words derive);
 *   - the testnet public wallet: open for good.
 * Visitors attack from their own browser with only the words; every answer shown is QoreChain's (the server relays the
 * visitor's signed bytes and records the result).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowRight,
  Check,
  Copy,
  Eye,
  Fingerprint,
  KeyRound,
  Lock,
  Send,
  ShieldAlert,
  ShieldX,
  Unlock,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { type ReactNode, useEffect, useState } from 'react'
import { Logo } from '@/components/brand/gate-mark'
import { ThemeToggle } from '@/components/landing/theme-toggle'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { Qr } from '@/components/wallet/qr'
import { seedOnlyAccount, shortAddress } from '@/lib/chain/account'
import { NETWORKS, type NetworkId } from '@/lib/chain/network'
import { formatAmount, formatWhen } from '@/lib/format'
import { replaceAppUrl } from '@/lib/nav'
import { usePrice } from '@/lib/queries'
import { ATTACKS, type AttackId, signAttack } from '@/lib/robme/attacks'
import type { DareView, Feed, RobState, Stats } from '@/lib/robme/types'

export type Tab = 'mainnet' | 'testnet'

/** Where "Send everything" points when the visitor leaves the address empty (any qor1 works; it never arrives). */
const DEFAULT_DEST = 'qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv'
const PAGE = 'https://kannuki.xyz/rob-me'
const ICON = { send: Send, rotate: Unlock, window: Lock } as const

/** A wallet whose words are on screen, whichever network it's on. */
interface Open {
  tab: Tab
  network: NetworkId
  words: string
  qor1: string
  evm: string
  balanceUqor: string | null
  stats: Stats
  feed?: Feed
}

interface Run {
  phase: 'signing' | 'sending' | 'done' | 'error'
  code?: number
  codespace?: string
  rawLog?: string
  hash?: string
  attemptId?: number | null
  error?: string
}

function openWallet(d: RobState, tab: Tab): Open | null {
  if (tab === 'testnet')
    return d.ready
      ? {
          tab,
          network: 'testnet',
          words: d.words,
          qor1: d.qor1,
          evm: d.evm,
          balanceUqor: d.balanceUqor,
          stats: d.stats,
          feed: d.feed,
        }
      : null
  const m = d.mainnet
  return m.phase === 'soon'
    ? null
    : {
        tab,
        network: m.network,
        words: m.words,
        qor1: m.qor1,
        evm: m.evm,
        balanceUqor: m.balanceUqor,
        stats: m.stats,
        feed: m.feed,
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
  return `${day}, ${time} UTC`
}
const qorText = (uqor: string | null, max = 2) => (uqor === null ? '—' : formatAmount(BigInt(uqor), 6, max))
const usdText = (uqor: string | null, usd: number | null) =>
  uqor === null || usd === null
    ? null
    : `≈ $${((Number(uqor) / 1e6) * usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function plain(r: Run): string {
  if (r.code === 0) return 'The chain took it. This is a real break: tell us.'
  if (r.codespace === 'pqc' && (r.code === 21 || r.code === 20))
    return 'The second signature didn’t match the key this wallet registered.'
  if (r.codespace === 'sdk' && r.code === 32) return 'Someone else’s attempt landed first; try again.'
  return 'QoreChain refused it.'
}

export function RobMe({
  initial,
  initialTab,
  initialUsd,
}: {
  initial: RobState
  initialTab: Tab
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
  const [tab, setTab] = useState<Tab>(initialTab)
  const [runs, setRuns] = useState<Record<string, Run>>({})
  const [busy, setBusy] = useState(false)
  const [to, setTo] = useState('')
  const [note, setNote] = useState<{ attemptId: number; text: string; sent: boolean } | null>(null)
  const [key, setKey] = useState<{ words: string; hex: string } | null>(null)
  const [allWall, setAllWall] = useState(false)
  const [details, setDetails] = useState<string | null>(null)
  const [copied, copy] = useCopy()

  const usd = price.data?.qor?.usd ?? initialUsd
  const w = openWallet(d, tab)
  const dare: DareView = d.mainnet
  const dareLive = dare.phase === 'live' && Date.parse(dare.endsAt) > now
  const canTry = w !== null && (tab === 'testnet' || dareLive)
  const words = w?.words.split(' ') ?? []
  const shownKey = w && key?.words === w.words ? key.hex : null

  function pick(next: Tab) {
    setTab(next)
    setAllWall(false)
    replaceAppUrl(`/rob-me?net=${next}`)
  }

  async function attack(id: AttackId) {
    if (!w || !canTry) return
    const k = `${tab}:${id}`
    setBusy(true)
    setRuns((r) => ({ ...r, [k]: { phase: 'signing' } }))
    try {
      const dest = /^qor1[02-9ac-hj-np-z]{38}$/.test(to.trim()) ? to.trim() : DEFAULT_DEST
      const { txBytes } = await signAttack(
        NETWORKS[w.network],
        w.words,
        id,
        BigInt(w.balanceUqor ?? '0'),
        dest,
      )
      setRuns((r) => ({ ...r, [k]: { phase: 'sending' } }))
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
        setRuns((r) => ({ ...r, [k]: { phase: 'error', error } }))
      } else {
        setRuns((r) => ({ ...r, [k]: { ...body, phase: 'done' } }))
        if (body.attemptId) setNote({ attemptId: body.attemptId, text: '', sent: false })
      }
      await qc.invalidateQueries({ queryKey: ['rob', 'page'] })
    } catch (e) {
      setRuns((r) => ({
        ...r,
        [k]: { phase: 'error', error: e instanceof Error ? e.message : 'Something went wrong.' },
      }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative isolate flex-1 bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[800px] bg-[image:var(--frame-glow)] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="mx-auto w-full max-w-[1180px] px-4 pb-16 sm:px-8">
        <header className="flex items-center justify-between gap-3 py-3.5 sm:py-6">
          <Link href="/" aria-label="Kannuki, home">
            <Logo className="[&>span]:text-[19px] [&>svg]:size-7 sm:[&>span]:text-[22px]" />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle className="size-10 rounded-full bg-background hover:bg-surface" />
            <Link
              href="/app"
              className="inline-flex h-10 items-center rounded-full bg-primary px-4 text-[14px] font-semibold text-primary-foreground sm:h-11 sm:px-5 sm:text-[15px]"
            >
              Get your own
            </Link>
          </div>
        </header>

        <NetworkSwitch tab={tab} onPick={pick} dare={dare} now={now} />

        <div className="mt-3 grid gap-3 sm:mt-5 sm:gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start">
          <div className="space-y-5">
            <Poster tab={tab} d={d} w={w} now={now} usd={usd} onTestnet={() => pick('testnet')} />
            <div className="hidden items-center gap-5 rounded-[32px] bg-background p-6 lg:flex">
              <Qr
                value={tab === 'testnet' ? `${PAGE}?net=testnet` : PAGE}
                size={112}
                label="QR code for this page"
              />
              <div>
                <p className="text-[17px] font-semibold">Open it on your phone</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Scan to try from your phone, or paste the words into any wallet you like.
                </p>
                <p className="mt-2 font-mono text-xs text-muted-foreground">kannuki.xyz/rob-me</p>
              </div>
            </div>
          </div>

          {w ? (
            <section className="rounded-[32px] bg-background p-5 sm:p-7" aria-labelledby="words-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="words-title" className="text-[19px] font-semibold tracking-tight sm:text-[22px]">
                  The 12 words
                </h2>
                <button
                  type="button"
                  onClick={() => copy('words', w.words)}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${copied === 'words' ? 'bg-success-muted text-success' : 'bg-primary text-primary-foreground'}`}
                >
                  {copied === 'words' ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied === 'words' ? 'Copied' : 'Copy all 12'}
                </button>
              </div>
              <ol className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
                {words.map((word, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: the 12 words are a fixed, ordered list
                    key={`${i}-${word}`}
                    className="rounded-xl bg-surface px-2.5 py-2 text-[15px] sm:px-3 sm:py-2.5"
                  >
                    <span className="mr-1.5 text-xs text-muted-foreground tabular">{i + 1}</span>
                    {word}
                  </li>
                ))}
              </ol>
              <p className="mt-3 flex items-start gap-2 rounded-2xl bg-warning-muted px-3.5 py-2.5 text-[13px] font-medium text-warning">
                <ShieldAlert className="mt-px size-4 shrink-0" />
                Nobody needs to send this wallet anything. Anyone asking you for gas is a scammer.
              </p>
              <dl className="mt-4 divide-y rounded-2xl bg-surface text-sm">
                <Row label="Address">
                  <span className="font-mono text-xs">{shortAddress(w.qor1)}</span>
                  <CopyButton
                    on={copied === 'qor1'}
                    onClick={() => copy('qor1', w.qor1)}
                    label="Copy the address"
                  />
                </Row>
                <Row label="EVM address">
                  <span className="font-mono text-xs">{shortAddress(w.evm, 8, 6)}</span>
                  <CopyButton
                    on={copied === 'evm'}
                    onClick={() => copy('evm', w.evm)}
                    label="Copy the EVM address"
                  />
                </Row>
                <Row label="Private key">
                  {shownKey ? (
                    <>
                      <span className="font-mono text-xs">{shortAddress(shownKey, 8, 6)}</span>
                      <CopyButton
                        on={copied === 'key'}
                        onClick={() => copy('key', shownKey)}
                        label="Copy the private key"
                      />
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={async () =>
                        setKey({ words: w.words, hex: (await seedOnlyAccount(w.words)).privateKey })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-background px-3 text-xs font-semibold"
                    >
                      <Eye className="size-3.5" /> Show
                    </button>
                  )}
                </Row>
                <Row label="Watch it">
                  <a
                    href={NETWORKS[w.network].explorerAddress(w.qor1)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-link"
                  >
                    {/* biome-ignore lint/performance/noImgElement: the explorer's own small mark */}
                    <img src="/brand/qore-explorer.png" alt="" width={16} height={16} className="rounded" />
                    explore.qore.network
                  </a>
                </Row>
              </dl>
              {canTry && (
                <a
                  href="#try"
                  className="mt-4 flex h-12 items-center justify-center gap-2 rounded-full bg-error px-5 text-[15px] font-semibold text-white lg:hidden"
                >
                  Try to take it <ArrowDown className="size-4" />
                </a>
              )}
            </section>
          ) : (
            <section className="rounded-[32px] bg-background p-5 sm:p-7">
              <h2 className="text-[19px] font-semibold tracking-tight sm:text-[22px]">The 12 words</h2>
              <p className="mt-3 rounded-2xl bg-surface px-4 py-5 text-sm text-muted-foreground">
                {tab === 'mainnet'
                  ? 'They go up here the moment this wallet’s second key is registered on QoreChain mainnet. Never before: with the words alone, anyone could register their own key first.'
                  : 'The public wallet is being funded. Back in a moment.'}
              </p>
              <Rules tab={tab} d={d} usd={usd} className="mt-5" />
            </section>
          )}
        </div>

        {w && (
          <div className="mt-3 grid gap-3 sm:mt-5 sm:gap-5 lg:grid-cols-2 lg:items-start">
            <section id="try" className="scroll-mt-4 rounded-[32px] bg-background p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[22px] font-semibold tracking-tight">Try it</h2>
                <NetChip network={w.network} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Signed here, in your browser, with only the 12 words. QoreChain answers.
              </p>
              {canTry ? (
                <>
                  <label className="mt-4 block">
                    <span className="text-xs text-muted-foreground">
                      Send the money to (your qor1 address, optional)
                    </span>
                    <input
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      placeholder="qor1…"
                      spellCheck={false}
                      autoComplete="off"
                      className="mt-1 h-11 w-full rounded-xl bg-surface px-3 font-mono text-sm outline-none focus:ring-2 focus:ring-ring"
                    />
                  </label>
                  <ul className="mt-3 space-y-2">
                    {(Object.keys(ATTACKS) as AttackId[]).map((id) => {
                      const Icon = ICON[id]
                      const k = `${tab}:${id}`
                      const r = runs[k]
                      const working = r?.phase === 'signing' || r?.phase === 'sending'
                      return (
                        <li key={id} className="rounded-2xl bg-surface p-3.5 sm:p-4">
                          <div className="flex items-center gap-3">
                            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-error-muted text-error">
                              {working ? (
                                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                              ) : (
                                <Icon className="size-[18px]" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">{ATTACKS[id].title}</span>
                              <span className="block text-[13px] leading-snug text-muted-foreground">
                                {ATTACKS[id].what}
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => attack(id)}
                              className="h-10 shrink-0 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
                            >
                              Try
                            </button>
                          </div>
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
                                  <p className="mt-0.5 text-muted-foreground">{plain(r)}</p>
                                  <button
                                    type="button"
                                    onClick={() => setDetails(details === k ? null : k)}
                                    className="mt-1 text-xs font-semibold text-link"
                                  >
                                    {details === k ? 'Hide what QoreChain said' : 'What QoreChain said'}
                                  </button>
                                  {details === k && (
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
                  {note && !note.sent && (
                    <form
                      className="mt-3 flex gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault()
                        const res = await fetch('/api/rob/comment', {
                          method: 'POST',
                          headers: { 'content-type': 'application/json' },
                          body: JSON.stringify({ attemptId: note.attemptId, body: note.text }),
                        })
                        if (res.ok) {
                          setNote({ ...note, sent: true })
                          await qc.invalidateQueries({ queryKey: ['rob', 'page'] })
                        }
                      }}
                    >
                      <input
                        value={note.text}
                        onChange={(e) => setNote({ ...note, text: e.target.value })}
                        maxLength={280}
                        placeholder="Leave a note for the wall"
                        aria-label="Leave a note for the wall"
                        className="h-11 min-w-0 flex-1 rounded-full bg-surface px-4 text-sm outline-none focus:ring-2 focus:ring-ring"
                      />
                      <button
                        type="submit"
                        disabled={!note.text.trim()}
                        className="h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
                      >
                        Post
                      </button>
                    </form>
                  )}
                  {note?.sent && <p className="mt-3 text-sm text-success">Your note is on the wall.</p>}
                </>
              ) : (
                <div className="mt-4 rounded-2xl bg-surface px-4 py-5 text-sm">
                  <p className="font-semibold">The dare is over.</p>
                  <p className="mt-1 text-muted-foreground">
                    The words still work in any wallet. The testnet wallet stays open for good.
                  </p>
                  <button
                    type="button"
                    onClick={() => pick('testnet')}
                    className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 font-semibold text-primary-foreground"
                  >
                    Try the testnet wallet <ArrowRight className="size-4" />
                  </button>
                </div>
              )}
            </section>

            <Wall w={w} all={allWall} onAll={() => setAllWall((v) => !v)} />
          </div>
        )}

        <div className="mt-3 grid gap-3 sm:mt-5 sm:gap-5 lg:grid-cols-2 lg:items-start">
          {w && (
            <section className="rounded-[32px] bg-background p-5 sm:p-7">
              <Rules tab={tab} d={d} usd={usd} />
            </section>
          )}
          <section className="rounded-[32px] bg-background p-5 sm:p-7">
            <h2 className="text-[19px] font-semibold tracking-tight">Why it holds</h2>
            <p className="mt-2 text-[15px] leading-relaxed">
              QoreChain checks two signatures on every transaction, and the 12 words make only the first.{' '}
              {tab === 'mainnet'
                ? 'The second key was made at random on my device, sealed behind my fingerprint, and registered on chain before these words went public.'
                : 'The second key was made at random, never from these words, and registered on chain before they went public. Its backup code is not.'}
            </p>
            <dl className="mt-4 space-y-2">
              <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
                <KeyRound className="size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted-foreground">Key one</dt>
                  <dd className="text-sm font-semibold">The 12 words</dd>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-success-muted px-2.5 py-1 text-xs font-semibold text-success">
                  <Check className="size-3.5" /> You have it
                </span>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3">
                <Fingerprint className="size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted-foreground">Key two</dt>
                  <dd className="text-sm font-semibold">
                    {tab === 'mainnet' ? 'Behind my fingerprint' : 'Never in the words'}
                  </dd>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-error-muted px-2.5 py-1 text-xs font-semibold text-error">
                  <X className="size-3.5" /> You don’t
                </span>
              </div>
            </dl>
            <Link
              href="/docs/how-it-works"
              className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-semibold hover:bg-surface-2"
            >
              How it works <ArrowRight className="size-4" />
            </Link>
          </section>
        </div>
      </div>
    </div>
  )
}

function NetworkSwitch({
  tab,
  onPick,
  dare,
  now,
}: {
  tab: Tab
  onPick: (t: Tab) => void
  dare: DareView
  now: number
}) {
  const status =
    dare.phase === 'soon'
      ? 'Soon'
      : dare.phase === 'taken'
        ? 'Taken'
        : dare.phase === 'over' || Date.parse(dare.endsAt) <= now
          ? 'Ended'
          : 'Live'
  const opt = (t: Tab, label: string, extra?: ReactNode) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === t}
      onClick={() => onPick(t)}
      className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-3 text-[14px] font-semibold transition-colors sm:flex-none sm:px-5 ${tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
    >
      <NetworkLogo size={18} />
      <span className="truncate">{label}</span>
      {extra}
    </button>
  )
  return (
    <div
      role="tablist"
      aria-label="Which wallet"
      className="flex gap-1 rounded-full bg-background p-1 sm:inline-flex"
    >
      {opt(
        'mainnet',
        'Mainnet dare',
        <span
          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${status === 'Live' ? 'bg-error text-white' : tab === 'mainnet' ? 'bg-white/15' : 'bg-surface'}`}
        >
          {status === 'Live' && <span className="size-1.5 animate-pulse rounded-full bg-white" />}
          {status}
        </span>,
      )}
      {opt('testnet', 'Testnet wallet')}
    </div>
  )
}

function NetChip({ network }: { network: NetworkId }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold">
      <NetworkLogo size={14} />
      {network === 'mainnet' ? 'QoreChain Mainnet · real money' : 'QoreChain Testnet · test QOR'}
    </span>
  )
}

/** The dark card at the top: what's at stake, the clock and the score. The first thing anyone sees. */
function Poster({
  tab,
  d,
  w,
  now,
  usd,
  onTestnet,
}: {
  tab: Tab
  d: RobState
  w: Open | null
  now: number
  usd: number | null
  onTestnet: () => void
}) {
  const m = d.mainnet
  const mainnet = tab === 'mainnet'
  const ended = mainnet && m.phase !== 'soon' && (m.phase === 'over' || Date.parse(m.endsAt) <= now)
  const taken = mainnet && m.phase === 'taken'
  const title = !w
    ? mainnet
      ? 'The mainnet dare starts soon.'
      : 'Here are my 12 words. Take the money.'
    : taken
      ? 'Someone took it.'
      : ended
        ? 'historyKnown' in m && m.historyKnown
          ? 'Time’s up. Nobody took it.'
          : 'Time’s up.'
        : 'Here are my 12 words. Take the money.'
  const glow = mainnet
    ? 'bg-[radial-gradient(70%_90%_at_100%_0%,rgba(255,117,132,0.30),transparent_70%)]'
    : 'bg-[radial-gradient(70%_90%_at_100%_0%,rgba(154,165,255,0.30),transparent_70%)]'
  return (
    <section
      aria-label="The dare"
      className="relative overflow-hidden rounded-[32px] bg-[#0E1016] p-5 text-white sm:p-8 dark:bg-[#17171C] dark:ring-1 dark:ring-white/10"
    >
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${glow}`} />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] font-bold tracking-[0.18em] text-[#FF7584] uppercase">Try to rob me</p>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold">
            <NetworkLogo size={14} />
            {mainnet ? 'QoreChain Mainnet' : 'QoreChain Testnet'}
          </span>
        </div>
        <h1 className="mt-2.5 text-[27px] leading-[1.06] font-medium tracking-[-0.04em] sm:mt-4 sm:text-[44px] lg:text-[50px]">
          {title}
        </h1>

        {w ? (
          <>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:mt-7">
              <div className="min-w-0">
                <p className="text-[12px] text-white/60 sm:text-[13px]">In this wallet right now</p>
                <p className="mt-1 flex items-baseline gap-1.5 text-[27px] leading-none font-semibold tracking-[-0.03em] tabular sm:text-[42px]">
                  <span className="truncate">{qorText(w.balanceUqor)}</span>
                  <span className="text-[14px] font-medium text-white/70 sm:text-[18px]">QOR</span>
                </p>
                <p className="mt-1.5 text-[13px] text-white/60">
                  {mainnet ? (usdText(w.balanceUqor, usd) ?? '≈ $—') : 'test QOR · no market value'}
                </p>
              </div>
              <div className="min-w-0">
                {mainnet && m.phase !== 'soon' ? (
                  taken ? (
                    <>
                      <p className="text-[12px] text-white/60 sm:text-[13px]">Taken</p>
                      {m.takenTx && (
                        <a
                          href={NETWORKS[m.network].explorerTx(m.takenTx)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[15px] font-semibold text-[#9AA5FF]"
                        >
                          Their transaction <ArrowRight className="size-4" />
                        </a>
                      )}
                      <p className="mt-1.5 text-[13px] text-white/60">We don’t hide a loss.</p>
                    </>
                  ) : ended ? (
                    <>
                      <p className="text-[12px] text-white/60 sm:text-[13px]">Ended</p>
                      <p className="mt-1 text-[15px] font-semibold">{utc(m.endsAt)}</p>
                      {m.takeoutTx ? (
                        <a
                          href={NETWORKS[m.network].explorerTx(m.takeoutTx)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-[#9AA5FF]"
                        >
                          I took it out myself <ArrowRight className="size-3.5" />
                        </a>
                      ) : (
                        <p className="mt-1.5 text-[13px] text-white/60">
                          I take it out myself next, on video.
                        </p>
                      )}
                    </>
                  ) : (
                    <Countdown
                      label="Time left"
                      ms={Date.parse(m.endsAt) - now}
                      sub={`ends ${utc(m.endsAt)}`}
                    />
                  )
                ) : (
                  <>
                    <p className="text-[12px] text-white/60 sm:text-[13px]">Ends</p>
                    <p className="mt-1 text-[27px] leading-none font-semibold tracking-[-0.03em] sm:text-[42px]">
                      Never
                    </p>
                    <p className="mt-1.5 text-[13px] text-white/60">open for good</p>
                  </>
                )}
              </div>
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-white/10 pt-3.5 text-[14px] sm:mt-6">
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${w.stats.through === 0 ? 'text-[#B9F302]' : 'text-[#FF7584]'}`}
              >
                {w.stats.through === 0 ? <Check className="size-4" /> : <ShieldX className="size-4" />}
                {w.stats.through} got through
              </span>
              <span className="text-white/60">
                · {w.stats.total} {w.stats.total === 1 ? 'try' : 'tries'} through this page
              </span>
            </p>
          </>
        ) : mainnet ? (
          <>
            <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/75">
              A real wallet on QoreChain mainnet, its 12 words public. They go up here only once its second
              key is registered on chain.
            </p>
            {m.phase === 'soon' && m.startsAt && (
              <div className="mt-5">
                <Countdown label="Starts in" ms={Date.parse(m.startsAt) - now} sub={utc(m.startsAt)} />
              </div>
            )}
            <button
              type="button"
              onClick={onTestnet}
              className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-[#0E1016]"
            >
              Rob the testnet wallet meanwhile <ArrowRight className="size-4" />
            </button>
          </>
        ) : (
          <p className="mt-3 text-[15px] text-white/75">
            The public wallet is being funded. Back in a moment.
          </p>
        )}
      </div>
    </section>
  )
}

function Countdown({ label, ms, sub }: { label: string; ms: number; sub: string }) {
  const [h, m, s] = split(ms)
  return (
    <>
      <p className="text-[12px] text-white/60 sm:text-[13px]">{label}</p>
      <p
        className="mt-1 flex items-baseline text-[27px] leading-none font-semibold tracking-[-0.03em] tabular sm:text-[42px]"
        role="timer"
        aria-label={`${label}: ${Number(h)} hours ${Number(m)} minutes`}
      >
        {h}
        <span className="px-0.5 text-white/40">:</span>
        {m}
        <span className="px-0.5 text-white/40">:</span>
        {s}
      </p>
      <p className="mt-1.5 truncate text-[13px] text-white/60">{sub}</p>
    </>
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

function Wall({ w, all, onAll }: { w: Open; all: boolean; onAll: () => void }) {
  const attempts = w.feed?.attempts ?? []
  const comments = w.feed?.comments ?? []
  return (
    <section className="rounded-[32px] bg-background p-5 sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[22px] font-semibold tracking-tight">The wall</h2>
        <span className="text-sm text-muted-foreground">
          {w.stats.total} tried here ·{' '}
          <span className={w.stats.through === 0 ? 'font-semibold text-success' : 'font-semibold text-error'}>
            {w.stats.through} got through
          </span>
        </span>
      </div>
      {attempts.length > 0 ? (
        <>
          <ul className="mt-3 divide-y rounded-3xl bg-surface">
            {attempts.slice(0, all ? undefined : 4).map((a) => {
              const notes = comments.filter((c) => c.attemptId === a.id)
              return (
                <li key={a.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold">
                      {ATTACKS[a.action as AttackId]?.title ?? 'Own tool'}
                    </span>
                    <span className={a.code === 0 ? 'text-success' : 'text-error'}>
                      {a.code === 0 ? 'accepted' : `refused · ${a.codespace} ${a.code}`}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">{formatWhen(a.createdAt)}</p>
                  {notes.map((n) => (
                    <p key={n.id} className="mt-2 rounded-xl bg-background px-3 py-2 text-sm">
                      “{n.body}”
                    </p>
                  ))}
                </li>
              )
            })}
          </ul>
          {attempts.length > 4 && (
            <button
              type="button"
              onClick={onAll}
              className="mt-3 inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-semibold hover:bg-surface-2"
            >
              {all ? 'Show fewer' : `Show the latest ${attempts.length}`}
            </button>
          )}
        </>
      ) : (
        <p className="mt-3 rounded-3xl bg-surface px-4 py-6 text-center text-sm text-muted-foreground">
          No attempts yet. Be the first.
        </p>
      )}
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Counts only attempts made through this page. A refused attempt never reaches a block, so tries from
        other wallets leave nothing to count.
      </p>
    </section>
  )
}

function Rules({
  tab,
  d,
  usd,
  className = '',
}: {
  tab: Tab
  d: RobState
  usd: number | null
  className?: string
}) {
  const m = d.mainnet
  const mainnet = tab === 'mainnet'
  const bal = mainnet ? (m.phase === 'soon' ? null : m.balanceUqor) : d.ready ? d.balanceUqor : null
  const inside = mainnet
    ? bal
      ? `${qorText(bal, 0)} QOR (${usdText(bal, usd)?.replace('≈ ', 'about ') ?? 'live price loading'}).`
      : 'about $100 in QOR.'
    : 'test QOR. No market value; the same lock as on mainnet.'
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
      'Anyone asking you for gas is a scammer.',
    ],
    [
      'Not included:',
      'my phone, my laptop, my backup code. You have my words, not my device. That’s the point.',
    ],
    ['Ends:', ends],
  ]
  return (
    <div className={className}>
      <h2 className="text-[19px] font-semibold tracking-tight">The rules</h2>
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
    </div>
  )
}
