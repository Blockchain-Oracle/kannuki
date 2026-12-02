'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  EyeOff,
  MoreVertical,
} from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { PriceChart } from '@/components/wallet/price-chart'
import { TokenIcon } from '@/components/wallet/token-icon'
import { Notice } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { convertErc20 } from '@/lib/chain/msgs'
import { feeFor, GAS } from '@/lib/chain/network'
import { vaultOf } from '@/lib/chain/reads'
import { positions } from '@/lib/chain/staking'
import { signAndSend } from '@/lib/chain/tx'
import { formatAmount, formatWhen, toUnits } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { useFiat, usePrefs } from '@/lib/prefs'
import { qk, useBalances, usePrice } from '@/lib/queries'
import { tokenIdentity } from '@/lib/tokens'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/**
 * One asset: price and chart (QOR), every place it sits in this account (main balance, EVM side, staking, the vault),
 * moving an EVM-side balance to the main side, and its details. The ⋮ menu copies, opens the explorer, or hides it.
 */
export function AssetSheet({ denom, onClose }: { denom: string; onClose: () => void }) {
  const { net, account, withActive } = useWallet()
  const fiat = useFiat()
  const sheets = useSheets()
  const qc = useQueryClient()
  const withLock = useWithLock()
  const [prefs, setPrefs] = usePrefs()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const [hover, setHover] = useState<{ price: number; at: number } | null>(null)
  const [menu, setMenu] = useState(false)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null)
  const row = balances.data?.find((b) => b.denom === denom)
  const token = tokenIdentity(denom, row?.symbol)
  const isQor = denom === 'uqor'
  const usd = isQor ? (price.data?.qor?.usd ?? null) : null
  const shown = hover?.price ?? usd
  const decimals = row?.decimals ?? 6
  const contract = denom.startsWith('erc20:') ? denom.slice(6) : null
  const hidden = prefs.hiddenTokens.includes(denom)

  // QOR also sits in staking and in the savings vault: the same money map the Home total uses.
  const staking = useQuery({
    queryKey: ['positions', net.id, account?.qor1],
    queryFn: () => positions(net, account?.qor1 ?? ''),
    enabled: isQor && Boolean(account),
  })
  const vault = useQuery({
    queryKey: ['vault', net.id, account?.evm],
    queryFn: () => vaultOf(net, account?.evm ?? ''),
    enabled: isQor && Boolean(account) && net.testnetOnlyFeatures,
  })
  const staked = (staking.data?.positions ?? []).reduce((a, p) => a + p.staked, 0n)
  const unbonding = (staking.data?.unbonding ?? []).reduce((a, u) => a + u.amount, 0n)
  const inVault = vault.data ? vault.data.balanceWei / 1_000_000_000_000n : 0n
  const main = row?.main ?? 0n
  const evm = row?.evm ?? 0n
  const total = main + evm + (isQor ? staked + unbonding + inVault : 0n)
  const places: { label: string; amount: bigint; hint?: string }[] = [
    { label: 'Available', amount: main },
    ...(evm > 0n || contract ? [{ label: 'EVM side', amount: evm, hint: 'same account, 0x form' }] : []),
    ...(isQor ? [{ label: 'Staking', amount: staked }] : []),
    ...(isQor && unbonding > 0n ? [{ label: 'Unstaking', amount: unbonding, hint: 'free in 21 days' }] : []),
    ...(isQor && net.testnetOnlyFeatures ? [{ label: 'Savings vault', amount: inVault }] : []),
  ]
  const convertFee = BigInt(feeFor(GAS.convertErc20).amount[0]?.amount ?? '0')
  const qorMain = balances.data?.find((b) => b.denom === 'uqor')?.main ?? 0n

  async function moveToMain() {
    if (!contract || evm === 0n) return
    setBusy(true)
    setNote(null)
    try {
      const outcome = await withActive((acct) =>
        signAndSend(net, acct, [convertErc20(acct, contract, evm.toString())], { gas: GAS.convertErc20 }),
      )
      if (outcome.status === 'included') setNote({ tone: 'success', text: 'Moved to your main balance.' })
      else if (outcome.status === 'unknown') setNote({ tone: 'warning', text: 'Sent; waiting for a block.' })
      else
        setNote({
          tone: 'error',
          text:
            CONDITIONS[outcome.refusal.condition as keyof typeof CONDITIONS]?.copy ?? 'The chain refused it.',
        })
      await qc.invalidateQueries({ queryKey: qk.balances(net.id, account?.qor1 ?? '') })
    } catch (e) {
      setNote({
        tone: 'warning',
        text:
          e instanceof PasskeyError && e.kind === 'cancelled'
            ? 'The prompt was closed. Nothing moved.'
            : 'That didn’t go through. Nothing moved.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SheetHeader
        title={
          <span className="inline-flex items-center gap-2">
            <TokenIcon token={token} size={24} />
            {token.name}
          </span>
        }
        onClose={onClose}
        right={
          <div className="relative flex items-center">
            <button
              type="button"
              aria-label="More"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
              className="grid size-10 place-items-center rounded-full hover:bg-surface"
            >
              <MoreVertical className="size-5" />
            </button>
            {menu && (
              <div className="absolute top-11 right-0 z-20 w-56 rounded-2xl border bg-popover p-1.5 text-sm shadow-xl">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await navigator.clipboard
                      ?.writeText(contract ?? denom)
                      .then(() => true)
                      .catch(() => false)
                    setCopied(ok)
                    setTimeout(() => setCopied(false), 1500)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-hover"
                >
                  {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
                  {copied ? 'Copied' : contract ? 'Copy contract address' : 'Copy denom'}
                </button>
                {contract && (
                  <a
                    href={net.explorerAddress(contract)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 hover:bg-hover"
                  >
                    <ExternalLink className="size-4" /> View on the explorer
                  </a>
                )}
                {!isQor && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrefs({
                        hiddenTokens: hidden
                          ? prefs.hiddenTokens.filter((d) => d !== denom)
                          : [...prefs.hiddenTokens, denom],
                      })
                      setMenu(false)
                      if (!hidden) onClose()
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-hover"
                  >
                    <EyeOff className="size-4" /> {hidden ? 'Show on Home' : 'Hide from Home'}
                  </button>
                )}
              </div>
            )}
          </div>
        }
      />
      <div className="space-y-6 px-5 pb-10">
        {isQor ? (
          <div>
            <p className="font-display text-[44px] leading-none tabular">{fiat.price(shown)}</p>
            <p className="mt-1 h-5 text-sm text-muted-foreground">
              {hover ? formatWhen(new Date(hover.at)) : 'QOR on MEXC'}
            </p>
            <div className="mt-4">
              <PriceChart onHover={setHover} />
            </div>
          </div>
        ) : (
          <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted-foreground">
            {token.testToken
              ? 'Test token: there is no market price for it.'
              : 'No market price for this token yet.'}
          </p>
        )}

        <section>
          <h3 className="text-[15px] font-semibold">Your balance</h3>
          <div className="mt-2 rounded-3xl bg-surface p-4">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-[28px] tabular">
                {formatAmount(total, decimals)} {token.symbol}
              </span>
              <span className="text-muted-foreground tabular">
                {usd === null ? '—' : fiat.format(toUnits(total, decimals) * usd)}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
              {places.map((p) => (
                <div key={p.label} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {p.label}
                    {p.hint && <span className="ml-1.5 text-xs opacity-70">{p.hint}</span>}
                  </dt>
                  <dd className="tabular">{formatAmount(p.amount, decimals)}</dd>
                </div>
              ))}
            </dl>
            {contract && evm > 0n && (
              <div className="mt-3 border-t pt-3">
                <button
                  type="button"
                  disabled={busy || qorMain < convertFee}
                  onClick={moveToMain}
                  className="flex h-11 w-full items-center justify-center rounded-full bg-background text-sm font-semibold hover:bg-surface-2 disabled:opacity-50"
                >
                  {busy ? 'Moving…' : withLock(`Move ${formatAmount(evm, decimals)} to main balance`)}
                </button>
                <p className="mt-2 text-xs text-muted-foreground">
                  {qorMain < convertFee
                    ? `Needs ${formatAmount(convertFee, 6)} QOR for the fee.`
                    : `Sends and swaps do this for you; fee ${formatAmount(convertFee, 6)} QOR.`}
                </p>
              </div>
            )}
          </div>
          {note && (
            <div className="mt-3">
              <Notice tone={note.tone}>{note.text}</Notice>
            </div>
          )}
        </section>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => sheets.open('send', { denom })}
            disabled={main + evm === 0n}
            className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface text-[15px] font-medium hover:bg-surface-2 disabled:opacity-40"
          >
            <ArrowUpRight className="size-5" strokeWidth={1.75} /> Send
          </button>
          <button
            type="button"
            onClick={() => sheets.open('receive')}
            className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface text-[15px] font-medium hover:bg-surface-2"
          >
            <ArrowDownLeft className="size-5" strokeWidth={1.75} /> Receive
          </button>
          <button
            type="button"
            onClick={() => sheets.open('swap', { from: denom })}
            disabled={!net.testnetOnlyFeatures}
            className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface text-[15px] font-medium hover:bg-surface-2 disabled:opacity-40"
          >
            <ArrowLeftRight className="size-5" strokeWidth={1.75} /> Swap
          </button>
        </div>

        <section>
          <h3 className="text-[15px] font-semibold">Token details</h3>
          <dl className="mt-2 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Denom</dt>
              <dd className="truncate font-mono text-xs">{denom}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Decimals</dt>
              <dd className="tabular">{decimals}</dd>
            </div>
            {contract && (
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Contract</dt>
                <dd>
                  <a
                    href={net.explorerAddress(contract)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-xs text-link"
                  >
                    {contract.slice(0, 8)}…{contract.slice(-6)} <ExternalLink className="size-3" />
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </section>
      </div>
    </>
  )
}
