'use client'

/**
 * Try to rob me: a funded, protected Kannuki wallet whose 12 words are published. Visitors attack it from their own
 * browser; every answer shown is QoreChain's (the server only relays the visitor's signed bytes and records the
 * result).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Fingerprint,
  KeyRound,
  Lock,
  Send,
  ShieldX,
  Unlock,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Logo } from '@/components/brand/gate-mark'
import { seedOnlyAccount, shortAddress } from '@/lib/chain/account'
import { NETWORKS } from '@/lib/chain/network'
import { formatAmount, formatWhen } from '@/lib/format'
import { usePrice } from '@/lib/queries'
import { ATTACKS, type AttackId, signAttack } from '@/lib/robme/attacks'

const net = NETWORKS.testnet

interface Feed {
  ready: boolean
  words?: string
  qor1?: string
  evm?: string
  balanceUqor?: string | null
  lastOutgoing?: string | null
  stats?: { total: number; today: number }
  feed?: {
    attempts: {
      id: number
      action: string
      codespace: string | null
      code: number | null
      createdAt: string
    }[]
    comments: { id: number; attemptId: number; body: string; createdAt: string }[]
  }
}

interface Result {
  attack: AttackId
  attemptId: number | null
  code: number
  codespace: string
  rawLog: string
}

const ICON = { send: Send, rotate: Unlock, window: Lock } as const

function plain(r: Result): string {
  if (r.code === 0) return 'The chain accepted it.'
  if (r.codespace === 'pqc' && (r.code === 21 || r.code === 20))
    return 'The second signature didn’t match the key this wallet registered.'
  if (r.codespace === 'sdk' && r.code === 32) return 'Someone else’s attempt landed first; try again.'
  return 'QoreChain refused it.'
}

export function RobMe() {
  const qc = useQueryClient()
  const price = usePrice()
  const q = useQuery({
    queryKey: ['rob'],
    queryFn: async () => (await fetch('/api/rob').then((r) => r.json())) as Feed,
    refetchInterval: 5_000,
  })
  const [busy, setBusy] = useState<AttackId | null>(null)
  const [phase, setPhase] = useState<string>('')
  const [result, setResult] = useState<Result | null>(null)
  const [to, setTo] = useState('')
  const [copied, setCopied] = useState(false)
  const [showKey, setShowKey] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [commented, setCommented] = useState(false)
  const [allWall, setAllWall] = useState(false)
  const d = q.data

  async function attack(id: AttackId) {
    if (!d?.words || !d.qor1) return
    setBusy(id)
    setResult(null)
    setCommented(false)
    try {
      setPhase('Signing with the 12 words…')
      const dest = /^qor1[02-9ac-hj-np-z]{38}$/.test(to.trim())
        ? to.trim()
        : 'qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv'
      const { txBytes } = await signAttack(net, d.words, id, BigInt(d.balanceUqor ?? '0'), dest)
      setPhase('Sending it to QoreChain…')
      const res = await fetch('/api/rob', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: id, txBytes }),
      })
      const body = (await res.json()) as Omit<Result, 'attack'> & { error?: string }
      if (!res.ok || body.error)
        setPhase(
          body.error === 'rate-limited'
            ? 'That’s a lot of attempts. Try again in a while.'
            : 'Couldn’t reach QoreChain.',
        )
      else {
        setResult({ attack: id, ...body })
        setPhase('')
      }
      await qc.invalidateQueries({ queryKey: ['rob'] })
    } catch (e) {
      setPhase(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setBusy(null)
    }
  }

  const balance = d?.balanceUqor ? BigInt(d.balanceUqor) : null
  const usd = balance !== null && price.data?.qor ? (Number(balance) / 1e6) * price.data.qor.usd : null
  const words = d?.words?.split(' ') ?? []

  return (
    <div className="relative isolate flex-1 bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[800px] bg-[image:var(--frame-glow)] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="mx-auto w-full max-w-[1180px] px-5 pb-20 sm:px-8">
        <header className="flex items-center justify-between py-6">
          <Link href="/" aria-label="Kannuki, home">
            <Logo size="lg" className="[&>span]:text-[24px] [&>svg]:size-7" />
          </Link>
          <Link
            href="/app"
            className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground sm:h-12 sm:px-6"
          >
            Get your own
          </Link>
        </header>

        <section className="pt-6 lg:pt-10">
          <p className="text-[13px] font-semibold tracking-[0.2em] text-error uppercase">Try to rob me</p>
          <h1 className="mt-4 max-w-3xl text-[44px] leading-[1.02] font-medium tracking-[-0.045em] sm:text-[68px]">
            Here are my 12 words. Take the money.
          </h1>
        </section>

        <div className="mt-10 flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start">
          <div className="contents lg:block lg:space-y-5">
            <section className="order-1 rounded-[32px] bg-background p-6 sm:p-8 lg:order-none">
              <div>
                <p className="text-sm text-muted-foreground">In this wallet right now</p>
                <p className="mt-1 font-display text-[60px] leading-none tabular">
                  {balance === null ? '—' : formatAmount(balance, 6)} <span className="text-[24px]">QOR</span>
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {usd !== null ? `≈ $${usd.toFixed(2)} · ` : ''}
                  {d?.lastOutgoing
                    ? `last moved by its owner ${formatWhen(d.lastOutgoing)}`
                    : 'never moved since it was funded'}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 border-t pt-4 text-sm">
                  <span>
                    <span className="font-display text-[24px] tabular">{d?.stats?.total ?? 0}</span>
                    <span className="ml-1.5 text-muted-foreground">attempts</span>
                  </span>
                  <span>
                    <span className="font-display text-[24px] tabular">{d?.stats?.today ?? 0}</span>
                    <span className="ml-1.5 text-muted-foreground">today</span>
                  </span>
                  <span className="w-full text-success sm:ml-auto sm:w-auto">all refused by QoreChain</span>
                </div>
              </div>

              {!q.isLoading && !d?.ready && (
                <p className="mt-6 rounded-2xl bg-warning-muted px-4 py-3 text-sm font-medium text-warning">
                  The public wallet is being funded. Back in a moment.
                </p>
              )}

              {d?.ready && (
                <div className="mt-8 border-t pt-6">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[17px] font-semibold">The 12 words</h2>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(d.words ?? '')
                        setCopied(true)
                        setTimeout(() => setCopied(false), 1600)
                      }}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${copied ? 'bg-success-muted text-success' : 'bg-surface'}`}
                    >
                      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{' '}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <ol className="mt-3 grid grid-cols-3 gap-2">
                    {words.map((w, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the 12 words are a fixed, ordered list
                      <li key={`${i}-${w}`} className="rounded-xl bg-surface px-3 py-2.5 text-[15px]">
                        <span className="mr-1.5 text-muted-foreground tabular">{i + 1}</span>
                        {w}
                      </li>
                    ))}
                  </ol>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Address</span>
                      <a
                        href={net.explorerAddress(d.qor1 ?? '')}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs text-link"
                      >
                        {shortAddress(d.qor1 ?? '')} <ExternalLink className="size-3" />
                      </a>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Private key (from the words)</span>
                      {showKey ? (
                        <span className="max-w-[60%] font-mono text-xs break-all">{showKey}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => setShowKey((await seedOnlyAccount(d.words ?? '')).privateKey)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-link"
                        >
                          <Eye className="size-3.5" /> Show
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {d?.ready && (
              <section className="order-4 rounded-[32px] bg-background p-6 sm:p-8 lg:order-none">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-[17px] font-semibold">The wall</h2>
                  <span className="text-sm text-muted-foreground">
                    {d.stats?.total ?? 0} tried · 0 got through
                  </span>
                </div>
                {d.feed && d.feed.attempts.length > 0 ? (
                  <>
                    <ul className="mt-3 divide-y rounded-3xl bg-surface">
                      {d.feed.attempts.slice(0, allWall ? undefined : 3).map((a) => {
                        const notes = d.feed?.comments.filter((c) => c.attemptId === a.id) ?? []
                        return (
                          <li key={a.id} className="px-4 py-3">
                            <div className="flex items-center justify-between text-sm">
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
                    {d.feed.attempts.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setAllWall((v) => !v)}
                        className="mt-3 inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-semibold hover:bg-surface-2"
                      >
                        {allWall ? 'Show fewer' : `Show the latest ${d.feed.attempts.length}`}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="mt-3 rounded-3xl bg-surface px-4 py-6 text-center text-sm text-muted-foreground">
                    No attempts yet. Be the first.
                  </p>
                )}
              </section>
            )}
          </div>

          {d?.ready && (
            <div className="contents lg:block lg:space-y-5">
              <section className="order-2 rounded-[32px] bg-background p-6 sm:p-8 lg:order-none">
                <h2 className="text-[22px] font-semibold tracking-tight">Try it</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Signed here, in your browser, with only the 12 words. QoreChain decides.
                </p>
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
                <div className="mt-3 grid gap-2">
                  {(Object.keys(ATTACKS) as AttackId[]).map((id) => {
                    const Icon = ICON[id]
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={busy !== null}
                        onClick={() => attack(id)}
                        className="flex items-center gap-4 rounded-2xl bg-surface p-4 text-left transition-colors hover:bg-surface-2 disabled:opacity-50"
                      >
                        <span className="hidden size-10 shrink-0 place-items-center rounded-full bg-error-muted text-error sm:grid">
                          {busy === id ? (
                            <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                          ) : (
                            <Icon className="size-5" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{ATTACKS[id].title}</span>
                          <span className="block text-sm text-muted-foreground">{ATTACKS[id].what}</span>
                        </span>
                        <span className="shrink-0 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                          Try
                        </span>
                      </button>
                    )
                  })}
                </div>
                {phase && <p className="mt-3 text-sm text-muted-foreground">{phase}</p>}
                {result && (
                  <div
                    className={`mt-4 rounded-3xl p-5 ${result.code === 0 ? 'bg-success-muted' : 'bg-error-muted'}`}
                  >
                    <p
                      className={`flex items-center gap-2 text-[22px] font-semibold ${result.code === 0 ? 'text-success' : 'text-error'}`}
                    >
                      <ShieldX className="size-6" /> {result.code === 0 ? 'Accepted' : 'Refused by QoreChain'}
                    </p>
                    <p className="mt-1 text-sm">{plain(result)}</p>
                    <p className="mt-3 font-mono text-xs break-all text-muted-foreground">
                      {result.codespace} {result.code}: {result.rawLog}
                    </p>
                    {result.attemptId && !commented && (
                      <form
                        className="mt-4 flex gap-2"
                        onSubmit={async (e) => {
                          e.preventDefault()
                          const res = await fetch('/api/rob/comment', {
                            method: 'POST',
                            headers: { 'content-type': 'application/json' },
                            body: JSON.stringify({ attemptId: result.attemptId, body: comment }),
                          })
                          if (res.ok) {
                            setCommented(true)
                            setComment('')
                            await qc.invalidateQueries({ queryKey: ['rob'] })
                          }
                        }}
                      >
                        <input
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          maxLength={280}
                          placeholder="Leave a note for the wall"
                          className="h-11 flex-1 rounded-xl bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                        />
                        <button
                          type="submit"
                          disabled={!comment.trim()}
                          className="rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-40"
                        >
                          Post
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </section>

              <section className="order-3 rounded-[32px] bg-background p-6 sm:p-8 lg:order-none">
                <h2 className="text-[17px] font-semibold">Why it fails</h2>
                <dl className="mt-3 space-y-2">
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
                      <dd className="text-sm font-semibold">Behind its owner’s device lock</dd>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-error-muted px-2.5 py-1 text-xs font-semibold text-error">
                      <X className="size-3.5" /> You don’t
                    </span>
                  </div>
                </dl>
                <p className="mt-3 text-sm text-muted-foreground">
                  QoreChain checks both on every transaction.
                </p>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
