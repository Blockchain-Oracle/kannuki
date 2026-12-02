'use client'

/**
 * Daily allowance (testnet): small QOR payments go through without Face ID, up to a per-payment cap and a daily limit
 * the chain itself enforces (UTC day). Turn on, see what's left today, renew before the 30-day stop, or freeze.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, ExternalLink, Snowflake } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ArcDial } from '@/components/wallet/arc-dial'
import { TestnetOnly } from '@/components/wallet/testnet-only'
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
import { Lock, lockName, useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

export function AllowanceSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { net, account, withActive } = useWallet()
  const sheets = useSheets()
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
    return <TestnetOnly title="Daily allowance" feature="The daily allowance" onClose={onClose} />
  }

  const perTxBase = parseAmount(perTx, 6)
  const dailyBase = parseAmount(daily, 6)
  // The allowance key lives in this browser and pays with no prompt, so what it can spend in a day has a ceiling here
  // as well as on QoreChain: the dial's 20 QOR, whatever is typed.
  const valid = Boolean(perTxBase && dailyBase && perTxBase <= dailyBase && dailyBase <= 20_000_000n)
  const dailyNumber = Number(daily) || 0
  const perTxNumber = Number(perTx) || 0
  /** The dial's reach; a typed amount can go past it. */
  const DIAL_MAX = 20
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
            ? 'The prompt was closed. Nothing changed.'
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
            {/* What is left today, as the same dial that set it. */}
            <ArcDial
              label="Left today"
              unit="QOR"
              value={left === null ? 0 : Number(left) / 1e6}
              text={left === null ? '—' : formatAmount(left, 6)}
              max={Number(s.daily) / 1e6}
              minLabel="0"
              maxLabel={`${formatAmount(s.daily, 6)} a day`}
            />
            <dl className="mt-5 divide-y rounded-2xl bg-surface text-sm">
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-muted-foreground">Spent today</dt>
                <dd className="font-medium tabular">
                  {spent.data !== undefined ? `${formatAmount(spent.data, 6)} QOR` : '…'}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-muted-foreground">Each payment up to</dt>
                <dd className="font-medium tabular">{formatAmount(s.perTx, 6)} QOR</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <CalendarClock className="size-4" /> Runs for
                </dt>
                <dd className="font-medium">{s.daysLeft} more days</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              Resets at midnight UTC. QoreChain ends every allowance after 30 days; renewing is one approval.
            </p>
            {relay.data && !relay.data.available && (
              <p className="mt-2 text-sm text-warning">{CONDITIONS['relayer-unavailable']?.copy}</p>
            )}
          </>
        ) : (
          <>
            <p className="text-[17px]">
              Small payments with no <Lock noun /> prompt. QoreChain holds the limit, so nobody can spend past
              it.
            </p>
            <div className="mt-5">
              <ArcDial
                label="Each day, up to"
                unit="QOR"
                value={Math.min(dailyNumber, DIAL_MAX)}
                text={daily}
                onText={(t) => {
                  if (/^\d*\.?\d{0,2}$/.test(t) && (Number(t) || 0) <= DIAL_MAX) setDaily(t)
                }}
                min={1}
                max={DIAL_MAX}
                step={0.5}
                minLabel="1"
                maxLabel={`${DIAL_MAX} QOR`}
                onChange={(v) => {
                  setDaily(String(v))
                  // A payment can never be bigger than the day.
                  if (perTxNumber > v) setPerTx(String(v))
                }}
              />
            </div>
            <div className="mt-6 rounded-2xl bg-surface p-4">
              <div className="flex items-baseline justify-between">
                <label htmlFor="allowance-per-payment" className="text-sm font-medium">
                  Each payment, up to
                </label>
                <span className="text-[17px] font-semibold tabular">{perTx || '0'} QOR</span>
              </div>
              <input
                id="allowance-per-payment"
                type="range"
                min={0.5}
                max={Math.max(dailyNumber, 0.5)}
                step={0.5}
                value={Math.min(perTxNumber, Math.max(dailyNumber, 0.5))}
                onChange={(e) => setPerTx(e.target.value)}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-surface-2 accent-foreground"
              />
            </div>
            {!valid && (
              <p className="mt-2 text-sm text-error">A payment can’t be bigger than the day’s limit.</p>
            )}
            {protection.data !== 'protected' && (
              <div className="mt-3">
                <Notice tone="warning">
                  Only a protected account can set one.{' '}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => sheets.open('protect')}
                  >
                    Protect this account
                  </button>
                </Notice>
              </div>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              Resets at midnight UTC and runs for 29 days. The key that signs these lives in this browser and
              can only send QOR within these limits.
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
                        `Frozen on chain. Every payment needs ${lockName()} again.`,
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
