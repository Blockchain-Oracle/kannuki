'use client'

/**
 * Swap on QoreChain's own pools (testnet), in the reference's grammar: what you pay, flip, what you get, a quote card
 * from the chain's own math, slippage behind the gear, then review and one approval. Routes go direct or through QOR
 * in one transaction; fest tokens on the EVM side are moved over inside the same approval.
 */
import type { EncodeObject, UnifiedAccount } from '@qorechain/sdk'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  ExternalLink,
  Info,
  Search,
  Settings2,
  ShieldCheck,
  ShieldX,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ProtectFirst, useProtectFirst } from '@/components/wallet/protect-first'
import { ReviewDetails } from '@/components/wallet/review-details'
import { TestnetOnly } from '@/components/wallet/testnet-only'
import { TokenIcon } from '@/components/wallet/token-icon'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { feeFor, QOR } from '@/lib/chain/network'
import { txProof } from '@/lib/chain/reads'
import {
  bestQuote,
  DEFAULT_SLIPPAGE_BPS,
  findRoutes,
  listPools,
  MAX_IMPACT_BPS,
  type RouteQuote,
  type SwapToken,
  swapMsgs,
  swapTokens,
  WARN_IMPACT_BPS,
  withSlippage,
} from '@/lib/chain/swap'
import { signAndSend, type TxOutcome } from '@/lib/chain/tx'
import { formatAmount, parseAmount, toUnits } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { useFiat, usePrefs } from '@/lib/prefs'
import { qk, useBalances, usePrice } from '@/lib/queries'
import { tokenIdentity } from '@/lib/tokens'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

