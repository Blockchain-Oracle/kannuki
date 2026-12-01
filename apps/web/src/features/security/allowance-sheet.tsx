'use client'

/**
 * Daily allowance (testnet): small QOR payments go through without Face ID, up to a per-payment cap and a daily limit
 * the chain itself enforces (UTC day). Turn on, see what's left today, renew before the 30-day stop, or freeze.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Snowflake, Wallet } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import {
  allowanceSpentToday,
  allowanceState,
  freezeAllowance,
  linkAllowance,
  RENEW_WITHIN_DAYS,
} from '@/lib/chain/allowance'
import type { TxOutcome } from '@/lib/chain/tx'
import { formatAmount, parseAmount } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { useProtection } from '@/lib/queries'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'

export function AllowanceSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { net, account, withActive } = useWallet()
  const qc = useQueryClient()
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  const state = useQuery({
    queryKey: ['allowance', net.id, account?.qor1],
    queryFn: () => allowanceState(net, account?.qor1 ?? ''),
    enabled: Boolean(account) && net.testnetOnlyFeatures,
  })
  const spent = useQuery({
    queryKey: ['allowance-spent', net.id, account?.qor1],
    queryFn: () => allowanceSpentToday(net, account?.qor1 ?? ''),
    enabled: Boolean(state.data?.on),
    refetchInterval: 15_000,
  })
  const relay = useQuery({
    queryKey: ['relay'],
    queryFn: async () => (await fetch('/api/relay').then((r) => r.json())) as { available?: boolean },
    staleTime: 30_000,
  })
  const [perTx, setPerTx] = useState('2')
  const [daily, setDaily] = useState('5')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{
    tone: 'success' | 'error' | 'warning'
    text: string
    hash?: string
  } | null>(null)

  if (!net.testnetOnlyFeatures) {
    return (
      <>
        <SheetHeader title="Daily allowance" onClose={onClose} />
        <p className="px-5 text-muted-foreground">{CONDITIONS['mainnet-testnet-only']?.copy}</p>
      </>
    )
  }

  const perTxBase = parseAmount(perTx, 6)
  const dailyBase = parseAmount(daily, 6)
  const valid = Boolean(perTxBase && dailyBase && perTxBase <= dailyBase)
  const s = state.data

  function explain(o: TxOutcome | null, okText: string, nothingLeftIsOk = false) {
    if (!o) {
      if (nothingLeftIsOk) setNote({ tone: 'success', text: okText })
      return
    }
    if (o.status === 'included') setNote({ tone: 'success', text: okText, hash: o.hash })
    else if (o.status === 'unknown')
      setNote({ tone: 'warning', text: 'Sent; waiting for a block.', hash: o.hash })
    else
      setNote({
        tone: 'error',
        text: CONDITIONS[o.refusal.condition as keyof typeof CONDITIONS]?.copy ?? 'The chain refused it.',
      })
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setNote(null)
    try {
      await fn()
    } catch (e) {
      setNote({
        tone: 'warning',
        text:
          e instanceof PasskeyError && e.kind === 'cancelled'
            ? 'Face ID was closed. Nothing changed.'
            : e instanceof Error
              ? e.message
              : 'Something went wrong.',
      })
    } finally {
      setBusy(false)
      await qc.invalidateQueries({ queryKey: ['allowance', net.id, account?.qor1] })
    }
  }

  const left = s?.on && spent.data !== undefined ? (s.daily > spent.data ? s.daily - spent.data : 0n) : null

  return (
    <>
      <SheetHeader title="Daily allowance" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {s?.on ? (
          <>
            <p className="text-sm text-muted-foreground">Left today (UTC)</p>
            <p className="font-display text-[44px] leading-none tabular">
              {left === null ? '—' : formatAmount(left, 6)} <span className="text-[22px]">QOR</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {spent.data !== undefined
                ? `${formatAmount(spent.data, 6)} spent of ${formatAmount(s.daily, 6)} QOR today`
                : 'Reading today’s payments…'}{' '}
              · up to {formatAmount(s.perTx, 6)} QOR a payment
            </p>
            <div className="mt-5 rounded-2xl bg-surface p-4 text-sm">
              <p>
                Stops in <span className="font-semibold">{s.daysLeft} days</span>. The chain ends every
                allowance after 30 days; renewing takes one Face ID.
              </p>
              {relay.data && !relay.data.available && (
                <p className="mt-2 text-warning">{CONDITIONS['relayer-unavailable']?.copy}</p>
              )}
            </div>
          </>
        ) : (
          <>
            <Wallet className="size-10" />
            <p className="mt-4 text-[17px]">
              Pay small amounts without Face ID. The chain itself holds the limits: nobody, Kannuki included,
              can spend more.
            </p>
            {protection.data !== 'protected' && (
              <Notice tone="warning">
                Protect this account first: the allowance is linked by a protected account.
              </Notice>
            )}
            <label className="mt-6 block">
              <span className="text-sm font-medium">Up to, per payment (QOR)</span>
              <input
                value={perTx}
                onChange={(e) => setPerTx(e.target.value)}
                inputMode="decimal"
                className="mt-1 h-12 w-full rounded-xl bg-surface px-4 text-[17px] outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <label className="mt-4 block">
              <span className="text-sm font-medium">Up to, per day (QOR)</span>
              <input
                value={daily}
                onChange={(e) => setDaily(e.target.value)}
                inputMode="decimal"
                className="mt-1 h-12 w-full rounded-xl bg-surface px-4 text-[17px] outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            {!valid && (
              <p className="mt-2 text-sm text-error">The per-payment cap can’t be above the daily limit.</p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              The day resets at midnight UTC. A key made in this browser signs these payments; it can only
              send QOR, up to these limits, for 29 days.
            </p>
          </>
        )}

        <div className="mt-auto space-y-3 pt-8">
          {note && (
            <Notice tone={note.tone}>
              {note.text}{' '}
              {note.hash && (
                <a
                  href={net.explorerTx(note.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  View <ExternalLink className="size-3" />
                </a>
              )}
            </Notice>
          )}
          {s?.revokePending && !s.on && (
            <Notice tone="warning">
              Freeze hasn’t reached the chain yet. This browser won’t use the key, but the chain still accepts
              it until the freeze lands.
            </Notice>
          )}
          {s?.on || s?.revokePending ? (
            <>
              {s.on && s.daysLeft <= RENEW_WITHIN_DAYS && (
                <PrimaryButton
                  busy={busy}
                  onClick={() =>
                    run(() =>
                      withActive(async (acct) =>
                        explain(
                          await linkAllowance(net, acct, { perTx: s.perTx, daily: s.daily }),
                          'Renewed for 29 days.',
                        ),
                      ),
                    )
                  }
                >
                  {withLock('Renew')}
                </PrimaryButton>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(() =>
                    withActive(async (acct) =>
                      explain(
                        await freezeAllowance(net, acct),
                        'Frozen on chain. Every payment needs Face ID again.',
                        true,
                      ),
                    ),
                  )
                }
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-error-muted text-[17px] font-semibold text-error disabled:opacity-60"
              >
                <Snowflake className="size-5" /> {withLock(s.revokePending ? 'Freeze again' : 'Freeze')}
              </button>
            </>
          ) : (
            <PrimaryButton
              busy={busy}
              disabled={!valid || protection.data !== 'protected'}
              onClick={() =>
                run(() =>
                  withActive(async (acct) =>
                    explain(
                      await linkAllowance(net, acct, { perTx: perTxBase ?? 0n, daily: dailyBase ?? 0n }),
                      'Allowance on.',
                    ),
                  ),
                )
              }
            >
              {withLock('Turn on')}
            </PrimaryButton>
          )}
        </div>
      </div>
    </>
  )
}
