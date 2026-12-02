'use client'

/**
 * Stake, unstake or move QOR (and lock a new stake for a staking tier). One page, the reference's flow order: choose
 * → amount → review → approve → receipt. Every rate and date shown is the chain's.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ExternalLink, ShieldX } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ProtectFirst, useProtectFirst } from '@/components/wallet/protect-first'
import { ReviewDetails } from '@/components/wallet/review-details'
import { TokenIcon } from '@/components/wallet/token-icon'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { feeFor, QOR } from '@/lib/chain/network'
import {
  moveMsgs,
  positions,
  stakeMsgs,
  tierApr,
  tierLocks,
  unlockEarlyMsgs,
  unstakeMsgs,
  type Validator,
  validatorByAddress,
  validators,
} from '@/lib/chain/staking'
import { signAndSend, type TxOutcome } from '@/lib/chain/tx'
import { formatAmount, parseAmount } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { qk, useBalances } from '@/lib/queries'
import { QOR_IDENTITY } from '@/lib/tokens'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'

type Mode = 'stake' | 'unstake' | 'move'
type Step = 'manage' | 'pick' | 'amount' | 'review' | 'approving' | 'result'
const FEE_RESERVE = 100_000n

export function ValidatorMark({ v, size = 40 }: { v: Pick<Validator, 'moniker'>; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-xl bg-surface-2 font-semibold uppercase"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {v.moniker.slice(0, 1)}
    </span>
  )
}

export function StakeSheet({
  mode: initialMode,
  validator: initialValidator,
  onClose,
}: {
  mode?: Mode | 'manage'
  validator?: string
  onClose: () => void
}) {
  const { net, account, withActive } = useWallet()
  const withLock = useWithLock()
  const qc = useQueryClient()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const vals = useQuery({
    queryKey: ['validators', net.id],
    queryFn: () => validators(net),
    staleTime: 5 * 60_000,
  })
  const pos = useQuery({
    queryKey: ['positions', net.id, account?.qor1],
    queryFn: () => positions(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
  })
  const apr = useQuery({ queryKey: ['tier-apr', net.id], queryFn: () => tierApr(net), staleTime: 5 * 60_000 })
  const locks = useQuery({
    queryKey: ['tier-locks', net.id, account?.qor1],
    queryFn: () => tierLocks(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
  })
  const [mode, setMode] = useState<Mode>(initialMode === 'manage' || !initialMode ? 'stake' : initialMode)
  const [validator, setValidator] = useState<string | undefined>(initialValidator)
  const [target, setTarget] = useState<string | undefined>()
  const [step, setStep] = useState<Step>(
    initialMode === 'manage' && initialValidator ? 'manage' : initialValidator ? 'amount' : 'pick',
  )
  const [amount, setAmount] = useState('')
  const [lock, setLock] = useState<0 | 3 | 6 | 12>(0)
  const [phase, setPhase] = useState('')
  const [outcome, setOutcome] = useState<TxOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [early, setEarly] = useState<bigint | null>(null)

  // A validator that is jailed or out of the active set isn't in the list to choose from, but a position with it
  // must stay manageable: it is looked up by its own address.
  const listed = vals.data?.find((x) => x.address === validator)
  const lookedUp = useQuery({
    queryKey: ['validator', net.id, validator],
    queryFn: () => validatorByAddress(net, validator ?? ''),
    enabled: Boolean(validator) && vals.isSuccess && !listed,
  })
  const v = listed ?? lookedUp.data ?? undefined
  // Stake under a tier lock can't be unstaked or moved until the lock ends (or is ended early).
  const lockedHere = (locks.data?.locks ?? []).filter(
    (l) => l.validator === validator && !l.released && l.ends.getTime() > Date.now(),
  )
  const locked = lockedHere.reduce((sum, l) => sum + l.amount, 0n)
  const t = vals.data?.find((x) => x.address === target)
  const position = pos.data?.positions.find((p) => p.validator === validator)
  const qor = balances.data?.find((b) => b.denom === QOR.denom)?.main ?? 0n
  const base = parseAmount(amount, 6)
  const staked = position?.staked ?? 0n
  const available =
    mode === 'stake' ? (qor > FEE_RESERVE ? qor - FEE_RESERVE : 0n) : staked > locked ? staked - locked : 0n
  const built =
    account && validator && base
      ? mode === 'stake'
        ? stakeMsgs(account.qor1, validator, base, lock)
        : mode === 'unstake'
          ? unstakeMsgs(account.qor1, validator, base)
          : target
            ? moveMsgs(account.qor1, validator, target, base)
            : null
      : null
  const fee = BigInt(feeFor(built?.gas ?? 330_000).amount[0]?.amount ?? '0')
  const minLock = apr.data?.minLock ?? 10_000_000n
  const over = Boolean(base && base > available)
  const noFee = qor < fee + (mode === 'stake' ? (base ?? 0n) : 0n)
  const lockTooSmall = Boolean(lock && base && base < minLock)
  const protectFirst = useProtectFirst()
  const canReview = Boolean(
    base && base > 0n && !over && !noFee && !lockTooSmall && (mode !== 'move' || target) && !protectFirst,
  )
  const tier = apr.data?.tiers.find((x) => x.months === lock)

  async function approve() {
    if (!account || !built) return
    setStep('approving')
    setError(null)
    setPhase('Waiting for your lock…')
    try {
      const result = await withActive((acct) =>
        signAndSend(net, acct, built.msgs, {
          gas: built.gas,
          onPhase: (p) =>
            setPhase(
              p === 'signing'
                ? 'Signing with both keys…'
                : p === 'broadcasting'
                  ? 'Sending to QoreChain…'
                  : 'Waiting for the next block…',
            ),
        }),
      )
      setOutcome(result)
      setStep('result')
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.balances(net.id, account.qor1) }),
        qc.invalidateQueries({ queryKey: ['positions', net.id, account.qor1] }),
        qc.invalidateQueries({ queryKey: ['tier-locks', net.id, account.qor1] }),
        qc.invalidateQueries({ queryKey: ['staking', net.id, account.qor1] }),
      ])
    } catch (e) {
      setStep('review')
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed. Nothing was sent.'
          : e instanceof Error
            ? e.message
            : 'Nothing was sent.',
      )
    }
  }

  /** End one lock early: one approval; the chain takes its penalty and the stake becomes free to unstake or move. */
  async function unlockNow(id: bigint) {
    if (!account) return
    setEarly(id)
    setError(null)
    try {
      const built = unlockEarlyMsgs(account.qor1, id)
      const result = await withActive((acct) => signAndSend(net, acct, built.msgs, { gas: built.gas }))
      if (result.status !== 'included' && result.status !== 'unknown')
        setError(
          CONDITIONS[result.refusal.condition as keyof typeof CONDITIONS]?.copy ??
            'QoreChain refused the early unlock.',
        )
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['tier-locks', net.id, account.qor1] }),
        qc.invalidateQueries({ queryKey: ['positions', net.id, account.qor1] }),
        qc.invalidateQueries({ queryKey: qk.balances(net.id, account.qor1) }),
      ])
    } catch (e) {
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed. Nothing was sent.'
          : 'The lock didn’t open. Nothing was sent.',
      )
    } finally {
      setEarly(null)
    }
  }

  const verb = mode === 'stake' ? 'Stake' : mode === 'unstake' ? 'Unstake' : 'Move'

  // ---------------------------------------------------------------- manage one validator
  if (step === 'manage' && v) {
    return (
      <>
        <SheetHeader title={v.moniker} onClose={onClose} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <div className="flex items-center gap-3">
            <ValidatorMark v={v} size={48} />
            <div>
              <p className="font-semibold">{v.moniker}</p>
              <p className="text-sm text-muted-foreground">
                {(v.commission * 100).toFixed(0)}% commission · {(v.power * 100).toFixed(1)}% of stake
              </p>
            </div>
          </div>
          {v.inactive && (
            <div className="mt-4">
              <Notice tone="warning">
                This validator is {v.inactive} right now, so your stake with it earns nothing. You can unstake
                it or move it to another validator.
              </Notice>
            </div>
          )}
          <div className="mt-5 divide-y rounded-3xl bg-surface text-sm">
            <Row label="Staked with them" value={`${formatAmount(position?.staked ?? 0n, 6)} QOR`} />
            <Row label="Rewards waiting" value={`${formatAmount(position?.rewards ?? 0n, 6)} QOR`} />
            {locked > 0n && <Row label="Locked for a bonus" value={`${formatAmount(locked, 6)} QOR`} />}
          </div>
          {lockedHere.map((l) => (
            <div key={l.id.toString()} className="mt-3 rounded-2xl bg-surface p-4 text-sm">
              <p>
                <span className="font-semibold">{formatAmount(l.amount, 6)} QOR</span> is locked until{' '}
                {l.ends.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.
                Until then it can’t be unstaked or moved.
              </p>
              <button
                type="button"
                disabled={early !== null}
                onClick={() => unlockNow(l.id)}
                className="mt-2 font-semibold text-link disabled:opacity-50"
              >
                {early === l.id
                  ? 'Unlocking…'
                  : `${withLock('Unlock early')}${apr.data ? ` (QoreChain keeps ${(apr.data.earlyPenaltyBps / 100).toFixed(0)}% and the unpaid bonus)` : ''}`}
              </button>
            </div>
          ))}
          {error && step === 'manage' && (
            <div className="mt-3">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          <div className="mt-auto grid grid-cols-3 gap-2 pt-8">
            {(['stake', 'unstake', 'move'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                disabled={m !== 'stake' && !position}
                onClick={() => {
                  setMode(m)
                  setStep(m === 'move' ? 'pick' : 'amount')
                }}
                className="h-14 rounded-2xl bg-surface font-semibold capitalize hover:bg-surface-2 disabled:opacity-40"
              >
                {m === 'stake' ? 'Stake more' : m}
              </button>
            ))}
          </div>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- pick a validator (or a move target)
  if (step === 'pick') {
    const choosingTarget = mode === 'move'
    return (
      <>
        <SheetHeader
          title={choosingTarget ? 'Move to' : 'Choose a validator'}
          onClose={onClose}
          onBack={choosingTarget ? () => setStep('manage') : undefined}
        />
        <div className="px-4 pb-8">
          <p className="px-2 text-sm text-muted-foreground">
            Validators run QoreChain. Your QOR stays yours; they take a commission on the rewards.
          </p>
          <ul className="mt-3">
            {(vals.data ?? [])
              .filter((x) => !choosingTarget || x.address !== validator)
              .map((x) => (
                <li key={x.address}>
                  <button
                    type="button"
                    onClick={() => {
                      if (choosingTarget) setTarget(x.address)
                      else setValidator(x.address)
                      setStep('amount')
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-2 py-3 text-left hover:bg-surface"
                  >
                    <ValidatorMark v={x} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{x.moniker}</span>
                      <span className="block text-sm text-muted-foreground">
                        {(x.commission * 100).toFixed(0)}% commission · {(x.power * 100).toFixed(1)}% of stake
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            {vals.isLoading &&
              [0, 1, 2].map((i) => <li key={i} className="my-2 h-14 animate-pulse rounded-2xl bg-surface" />)}
          </ul>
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
          title={
            ok
              ? mode === 'stake'
                ? 'Staked'
                : mode === 'unstake'
                  ? 'Unstaking'
                  : 'Moved'
              : 'Didn’t go through'
          }
          onClose={onClose}
        />
        <div className="flex flex-1 flex-col items-center px-5 pb-8 text-center">
          <span
            className={`grid size-16 place-items-center rounded-full ${ok ? 'bg-success-muted text-success' : 'bg-error-muted text-error'}`}
          >
            {ok ? <Check className="size-8" /> : <ShieldX className="size-8" />}
          </span>
          <p className="mt-4 font-display text-[32px]">{amount} QOR</p>
          <p className="text-muted-foreground">
            {mode === 'stake'
              ? `with ${v?.moniker}${lock ? `, locked ${lock} months` : ''}`
              : mode === 'unstake'
                ? `from ${v?.moniker}: free in 21 days`
                : `${v?.moniker} → ${t?.moniker}`}
          </p>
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
  if ((step === 'review' || step === 'approving') && v && base) {
    return (
      <>
        <SheetHeader
          title={`Review ${verb.toLowerCase()}`}
          onBack={step === 'review' ? () => setStep('amount') : undefined}
        />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <div className="flex items-center justify-between">
            <span className="font-display text-[44px] leading-none">{amount} QOR</span>
            <TokenIcon token={QOR_IDENTITY} size={44} />
          </div>
          <div className="mt-5 divide-y rounded-3xl bg-surface text-sm">
            <Row label={mode === 'move' ? 'From' : 'Validator'} value={v.moniker} />
            {mode === 'move' && t && <Row label="To" value={t.moniker} />}
            {mode === 'stake' && (
              <Row
                label="Lock"
                value={lock ? `${lock} months, +${((tier?.bonusBps ?? 0) / 100).toFixed(1)}% a year` : 'None'}
              />
            )}
            {mode === 'unstake' && <Row label="Free to use" value="In 21 days (no rewards meanwhile)" />}
            {mode === 'move' && <Row label="Wait" value="None: it keeps earning" />}
            <Row label="Network fee" value={`${formatAmount(fee, 6)} QOR`} />
          </div>
          {built && <ReviewDetails gas={built.gas} msgs={built.msgs} />}
          {lock > 0 && apr.data && (
            <p className="mt-3 text-sm text-muted-foreground">
              Unlocking early costs {(apr.data.earlyPenaltyBps / 100).toFixed(0)}% of the locked stake and the
              unpaid bonus.
            </p>
          )}
          <div className="mt-auto space-y-3 pt-8">
            {error && <Notice tone="warning">{error}</Notice>}
            {step === 'approving' && <p className="text-center text-sm text-muted-foreground">{phase}</p>}
            <PrimaryButton busy={step === 'approving'} onClick={approve}>
              {withLock(verb)}
            </PrimaryButton>
          </div>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- amount
  return (
    <>
      <SheetHeader
        title={`${verb}${v ? ` · ${v.moniker}` : ''}`}
        onClose={onClose}
        onBack={initialMode === 'manage' ? () => setStep('manage') : () => setStep('pick')}
      />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <div className="rounded-3xl bg-surface p-4">
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Amount</span>
            <span>
              {formatAmount(available, 6)} QOR {mode === 'stake' ? 'available' : 'staked'}{' '}
              <button
                type="button"
                onClick={() => setAmount(formatAmount(available, 6, 6).replace(/,/g, ''))}
                className="ml-1 font-semibold text-link"
              >
                Max
              </button>
            </span>
          </div>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(',', '.'))}
            inputMode="decimal"
            placeholder="0"
            aria-label={`Amount to ${verb.toLowerCase()}`}
            className="mt-2 w-full bg-transparent font-display text-[36px] outline-none"
          />
        </div>

        {mode === 'stake' && apr.data?.enabled && (
          <div className="mt-5">
            <p className="text-sm font-medium">Lock for a bonus (optional)</p>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {([0, 3, 6, 12] as const).map((m) => {
                const tr = apr.data?.tiers.find((x) => x.months === m)
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLock(m)}
                    className={`rounded-2xl px-2 py-3 text-center ${lock === m ? 'bg-foreground text-background' : 'bg-surface hover:bg-surface-2'}`}
                  >
                    <span className="block text-[15px] font-semibold">{m ? `${m} mo` : 'None'}</span>
                    <span className="block text-xs opacity-80">
                      {tr ? `+${(tr.bonusBps / 100).toFixed(1)}%` : 'Base'}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Base rewards today: {((apr.data.baseBps ?? 0) / 100).toFixed(2)}% a year (testnet pays fees
              only). Locks need at least {formatAmount(minLock, 6)} QOR.
            </p>
          </div>
        )}
        {mode === 'unstake' && (
          <p className="mt-4 text-sm text-muted-foreground">
            Unstaked QOR is free to use after 21 days and earns nothing meanwhile.
          </p>
        )}

        <div className="mt-auto space-y-3 pt-8">
          {over && (
            <Notice tone="warning">
              More than you have {mode === 'stake' ? 'available' : 'staked here'}.
            </Notice>
          )}
          {!over && noFee && base ? (
            <Notice tone="warning">{CONDITIONS['no-funds-for-fee']?.copy}</Notice>
          ) : null}
          {lockTooSmall && (
            <Notice tone="warning">A lock needs at least {formatAmount(minLock, 6)} QOR.</Notice>
          )}
          {protectFirst && <ProtectFirst state={protectFirst} />}
          <PrimaryButton disabled={!canReview} onClick={() => setStep('review')}>
            {base ? 'Review' : 'Enter an amount'}
          </PrimaryButton>
        </div>
      </div>
    </>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  )
}