type Step = 'form' | 'pick-from' | 'pick-to' | 'slippage' | 'review' | 'approving' | 'result'
const SLIPPAGES = [50, 100, 200]

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function SwapSheet({
  from: initialFrom,
  to: initialTo,
  amount: initialAmount,
  onClose,
}: {
  from?: string
  /** A denom or a symbol (from the command bar or the voice agent). */
  to?: string
  amount?: string
  onClose: () => void
}) {
  const { net, account, withActive } = useWallet()
  const sheets = useSheets()
  const withLock = useWithLock()
  const fiat = useFiat()
  const qc = useQueryClient()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const pools = useQuery({
    queryKey: ['pools', net.id],
    queryFn: () => listPools(net),
    enabled: net.testnetOnlyFeatures,
    staleTime: 60_000,
  })
  const tokens = useQuery({
    queryKey: ['swap-tokens', net.id],
    queryFn: () => swapTokens(net, pools.data ?? []),
    enabled: Boolean(pools.data),
    staleTime: 10 * 60_000,
  })
  const [step, setStep] = useState<Step>('form')
  /** The exact messages the review shows and the approval signs (frozen when the review opens). */
  const [built, setBuilt] = useState<{ msgs: EncodeObject[]; gas: number; minOut: bigint } | null>(null)
  const [building, setBuilding] = useState(false)
  const [from, setFrom] = useState(initialFrom ?? QOR.denom)
  const [to, setTo] = useState<string | null>(null)
  const [amount, setAmount] = useState(initialAmount ?? '')
  const [prefs] = usePrefs()
  const [slippage, setSlippage] = useState(prefs.slippageBps || DEFAULT_SLIPPAGE_BPS)
  const [custom, setCustom] = useState('')
  const [search, setSearch] = useState('')
  const [phase, setPhase] = useState('')
  const [outcome, setOutcome] = useState<TxOutcome | null>(null)
  const [proof, setProof] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)

  const list = tokens.data ?? []
  const tokenOf = (d: string | null) => (d ? list.find((t) => t.denom === d) : undefined)
  const held = (d: string) => {
    const b = balances.data?.find((x) => x.denom.toLowerCase() === d.toLowerCase())
    return { main: b?.main ?? 0n, total: (b?.main ?? 0n) + (b?.evm ?? 0n) }
  }
  const fromToken = tokenOf(from)
  const toToken = tokenOf(to)
  const decimals = fromToken?.decimals ?? 6
  const base = parseAmount(amount, decimals)
  const debounced = useDebounced(base, 350)
  const bal = held(from)
  const qorMain = held(QOR.denom).main

  // "to" as asked (by symbol or denom), else the first token with a route from "from".
  // biome-ignore lint/correctness/useExhaustiveDependencies: decided once when the token list arrives
  useEffect(() => {
    if (to || !pools.data || !list.length) return
    const asked = initialTo?.toLowerCase()
    const match = asked
      ? list.find((t) => t.denom.toLowerCase() === asked || t.symbol.toLowerCase() === asked)
      : undefined
    if (match && match.denom !== from) return setTo(match.denom)
    const routable = list.filter(
      (t) => t.denom !== from && findRoutes(pools.data ?? [], from, t.denom).length,
    )
    // The dollar test token first, then QOR, then whatever trades.
    const first =
      routable.find((t) => t.symbol === 'fUSD') ?? routable.find((t) => t.denom === QOR.denom) ?? routable[0]
    if (first) setTo(first.denom)
  }, [to, pools.data, list, from])

  const quote = useQuery({
    queryKey: ['swap-quote', net.id, from, to, debounced?.toString()],
    queryFn: () => bestQuote(net, pools.data ?? [], from, to ?? '', debounced ?? 0n),
    enabled: Boolean(pools.data && to && debounced && debounced > 0n),
    // The review is frozen on the messages built from one quote, so it stops refreshing there.
    refetchInterval: step === 'form' ? 10_000 : false,
  })
  const q: RouteQuote | null = quote.data?.ok ? quote.data.quote : null
  const stale = Boolean(base && debounced !== base)
  const gasEstimate =
    (q?.route.length ?? 1) * 365_000 + (from.startsWith('erc20:') && base && base > bal.main ? 640_000 : 0)
  const fee = BigInt(feeFor(gasEstimate).amount[0]?.amount ?? '0')
  const over = Boolean(base && base > bal.total)
  const noFee = qorMain < fee + (from === QOR.denom ? (base ?? 0n) : 0n)
  const tooMuchImpact = Boolean(q && q.impactBps > MAX_IMPACT_BPS)
  const protectFirst = useProtectFirst()
  const canReview = Boolean(q && !stale && !over && !noFee && !tooMuchImpact && base && !protectFirst)
  const minOut = q ? withSlippage(q.amountOut, slippage) : 0n
  const qorUsd = price.data?.qor?.usd ?? null

  const reason = !to
    ? null
    : over
      ? `Not enough ${fromToken?.symbol}.`
      : noFee && base
        ? CONDITIONS['no-funds-for-fee']?.copy
        : quote.data && !quote.data.ok
          ? quote.data.reason === 'no-route'
            ? `${fromToken?.symbol} and ${toToken?.symbol} don’t trade on QoreChain yet.`
            : `Price impact ${quote.data.impactBps ? `${(quote.data.impactBps / 100).toFixed(1)}%` : 'too high'}: the chain refuses over 5%. Try a smaller amount.`
          : tooMuchImpact
            ? CONDITIONS['amm-impact']?.copy
            : null

  async function approve() {
    if (!account || !q) return
    setStep('approving')
    setError(null)
    setPhase('Waiting for your lock…')
    try {
      const result = await withActive(async (acct) => {
        const { msgs, gas } = built ?? (await swapMsgs(net, acct, q, slippage, bal.main))
        return signAndSend(net, acct, msgs, {
          gas,
          onPhase: (p) =>
            setPhase(
              p === 'signing'
                ? 'Signing with both keys…'
                : p === 'broadcasting'
                  ? 'Sending to QoreChain…'
                  : 'Waiting for the next block…',
            ),
        })
      })
      setOutcome(result)
      setStep('result')
      if (result.status === 'included')
        txProof(net, result.hash).then((p) => setProof(p?.hybridVerified ?? false))
      await qc.invalidateQueries({ queryKey: qk.balances(net.id, account.qor1) })
    } catch (e) {
      setStep('review')
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed. Nothing was swapped.'
          : e instanceof Error
            ? e.message
            : 'Nothing was swapped.',
      )
    }
  }

  const rate =
    q && fromToken && toToken && q.amountIn > 0n
      ? toUnits(q.amountOut, toToken.decimals) / toUnits(q.amountIn, fromToken.decimals)
      : null
  const pathLabel = q?.path.map((d) => tokenOf(d)?.symbol ?? '?').join(' → ')

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase()
    return list.filter((t) => !s || t.symbol.toLowerCase().includes(s) || t.denom.toLowerCase().includes(s))
  }, [list, search])

  if (!net.testnetOnlyFeatures) {
    return <TestnetOnly title="Swap" feature="Swapping" onClose={onClose} />
  }

  // ---------------------------------------------------------------- token picker
  if (step === 'pick-from' || step === 'pick-to') {
    const other = step === 'pick-from' ? to : from
    return (
      <>
        <SheetHeader title={step === 'pick-from' ? 'You pay' : 'You get'} onBack={() => setStep('form')} />
        <div className="px-4 pb-8">
          <label className="flex h-12 items-center gap-2 rounded-full border bg-surface px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Enter token name or paste denom"
              className="flex-1 bg-transparent outline-none"
              // biome-ignore lint/a11y/noAutofocus: the picker exists to type into
              autoFocus
            />
          </label>
          <ul className="mt-3">
            {filtered.map((t) => {
              const routable =
                !other ||
                t.denom === other ||
                findRoutes(
                  pools.data ?? [],
                  step === 'pick-from' ? t.denom : (other ?? ''),
                  step === 'pick-from' ? (other ?? '') : t.denom,
                ).length > 0
              const h = held(t.denom)
              const id = tokenIdentity(t.denom, t.symbol)
              return (
                <li key={t.denom}>
                  <button
                    type="button"
                    disabled={!routable}
                    onClick={() => {
                      if (step === 'pick-from') {
                        if (t.denom === to) setTo(from)
                        setFrom(t.denom)
                        setAmount('')
                      } else {
                        if (t.denom === from) setFrom(to ?? QOR.denom)
                        setTo(t.denom)
                      }
                      setSearch('')
                      setStep('form')
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-surface disabled:opacity-40"
                  >
                    <TokenIcon token={id} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{t.symbol}</span>
                      <span className="block text-sm text-muted-foreground">
                        {routable ? id.name : `No pool with ${tokenOf(other)?.symbol ?? 'it'}`}
                      </span>
                    </span>
                    {routable ? (
                      <span className="text-right text-sm tabular text-muted-foreground">
                        {formatAmount(h.total, t.decimals)}
                      </span>
                    ) : (
                      <Info className="size-4 text-muted-foreground" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- slippage
  if (step === 'slippage') {
    return (
      <>
        <SheetHeader title="Slippage" onBack={() => setStep('form')} />
        <div className="px-5 pb-8">
          <p className="text-[15px]">
            If the price moves more than this before your swap lands, the chain refuses it and nothing is
            spent.
          </p>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {SLIPPAGES.map((bps) => (
              <button
                key={bps}
                type="button"
                onClick={() => {
                  setSlippage(bps)
                  setCustom('')
                }}
                className={`h-12 rounded-2xl text-[15px] font-semibold ${slippage === bps && !custom ? 'bg-foreground text-background' : 'bg-surface'}`}
              >
                {bps / 100}%
              </button>
            ))}
            <input
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value)
                const n = Number(e.target.value)
                if (n > 0 && n <= 5) setSlippage(Math.round(n * 100))
              }}
              inputMode="decimal"
              placeholder="Custom %"
              className="h-12 rounded-2xl bg-surface text-center text-[15px] outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          {custom && !(Number(custom) > 0 && Number(custom) <= 5) && (
            <p className="mt-2 text-sm text-error">Between 0 and 5%.</p>
          )}
          <PrimaryButton className="mt-8" onClick={() => setStep('form')}>
            Done
          </PrimaryButton>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- result
  if (step === 'result' && outcome) {
    const ok = outcome.status === 'included'
    const cond =
      !ok && outcome.status !== 'unknown'
        ? CONDITIONS[outcome.refusal.condition as keyof typeof CONDITIONS]
        : null
    return (
      <>
        <SheetHeader
          title={ok ? 'Swapped' : outcome.status === 'unknown' ? 'Still checking' : 'Didn’t go through'}
          onClose={onClose}
        />
        <div className="flex flex-1 flex-col items-center px-5 pb-8 text-center">
          <span
            className={`grid size-16 place-items-center rounded-full ${ok ? 'bg-success-muted text-success' : 'bg-error-muted text-error'}`}
          >
            {ok ? <Check className="size-8" /> : <ShieldX className="size-8" />}
          </span>
          <p className="mt-4 font-display text-[30px] leading-tight">
            {q && fromToken ? `${formatAmount(q.amountIn, fromToken.decimals)} ${fromToken.symbol}` : ''} →{' '}
            {q && toToken ? `${formatAmount(q.amountOut, toToken.decimals)} ${toToken.symbol}` : ''}
          </p>
          {ok && (
            <p className="mt-4 inline-flex items-center gap-1.5 text-sm">
              <ShieldCheck className="size-4 text-success" />
              {proof === null
                ? 'Checking the chain’s proof…'
                : proof
                  ? 'QoreChain verified both signatures'
                  : 'Included'}
            </p>
          )}
          {cond && <p className="mt-4 text-sm">{cond.copy}</p>}
          {outcome.status !== 'refused' && (
            <a
              href={net.explorerTx(outcome.hash)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-sm text-link"
            >
              View on the explorer <ExternalLink className="size-3.5" />
            </a>
          )}
          <PrimaryButton className="mt-auto" onClick={onClose}>
            Done
          </PrimaryButton>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- review
  if ((step === 'review' || step === 'approving') && q && fromToken && toToken) {
    return (
      <>
        <SheetHeader title="Review swap" onBack={step === 'review' ? () => setStep('form') : undefined} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <div className="divide-y rounded-3xl bg-surface">
            <Row
              label="You pay"
              value={`${formatAmount(q.amountIn, fromToken.decimals)} ${fromToken.symbol}`}
            />
            <Row
              label="You get at least"
              value={`${formatAmount(built?.minOut ?? minOut, toToken.decimals)} ${toToken.symbol}`}
            />
            <Row
              label="Expected"
              value={`${formatAmount(q.amountOut, toToken.decimals)} ${toToken.symbol}`}
            />
            <Row label="Route" value={pathLabel ?? ''} />
            <Row label="Price impact" value={`${(q.impactBps / 100).toFixed(2)}%`} />
            <Row label="Network fee" value={`${formatAmount(fee, 6)} QOR`} />
          </div>
          {from.startsWith('erc20:') && q.amountIn > bal.main && (
            <p className="mt-3 text-sm text-muted-foreground">
              {formatAmount(q.amountIn - bal.main, fromToken.decimals)} {fromToken.symbol} moves from your EVM
              side first, in the same approval.
            </p>
          )}
          {built && <ReviewDetails gas={built.gas} msgs={built.msgs} />}
          <div className="mt-auto space-y-3 pt-8">
            {error && <Notice tone="warning">{error}</Notice>}
            {step === 'approving' && <p className="text-center text-sm text-muted-foreground">{phase}</p>}
            <PrimaryButton busy={step === 'approving'} onClick={approve}>
              {withLock('Swap')}
            </PrimaryButton>
          </div>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- form
  return (
    <>
      <SheetHeader
        title="Swap"
        onClose={onClose}
        right={
          <button
            type="button"
            onClick={() => setStep('slippage')}
            aria-label="Slippage"
            className="grid size-10 place-items-center rounded-full hover:bg-surface"
          >
            <Settings2 className="size-5" />
          </button>
        }
      />
      <div className="flex flex-1 flex-col px-4 pb-8">
        <div className="rounded-3xl bg-surface p-4">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>You pay</span>
            <span>
              Balance {formatAmount(bal.total, decimals)}{' '}
              <button
                type="button"
                onClick={() => {
                  const max =
                    from === QOR.denom
                      ? bal.total > fee + 10_000n
                        ? bal.total - fee - 10_000n
                        : 0n
                      : bal.total
                  setAmount(formatAmount(max, decimals, decimals).replace(/,/g, ''))
                }}
                className="ml-1 font-semibold text-link"
              >
                Max
              </button>
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(',', '.'))}
              inputMode="decimal"
              placeholder="0"
              aria-label="Amount to pay"
              className="min-w-0 flex-1 bg-transparent font-display text-[36px] outline-none"
            />
            <TokenChip token={fromToken} denom={from} onClick={() => setStep('pick-from')} />
          </div>
          {from === QOR.denom && qorUsd && base ? (
            <p className="text-sm text-muted-foreground">{fiat.format(toUnits(base, 6) * qorUsd)}</p>
          ) : null}
        </div>

        <div className="relative z-10 -my-3 flex justify-center">
          <button
            type="button"
            aria-label="Flip"
            onClick={() => {
              if (!to) return
              setFrom(to)
              setTo(from)
              setAmount('')
            }}
            className="grid size-11 place-items-center rounded-full border-4 border-background bg-surface-2 hover:bg-hover"
          >
            <ArrowDownUp className="size-5" />
          </button>
        </div>

        <div className="rounded-3xl bg-surface p-4">
          <div className="text-sm text-muted-foreground">You get</div>
          <div className="mt-2 flex items-center gap-3">
            <span
              className={`min-w-0 flex-1 truncate font-display text-[36px] ${quote.isFetching || stale ? 'opacity-50' : ''}`}
            >
              {q && toToken ? formatAmount(q.amountOut, toToken.decimals) : '0'}
            </span>
            <TokenChip token={toToken} denom={to} onClick={() => setStep('pick-to')} />
          </div>
          {toToken?.denom === QOR.denom && qorUsd && q ? (
            <p className="text-sm text-muted-foreground">{fiat.format(toUnits(q.amountOut, 6) * qorUsd)}</p>
          ) : null}
        </div>

        {q && fromToken && toToken && (
          <div className="mt-4 divide-y rounded-3xl border">
            <Row
              label="Rate"
              value={rate ? `1 ${fromToken.symbol} = ${rate.toPrecision(5)} ${toToken.symbol}` : '—'}
            />
            <Row
              label="Price impact"
              value={`${(q.impactBps / 100).toFixed(2)}%`}
              tone={
                q.impactBps > MAX_IMPACT_BPS ? 'error' : q.impactBps > WARN_IMPACT_BPS ? 'warning' : undefined
              }
            />
            <Row
              label="At least"
              value={`${formatAmount(minOut, toToken.decimals)} ${toToken.symbol} · ${slippage / 100}% slippage`}
            />
            <Row
              label="Route"
              value={`${pathLabel} · pool ${q.route.map((p) => p.id.toString()).join(', ')}`}
            />
            <Row label="Network fee" value={`${formatAmount(fee, 6)} QOR`} />
          </div>
        )}

        <div className="mt-auto space-y-3 pt-8">
          {reason && (
            <Notice tone="warning">
              {reason}
              {(over || (noFee && base)) && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => sheets.open('add-funds')}
                    className="font-semibold underline"
                  >
                    Add funds
                  </button>
                </>
              )}
            </Notice>
          )}
          {protectFirst && <ProtectFirst state={protectFirst} />}
          <PrimaryButton
            disabled={!canReview}
            busy={(quote.isFetching && !q) || building}
            onClick={async () => {
              if (!account || !q) return
              setBuilding(true)
              try {
                // Only the account's address goes into the messages; the keys sign them later, unchanged.
                setBuilt(
                  await swapMsgs(net, { cosmos: account.qor1 } as UnifiedAccount, q, slippage, bal.main),
                )
                setStep('review')
              } catch {
                setError('The pool’s quote changed. Try again.')
              } finally {
                setBuilding(false)
              }
            }}
          >
            {!base ? 'Enter an amount' : 'Review swap'}
          </PrimaryButton>
        </div>
      </div>
    </>
  )
}

function TokenChip({
  token,
  denom,
  onClick,
}: {
  token?: SwapToken
  denom: string | null
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex shrink-0 items-center gap-2 rounded-full bg-background py-1.5 pr-3 pl-1.5 font-semibold hover:bg-hover"
    >
      {token && denom ? <TokenIcon token={tokenIdentity(denom, token.symbol)} size={28} /> : null}
      {token?.symbol ?? 'Select'}
      <ChevronDown className="size-4 text-muted-foreground" />
    </button>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'warning' | 'error' }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={`text-right tabular ${tone === 'error' ? 'text-error' : tone === 'warning' ? 'text-warning' : ''}`}
      >
        {value}
      </span>
    </div>
  )
}
