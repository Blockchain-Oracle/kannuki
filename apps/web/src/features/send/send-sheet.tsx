'use client'

/**
 * Send (product-fidelity/flows.md §0 and §2): asset → recipient and amount on one screen → readable review →
 * Face ID (both keys) → receipt with the chain's proof. Refusals come back as plain words with their fix.
 * Fest tokens held on the EVM side are moved to the main side inside the same approval when needed.
 */
import type { UnifiedAccount } from '@qorechain/sdk'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpDown, Check, ExternalLink, ShieldCheck, ShieldX, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FundArt } from '@/components/brand/fund-art'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ProtectFirst, useProtectFirst } from '@/components/wallet/protect-first'
import { ReviewDetails } from '@/components/wallet/review-details'
import { TokenIcon } from '@/components/wallet/token-icon'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { shortAddress } from '@/lib/chain/account'
import { allowanceSpentToday, allowanceState, payFromAllowance } from '@/lib/chain/allowance'
import { bankSend, convertErc20, ibcTransfer } from '@/lib/chain/msgs'
import { feeFor, GAS } from '@/lib/chain/network'
import { txProof } from '@/lib/chain/reads'
import type { TxOutcome } from '@/lib/chain/tx'
import { signAndSend } from '@/lib/chain/tx'
import { type Contact, handlePin, listContacts, pinHandle, saveContact } from '@/lib/contacts'
import { formatAmount, normaliseAmount, parseAmount, toUnits } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { useFiat } from '@/lib/prefs'
import { type AssetBalance, qk, useBalances, usePrice } from '@/lib/queries'
import { parseRecipient, type Recipient } from '@/lib/recipients'
import { tokenIdentity } from '@/lib/tokens'
import { Lock, lockName, useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

type Step = 'asset' | 'form' | 'review' | 'approving' | 'result'
/** Left for fees when sending QOR with Max. */
const QOR_FEE_RESERVE = 60_000n

export function SendSheet({
  denom: initialDenom,
  to: initialTo,
  amount: initialAmount,
  network: askedNetwork,
  onClose,
}: {
  denom?: string
  /** Pre-filled by the command bar or a request link; the person still reviews everything. */
  to?: string
  amount?: string
  /** The network a request link was made for: it is never paid on the other one. */
  network?: string
  onClose: () => void
}) {
  const withLock = useWithLock()
  const fiat = useFiat()
  const { net, account, wallet, withActive } = useWallet()
  const qc = useQueryClient()
  const sheets = useSheets()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const contacts = useQuery({ queryKey: ['contacts'], queryFn: listContacts })
  const allowance = useQuery({
    queryKey: ['allowance', net.id, account?.qor1],
    queryFn: () => allowanceState(net, account?.qor1 ?? ''),
    enabled: Boolean(account) && net.testnetOnlyFeatures,
  })
  const allowanceSpent = useQuery({
    queryKey: ['allowance-spent', net.id, account?.qor1],
    queryFn: () => allowanceSpentToday(net, account?.qor1 ?? ''),
    enabled: Boolean(allowance.data?.on),
  })
  const relay = useQuery({
    queryKey: ['relay'],
    queryFn: async () => (await fetch('/api/relay').then((r) => r.json())) as { available?: boolean },
    enabled: Boolean(allowance.data?.on),
    staleTime: 30_000,
  })
  const [faceIdInstead, setFaceIdInstead] = useState(false)
  // The amount as it stood when Review opened: what is shown there is what gets signed, whatever a live price does.
  const [frozen, setFrozen] = useState<bigint | null>(null)
  const [viaAllowance, setViaAllowance] = useState(false)
  const [step, setStep] = useState<Step>(initialDenom ? 'form' : 'asset')
  const [denom, setDenom] = useState<string | undefined>(initialDenom)
  const [to, setTo] = useState(initialTo ?? '')
  const [recipient, setRecipient] = useState<Recipient | null>(null)
  const [recipientNote, setRecipientNote] = useState<string | null>(null)
  const [pinChanged, setPinChanged] = useState<{ was: string; now: string } | null>(null)
  const [amount, setAmount] = useState(initialAmount ?? '')
  const [inUsd, setInUsd] = useState(false)
  const [phase, setPhase] = useState('')
  const [outcome, setOutcome] = useState<TxOutcome | null>(null)
  const [proof, setProof] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [naming, setNaming] = useState(false)
  const [contactName, setContactName] = useState('')

  const rows = (balances.data ?? []).filter((b) => b.main + b.evm > 0n)
  const asset: AssetBalance | undefined = balances.data?.find((b) => b.denom === denom)
  const token = denom ? tokenIdentity(denom, asset?.symbol) : null
  const decimals = asset?.decimals ?? 6
  const qorUsd = price.data?.qor?.usd ?? null
  const priced = denom === 'uqor' && qorUsd !== null
  const total = asset ? asset.main + asset.evm : 0n

  // Recipient: parse as typed; resolve @handles through the verified registry route and check this device's pin.
  useEffect(() => {
    setRecipient(null)
    setPinChanged(null)
    const p = parseRecipient(to)
    if (p.ok === true) {
      setRecipientNote(p.recipient.kind === 'qor' ? (p.recipient.label ?? null) : null)
      if (p.recipient.kind === 'qor' && p.recipient.qor1 === account?.qor1)
        setRecipientNote('That’s this account.')
      else setRecipient(p.recipient)
      return
    }
    if (p.ok === false) {
      setRecipientNote(p.reason || null)
      return
    }
    setRecipientNote(`Looking up @${p.handle}…`)
    const handle = p.handle
    const ctrl = new AbortController()
    fetch(`/api/handle?name=${encodeURIComponent(handle)}`, { signal: ctrl.signal })
      .then(async (r) => {
        const body = (await r.json()) as { qor1?: string; error?: string }
        if (!body.qor1) {
          setRecipientNote(
            body.error === 'not-found' ? `No one has @${handle}.` : 'Couldn’t verify that handle.',
          )
          return
        }
        const was = await handlePin(handle)
        if (was && was !== body.qor1) setPinChanged({ was, now: body.qor1 })
        setRecipient({ kind: 'handle', handle, qor1: body.qor1 })
        setRecipientNote(`Verified: ${shortAddress(body.qor1)}`)
      })
      .catch(() => undefined)
    return () => ctrl.abort()
  }, [to, account?.qor1])

  const liveBase = useMemo(() => {
    if (!amount) return null
    if (inUsd) {
      // An amount typed in dollars is never read as QOR: with no price there is nothing to review.
      if (!priced || !qorUsd) return null
      const typed = normaliseAmount(amount)
      const qor = typed === null ? Number.NaN : Number(typed) / qorUsd
      return Number.isFinite(qor) && qor > 0 ? parseAmount(qor.toFixed(6), 6) : null
    }
    return parseAmount(amount, decimals)
  }, [amount, inUsd, priced, qorUsd, decimals])
  const base = step === 'form' || step === 'asset' ? liveBase : (frozen ?? liveBase)
  // A request made for the other network (a testnet request opened while on mainnet, or the reverse).
  const wrongNetwork =
    (askedNetwork === 'testnet' || askedNetwork === 'mainnet') && askedNetwork !== net.id
      ? askedNetwork
      : null

  const isIbc = recipient?.kind === 'ibc'
  const needsConvert =
    asset && base !== null && denom?.startsWith('erc20:') && base > asset.main ? base - asset.main : 0n
  const gas = (isIbc ? GAS.ibcTransfer : GAS.bankSend) + (needsConvert > 0n ? GAS.convertErc20 : 0)
  const feeUqor = BigInt(feeFor(gas).amount[0].amount)
  const qorBalance = balances.data?.find((b) => b.denom === 'uqor')?.main ?? 0n
  const overBalance = base !== null && base > total
  const noFee = qorBalance < feeUqor + (denom === 'uqor' ? (base ?? 0n) : 0n)
  const ibcBlocked = isIbc && (denom?.startsWith('erc20:') || !net.testnetOnlyFeatures)
  const protectFirst = useProtectFirst()
  const canReview = Boolean(
    recipient && base && base > 0n && !overBalance && !noFee && !ibcBlocked && !wrongNetwork && !protectFirst,
  )
  /** A plain QOR payment inside today's allowance: it can go through Kannuki's relayer without Face ID. */
  const allowanceLeft =
    allowance.data?.on && allowanceSpent.data !== undefined && allowance.data.daily > allowanceSpent.data
      ? allowance.data.daily - allowanceSpent.data
      : 0n
  const allowanceFits = Boolean(
    allowance.data?.on &&
      relay.data?.available &&
      denom === 'uqor' &&
      recipient &&
      recipient.kind !== 'ibc' &&
      base &&
      base <= allowance.data.perTx &&
      base <= allowanceLeft,
  )
  // A recipient that arrived filled in (a link, a scanned code, Ask Kannuki) is never paid without the lock: a
  // link someone sends you must not be two taps away from spending the allowance.
  const useAllowance = allowanceFits && !faceIdInstead && !initialTo

  function setMax() {
    if (!asset) return
    const max = denom === 'uqor' ? (total > QOR_FEE_RESERVE ? total - QOR_FEE_RESERVE : 0n) : total
    setInUsd(false)
    setAmount(formatAmount(max, decimals, decimals).replace(/,/g, ''))
  }

  async function payViaAllowance() {
    if (!account || !recipient || recipient.kind === 'ibc' || !base) return
    setStep('approving')
    setError(null)
    setPhase('Sending from your allowance…')
    const r = await payFromAllowance(net, account.qor1, recipient.qor1, base)
    if (r.status === 'refused') {
      // Over the limit, frozen, relayer paused…: back to the review with the reason; Face ID still works.
      setFaceIdInstead(true)
      setStep('review')
      setError(
        CONDITIONS[r.condition as keyof typeof CONDITIONS]?.copy ?? 'The allowance couldn’t pay this one.',
      )
      return
    }
    setViaAllowance(true)
    setOutcome(
      r.status === 'included'
        ? { status: 'included', hash: r.hash, height: 0, gasUsed: 0 }
        : { status: 'unknown', hash: r.hash },
    )
    setStep('result')
    if (r.status === 'included') {
      if (recipient.kind === 'handle') await pinHandle(recipient.handle, recipient.qor1)
      txProof(net, r.hash).then((p) => setProof(p?.hybridVerified ?? false))
    }
    await qc.invalidateQueries({ queryKey: qk.balances(net.id, account.qor1) })
    await qc.invalidateQueries({ queryKey: ['allowance-spent', net.id, account.qor1] })
  }

  async function approve() {
    if (!account || !recipient || !base || !denom) return
    setStep('approving')
    setError(null)
    setPhase(`Waiting for ${lockName()}…`)
    try {
      const result = await withActive(async (acct) => {
        const msgs = []
        if (needsConvert > 0n && denom.startsWith('erc20:'))
          msgs.push(convertErc20(acct, denom.slice(6), needsConvert.toString()))
        const coin = { denom, amount: base.toString() }
        if (recipient.kind === 'ibc')
          msgs.push(ibcTransfer(acct.cosmos, recipient.channel, recipient.address, coin))
        else msgs.push(bankSend(acct.cosmos, recipient.qor1, [coin]))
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
      if (result.status === 'included') {
        if (recipient.kind === 'handle') await pinHandle(recipient.handle, recipient.qor1)
        txProof(net, result.hash).then((p) => setProof(p?.hybridVerified ?? false))
      }
      await qc.invalidateQueries({ queryKey: qk.balances(net.id, account.qor1) })
      await qc.invalidateQueries({ queryKey: ['history', net.id, account.qor1] })
    } catch (e) {
      setStep('review')
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed. Nothing was sent.'
          : e instanceof Error && /phone|public wallet/i.test(e.message)
            ? e.message
            : 'The lock didn’t open. Nothing was sent.',
      )
    }
  }

  const toLabel = recipient
    ? recipient.kind === 'handle'
      ? `@${recipient.handle}`
      : recipient.kind === 'ibc'
        ? shortAddress(recipient.address)
        : (contacts.data?.find((c) => c.address === recipient.qor1)?.name ??
          wallet?.accounts.find((a) => a.qor1 === recipient.qor1)?.name ??
          shortAddress(recipient.qor1))
    : ''
  const amountLabel = base && token ? `${formatAmount(base, decimals)} ${token.symbol}` : ''
  const usdLabel = base && priced && qorUsd ? fiat.format(toUnits(base, 6) * qorUsd) : null

  // ---------------------------------------------------------------- asset
  if (step === 'asset') {
    return (
      <>
        <SheetHeader title="Send" onClose={onClose} />
        <div className="px-3 pb-8">
          {rows.length === 0 && !balances.isLoading && (
            <div className="flex flex-col items-center px-3 py-8 text-center">
              <FundArt className="h-20 w-auto" />
              <p className="mt-4 text-[17px] font-semibold">Nothing to send yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add test QOR first, free, then come back to send.
              </p>
              <button
                type="button"
                onClick={() => sheets.open('add-funds')}
                className="mt-5 h-12 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
              >
                Add funds
              </button>
            </div>
          )}
          {rows.map((b) => {
            const t = tokenIdentity(b.denom, b.symbol)
            return (
              <button
                key={b.denom}
                type="button"
                onClick={() => {
                  setDenom(b.denom)
                  setStep('form')
                }}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-hover"
              >
                <TokenIcon token={t} />
                <span className="flex-1">
                  <span className="block font-semibold">{t.name}</span>
                  <span className="block text-[13px] text-muted-foreground">{t.symbol}</span>
                </span>
                <span className="text-right tabular">
                  {formatAmount(b.main + b.evm, b.decimals)} {t.symbol}
                </span>
              </button>
            )
          })}
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- form
  if (step === 'form' && token) {
    const suggestions: { label: string; address: string }[] = [
      ...(wallet?.accounts
        .filter((a) => a.qor1 !== account?.qor1)
        .map((a) => ({ label: a.name, address: a.qor1 })) ?? []),
      ...((contacts.data ?? []) as Contact[]).map((c) => ({ label: c.name, address: c.address })),
    ].filter(
      (s) => !to || s.label.toLowerCase().includes(to.toLowerCase()) || s.address.includes(to.toLowerCase()),
    )
    return (
      <>
        <SheetHeader
          title="Send"
          onBack={initialDenom ? undefined : () => setStep('asset')}
          onClose={onClose}
        />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <div className="flex flex-col items-center">
            <TokenIcon token={token} size={48} />
            <p className="mt-2 font-semibold">{token.symbol}</p>
          </div>
          <label className="mt-6 block">
            <span className="text-sm font-medium">To</span>
            <input
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="qor1…, 0x…, @handle or another chain’s address"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="none"
              className="mt-1 h-12 w-full rounded-xl bg-surface px-4 text-[15px] outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          {recipientNote && (
            <p className={`mt-1.5 text-xs ${recipient ? 'text-success' : 'text-muted-foreground'}`}>
              {recipientNote}
            </p>
          )}
          {pinChanged && (
            <Notice tone="warning">
              This handle pointed to {shortAddress(pinChanged.was)} when you last paid it; now it says{' '}
              {shortAddress(pinChanged.now)}. Check with them before sending.
            </Notice>
          )}
          {recipient?.kind === 'ibc' && (
            <p className="mt-2 rounded-xl bg-warning-muted px-3 py-2 text-xs text-warning">
              To {recipient.chain} over IBC ({recipient.channel}). A relayer carries it across; the public one
              has been quiet lately, so it can take a while or time out and come back.
            </p>
          )}
          {!recipient && suggestions.length > 0 && (
            <div className="mt-2 rounded-2xl bg-surface p-1">
              {suggestions.slice(0, 5).map((s) => (
                <button
                  key={s.address}
                  type="button"
                  onClick={() => setTo(s.address)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-hover"
                >
                  <span className="font-medium">{s.label}</span>
                  <span className="font-mono text-xs text-muted-foreground">{shortAddress(s.address)}</span>
                </button>
              ))}
            </div>
          )}

          <label className="mt-6 block">
            <span className="text-sm font-medium">Amount</span>
            <span className="mt-1 flex h-14 items-center rounded-xl bg-surface px-4 focus-within:ring-2 focus-within:ring-ring">
              {inUsd && <span className="font-display text-[26px]">$</span>}
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                placeholder="0"
                className="w-full bg-transparent font-display text-[26px] outline-none"
              />
              {priced ? (
                <button
                  type="button"
                  onClick={() => setInUsd((v) => !v)}
                  className="inline-flex items-center gap-1 text-sm font-semibold"
                >
                  {inUsd ? 'USD' : token.symbol} <ArrowUpDown className="size-3.5" />
                </button>
              ) : (
                <span className="text-sm font-semibold">{token.symbol}</span>
              )}
            </span>
          </label>
          <div className="mt-1.5 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {inUsd ? (base ? `${formatAmount(base, 6)} QOR` : '') : (usdLabel ?? '')}
            </span>
            <span className="text-muted-foreground">
              {formatAmount(total, decimals)} {token.symbol} available{' '}
              <button type="button" onClick={setMax} className="ml-1 font-semibold text-link">
                Max
              </button>
            </span>
          </div>
          {overBalance && <p className="mt-2 text-sm text-warning">{CONDITIONS.insufficient.copy}</p>}
          {!overBalance && noFee && base && (
            <p className="mt-2 text-sm text-warning">{CONDITIONS['no-funds-for-fee'].copy}</p>
          )}
          {ibcBlocked && (
            <p className="mt-2 text-sm text-warning">
              Only QOR and IBC tokens can go to another chain, on testnet.
            </p>
          )}
          {wrongNetwork && (
            <p className="mt-2 text-sm text-warning">
              This request was made for {wrongNetwork === 'mainnet' ? 'Mainnet' : 'Testnet'}, and you are on{' '}
              {net.id === 'mainnet' ? 'Mainnet' : 'Testnet'}.{' '}
              <button
                type="button"
                onClick={() => sheets.open('network')}
                className="font-semibold underline"
              >
                Switch network
              </button>{' '}
              to pay it.
            </p>
          )}
          {needsConvert > 0n && (
            <p className="mt-2 text-xs text-muted-foreground">
              {formatAmount(needsConvert, decimals)} {token.symbol} comes from the EVM side first, in the same
              approval.
            </p>
          )}

          <div className="mt-auto space-y-3 pt-8">
            {protectFirst && <ProtectFirst state={protectFirst} />}
            <PrimaryButton
              disabled={!canReview}
              onClick={() => {
                setFrozen(liveBase)
                setStep('review')
              }}
            >
              {!to ? 'Enter a recipient' : !base ? 'Enter an amount' : 'Review'}
            </PrimaryButton>
          </div>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- review / approving
  if ((step === 'review' || step === 'approving') && token && recipient && base) {
    return (
      <>
        <SheetHeader title="Review" onBack={step === 'review' ? () => setStep('form') : undefined} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <p className="text-sm text-muted-foreground">Sending</p>
          <div className="mt-1 flex items-center justify-between">
            <span className="font-display text-[44px] leading-none">{amountLabel}</span>
            <TokenIcon token={token} size={44} />
          </div>
          {usdLabel && <p className="mt-1 text-muted-foreground">{usdLabel}</p>}
          <div className="mt-6 divide-y rounded-3xl bg-surface">
            <div className="flex justify-between gap-4 p-4">
              <span className="text-muted-foreground">From</span>
              <span className="text-right font-medium">{account?.name}</span>
            </div>
            <div className="flex justify-between gap-4 p-4">
              <span className="text-muted-foreground">To</span>
              <span className="text-right">
                <span className="block font-medium">{toLabel}</span>
                {/* The whole address, never a shortened one: this is the line a person checks. */}
                <span className="block max-w-[15rem] font-mono text-xs break-all text-muted-foreground">
                  {recipient.kind === 'ibc' ? recipient.address : recipient.qor1}
                </span>
              </span>
            </div>
            <div className="flex justify-between gap-4 p-4">
              <span className="text-muted-foreground">Network</span>
              <span className="font-medium">
                {net.id === 'mainnet' ? 'QoreChain Mainnet' : 'QoreChain Testnet'}
                {recipient.kind === 'ibc' ? ` → ${recipient.chain}` : ''}
              </span>
            </div>
            <div className="flex justify-between gap-4 p-4">
              <span className="text-muted-foreground">Network fee</span>
              <span className="text-right tabular">
                {useAllowance ? 'Paid by Kannuki' : `${formatAmount(feeUqor, 6)} QOR`}
                {!useAllowance && qorUsd ? (
                  <span className="block text-xs text-muted-foreground">
                    {fiat.format(toUnits(feeUqor, 6) * qorUsd)}
                  </span>
                ) : null}
              </span>
            </div>
          </div>
          {!useAllowance && (
            <ReviewDetails
              gas={gas}
              msgs={
                account && denom
                  ? [
                      ...(needsConvert > 0n && denom.startsWith('erc20:')
                        ? [
                            convertErc20(
                              { cosmos: account.qor1 } as UnifiedAccount,
                              denom.slice(6),
                              needsConvert.toString(),
                            ),
                          ]
                        : []),
                      recipient.kind === 'ibc'
                        ? ibcTransfer(account.qor1, recipient.channel, recipient.address, {
                            denom,
                            amount: base.toString(),
                          })
                        : bankSend(account.qor1, recipient.qor1, [{ denom, amount: base.toString() }]),
                    ]
                  : undefined
              }
              lines={[
                ...(needsConvert > 0n
                  ? [
                      `Move ${formatAmount(needsConvert, decimals)} ${token.symbol} from the EVM side to the main side`,
                    ]
                  : []),
                recipient.kind === 'ibc'
                  ? `Send ${amountLabel} to ${shortAddress(recipient.address)} on ${recipient.chain} (IBC ${recipient.channel})`
                  : `Send ${amountLabel} to ${shortAddress(recipient.qor1)}`,
              ]}
            />
          )}
          {useAllowance ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-success" /> From your daily allowance:{' '}
              {formatAmount(allowanceLeft - base, 6)} QOR left today after this. Kannuki pays the fee.
            </p>
          ) : (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-success" /> Approved with both keys: your 12 words and your{' '}
              <Lock noun />.
            </p>
          )}
          <div className="mt-auto space-y-3 pt-8">
            {error && <Notice tone="warning">{error}</Notice>}
            {step === 'approving' && <p className="text-center text-sm text-muted-foreground">{phase}</p>}
            {useAllowance ? (
              <>
                <PrimaryButton busy={step === 'approving'} onClick={payViaAllowance}>
                  Pay without <Lock />
                </PrimaryButton>
                {step === 'review' && (
                  <button
                    type="button"
                    onClick={() => setFaceIdInstead(true)}
                    className="h-11 w-full text-sm font-semibold text-link"
                  >
                    {withLock('Approve')} instead
                  </button>
                )}
              </>
            ) : (
              <PrimaryButton busy={step === 'approving'} onClick={approve}>
                {withLock('Approve')}
              </PrimaryButton>
            )}
          </div>
        </div>
      </>
    )
  }

  // ---------------------------------------------------------------- result
  if (step === 'result' && outcome) {
    const ok = outcome.status === 'included'
    const refused = outcome.status === 'refused'
    const cond =
      !ok && outcome.status !== 'unknown'
        ? CONDITIONS[outcome.refusal.condition as keyof typeof CONDITIONS]
        : null
    const isContact =
      recipient && recipient.kind !== 'ibc' && contacts.data?.some((c) => c.address === recipient.qor1)
    return (
      <>
        <SheetHeader
          title={
            ok
              ? 'Sent'
              : refused
                ? 'Refused'
                : outcome.status === 'unknown'
                  ? 'Still checking'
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
          <p className="mt-4 font-display text-[36px] leading-none">{amountLabel}</p>
          <p className="mt-1 text-muted-foreground">to {toLabel}</p>
          {ok && (
            <p className="mt-4 inline-flex items-center gap-1.5 text-sm">
              <ShieldCheck className="size-4 text-success" />
              {proof === null
                ? 'Checking the chain’s proof…'
                : proof
                  ? viaAllowance
                    ? 'Paid from your allowance; QoreChain verified the relayer’s two signatures'
                    : 'QoreChain verified both signatures'
                  : 'Included'}
            </p>
          )}
          {!ok && cond && <p className="mt-4 text-sm">{cond.copy}</p>}
          {outcome.status === 'failed' && (
            <p className="mt-1 text-xs text-muted-foreground">
              The money didn’t move; the network fee was charged.
            </p>
          )}
          {outcome.status === 'unknown' && (
            <p className="mt-4 text-sm">It was sent. Activity shows it as soon as a block includes it.</p>
          )}
          {'hash' in outcome && outcome.hash && outcome.status !== 'refused' && (
            <a
              href={net.explorerTx(outcome.hash)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 font-mono text-xs text-link"
            >
              {outcome.hash.slice(0, 16)}… <ExternalLink className="size-3" />
            </a>
          )}
          <div className="mt-auto w-full space-y-3 pt-8">
            {ok && recipient && recipient.kind !== 'ibc' && !isContact && !saved && !naming && (
              <button
                type="button"
                onClick={() => setNaming(true)}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-surface font-semibold hover:bg-surface-2"
              >
                <UserPlus className="size-4" /> Save as contact
              </button>
            )}
            {naming && recipient && recipient.kind !== 'ibc' && !saved && (
              <form
                className="flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!contactName.trim()) return
                  await saveContact({ name: contactName.trim(), address: recipient.qor1 })
                  await qc.invalidateQueries({ queryKey: ['contacts'] })
                  setSaved(true)
                }}
              >
                <input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Name, e.g. Mama"
                  maxLength={40}
                  className="h-12 flex-1 rounded-xl bg-surface px-4 outline-none focus:ring-2 focus:ring-ring"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
                >
                  Save
                </button>
              </form>
            )}
            {saved && <p className="text-sm text-success">Saved to contacts.</p>}
            <PrimaryButton onClick={onClose}>Done</PrimaryButton>
          </div>
        </div>
      </>
    )
  }

  return null
}
