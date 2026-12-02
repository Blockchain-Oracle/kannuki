'use client'

/**
 * The savings vault: start saving (one approval), deposit, withdraw (instant within today's limit, otherwise a 24 h
 * wait you can cancel), and pending withdrawals with a countdown. Every owner action carries an ML-DSA-87 signature
 * the vault checks on chain.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, ExternalLink, PiggyBank, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ProtectFirst, useProtectFirst } from '@/components/wallet/protect-first'
import { TestnetOnly } from '@/components/wallet/testnet-only'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { vaultOf } from '@/lib/chain/reads'
import type { TxOutcome } from '@/lib/chain/tx'
import {
  cancel,
  deposit,
  release,
  setDailyLimit,
  startSaving,
  vaultState,
  WEI_PER_UQOR,
  withdraw,
} from '@/lib/chain/vault'
import { formatAmount, parseAmount } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { qk, useBalances } from '@/lib/queries'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'

type Tab = 'deposit' | 'withdraw' | 'pending' | 'limit'

function Countdown({ at }: { at: number }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, at - now)
  const h = Math.floor(left / 3600)
  const m = Math.floor((left % 3600) / 60)
  const s = left % 60
  return (
    <span className="tabular">
      {left === 0 ? 'ready' : `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`}
    </span>
  )
}

/** Left in the account when depositing: the deposit's own fee plus what a withdrawal costs later (0.12 QOR). */
const KEEP_FOR_FEES = 200_000n

export function VaultSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { net, account, withActive } = useWallet()
  const protectFirst = useProtectFirst()
  const qc = useQueryClient()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const vaultAddr = useQuery({
    queryKey: ['vault', net.id, account?.evm],
    queryFn: () => vaultOf(net, account?.evm ?? ''),
    enabled: Boolean(account),
  })
  const state = useQuery({
    queryKey: ['vault-state', net.id, vaultAddr.data?.address],
    queryFn: () => vaultState(net, vaultAddr.data?.address ?? ''),
    enabled: Boolean(vaultAddr.data?.address),
    refetchInterval: 10_000,
  })
  const [tab, setTab] = useState<Tab>('deposit')
  const [amount, setAmount] = useState('')
  const [limit, setLimit] = useState('1')
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState('')
  const [note, setNote] = useState<{
    tone: 'success' | 'error' | 'warning'
    text: string
    hash?: string
  } | null>(null)
  const qor = balances.data?.find((b) => b.denom === 'uqor')?.main ?? 0n
  const base = parseAmount(amount, 6)

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['vault', net.id, account?.evm] }),
      qc.invalidateQueries({ queryKey: ['vault-state'] }),
      qc.invalidateQueries({ queryKey: qk.balances(net.id, account?.qor1 ?? '') }),
    ])
  }

  function explain(o: TxOutcome): { tone: 'success' | 'error' | 'warning'; text: string; hash?: string } {
    if (o.status === 'included') return { tone: 'success', text: 'Done.', hash: o.hash }
    if (o.status === 'unknown') return { tone: 'warning', text: 'Sent; waiting for a block.', hash: o.hash }
    const c = CONDITIONS[o.refusal.condition as keyof typeof CONDITIONS]
    return {
      tone: 'error',
      text: c?.copy ?? 'Refused by the chain.',
      hash: o.status === 'failed' ? o.hash : undefined,
    }
  }

  async function run(fn: Parameters<typeof withActive>[0]) {
    setBusy(true)
    setNote(null)
    try {
      await withActive(fn)
    } catch (e) {
      setNote({
        tone: 'warning',
        text:
          e instanceof PasskeyError && e.kind === 'cancelled'
            ? 'The prompt was closed. Nothing was sent.'
            : e instanceof Error
              ? e.message
              : 'Something went wrong.',
      })
    } finally {
      setBusy(false)
      setPhase('')
      await refresh()
    }
  }

  if (!net.testnetOnlyFeatures) {
    return <TestnetOnly title="Savings vault" feature="The savings vault" onClose={onClose} />
  }

  // ------------------------------------------------------------ no vault yet
  if (vaultAddr.isSuccess && !vaultAddr.data) {
    const limitBase = parseAmount(limit, 6)
    return (
      <>
        <SheetHeader title="Start saving" onClose={onClose} />
        <div className="flex flex-1 flex-col px-5 pb-8">
          <PiggyBank className="size-10" />
          <p className="mt-4 text-[17px]">
            A vault only you can open. Small withdrawals are instant; bigger ones wait 24 hours, and you can
            cancel them.
          </p>
          <label className="mt-6 block">
            <span className="text-sm font-medium">First deposit (QOR)</span>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              className="mt-1 h-14 w-full rounded-xl bg-surface px-4 font-display text-[26px] outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <p className="mt-1 text-xs text-muted-foreground">{formatAmount(qor, 6)} QOR available</p>
          <label className="mt-4 block">
            <span className="text-sm font-medium">Instant each day, up to (QOR)</span>
            <input
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              inputMode="decimal"
              className="mt-1 h-12 w-full rounded-xl bg-surface px-4 text-[17px] outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
          <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
            One approval opens a one-time window that only the vault factory can use (one transaction, about
            90 seconds), then creates your vault with the deposit.
          </p>
          <div className="mt-auto space-y-3 pt-8">
            {protectFirst && <ProtectFirst state={protectFirst} />}
            {note && <Notice tone={note.tone}>{note.text}</Notice>}
            {phase && <p className="text-center text-sm text-muted-foreground">{phase}</p>}
            <PrimaryButton
              busy={busy}
              disabled={!base || !limitBase || base + 600_000n > qor || Boolean(protectFirst)}
              onClick={() =>
                run(async (acct) => {
                  const r = await startSaving(net, acct, base ?? 0n, limitBase ?? 0n, setPhase)
                  const want = (limitBase ?? 0n) * WEI_PER_UQOR
                  if (r.window.status !== 'included') setNote(explain(r.window))
                  else if (r.vault && r.vault.dailyLimitWei !== want)
                    setNote({
                      tone: 'warning',
                      text: `Your vault exists, but its daily limit is ${formatAmount(r.vault.dailyLimitWei / WEI_PER_UQOR, 6)} QOR, not what you chose: someone with your 12 words got there first. Only you can take money out. Set the limit back under Limit (lowering applies at once).`,
                    })
                  else if (r.vault && r.deposit && r.deposit.status !== 'included')
                    setNote({
                      tone: 'warning',
                      text: 'Your vault is ready, but the first deposit didn’t go through. Your QOR is still in your account: add it from the vault’s Deposit tab.',
                    })
                  else if (r.created === 'created' && r.vault)
                    setNote({ tone: 'success', text: 'Your vault is ready.', hash: r.window.hash })
                  else if (r.created === 'reverted')
                    setNote({
                      tone: 'error',
                      text: 'The vault wasn’t created, so your QOR stayed in your account. Try again.',
                    })
                  else
                    setNote({
                      tone: 'warning',
                      text: 'The vault is on its way; this page shows it as soon as the chain has it.',
                      hash: r.window.hash,
                    })
                })
              }
            >
              {withLock('Start saving')}
            </PrimaryButton>
          </div>
        </div>
      </>
    )
  }

  const v = state.data
  return (
    <>
      <SheetHeader title="Savings vault" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <p className="text-sm text-muted-foreground">In your vault</p>
        <p className="font-display text-[44px] leading-none tabular">
          {v ? formatAmount(v.balanceWei / WEI_PER_UQOR, 6) : '—'} <span className="text-[22px]">QOR</span>
        </p>
        {v && (
          <p className="mt-1 text-sm text-muted-foreground">
            {formatAmount(v.instantLeftWei / WEI_PER_UQOR, 6)} QOR can leave at once today · limit{' '}
            {formatAmount(v.dailyLimitWei / WEI_PER_UQOR, 6)} QOR
          </p>
        )}
        <div className="mt-5 inline-flex self-start rounded-full bg-surface p-1 text-sm font-semibold">
          {(['deposit', 'withdraw', 'pending', 'limit'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-1.5 capitalize ${tab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
            >
              {t}
              {t === 'pending' && v && v.pending.length > 0 ? ` (${v.pending.length})` : ''}
            </button>
          ))}
        </div>

        {tab === 'limit' && v && (
          <div className="mt-5">
            <label className="block">
              <span className="text-sm font-medium">Instant each day, up to (QOR)</span>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                placeholder={formatAmount(v.dailyLimitWei / WEI_PER_UQOR, 6)}
                className="mt-1 h-14 w-full rounded-xl bg-surface px-4 font-display text-[26px] outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <p className="mt-2 text-sm text-muted-foreground">
              Lowering it applies at once. Raising it waits 24 hours, so a stolen second key can’t lift the
              limit and drain the vault the same day.
            </p>
            {v.raise && (
              <p className="mt-2 flex items-center gap-2 text-sm text-warning">
                <Clock className="size-4" /> Rises to {formatAmount(v.raise.limitWei / WEI_PER_UQOR, 6)} QOR
                in <Countdown at={v.raise.at} />
              </p>
            )}
          </div>
        )}

        {(tab === 'deposit' || tab === 'withdraw') && (
          <label className="mt-5 block">
            <span className="text-sm font-medium">
              {tab === 'deposit' ? 'Add to the vault (QOR)' : 'Take out (QOR)'}
            </span>
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              className="mt-1 h-14 w-full rounded-xl bg-surface px-4 font-display text-[26px] outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        )}
        {tab === 'withdraw' && v && base && base * WEI_PER_UQOR > v.instantLeftWei && (
          <p className="mt-2 flex items-center gap-2 text-sm text-warning">
            <Clock className="size-4" />{' '}
            {CONDITIONS['vault-wait']?.copy ?? 'Over today’s instant limit: this waits 24 hours.'}
          </p>
        )}

        {tab === 'pending' && (
          <ul className="mt-5 space-y-2">
            {v && v.pending.length === 0 && (
              <li className="rounded-2xl bg-surface p-4 text-sm text-muted-foreground">Nothing waiting.</li>
            )}
            {v?.pending.map((p) => {
              const ready = p.releaseAt <= Date.now() / 1000
              return (
                <li key={p.id.toString()} className="rounded-2xl bg-surface p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold tabular">
                      {formatAmount(p.amountWei / WEI_PER_UQOR, 6)} QOR
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {ready ? 'Ready to release' : 'Arrives in '}
                      {!ready && <Countdown at={p.releaseAt} />}
                    </span>
                  </div>
                  {/* Where it pays: a withdrawal you didn't queue shows up here, and Cancel stops it. */}
                  {p.to.toLowerCase() === account?.evm.toLowerCase() ? (
                    <p className="mt-1 text-xs text-muted-foreground">To this account</p>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-warning">
                      To another address: <span className="font-mono break-all">{p.to}</span>. If you didn’t
                      ask for this, cancel it.
                    </p>
                  )}
                  <div className="mt-3 flex gap-2">
                    {ready && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run(async (acct) => setNote(explain(await release(net, acct, v.address, p.id))))
                        }
                        className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                      >
                        Release
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async (acct) => setNote(explain(await cancel(net, acct, v.address, p.id))))
                      }
                      className="rounded-full bg-error-muted px-4 py-2 text-sm font-semibold text-error"
                    >
                      Cancel
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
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
          {tab === 'deposit' && v && (
            <PrimaryButton
              busy={busy}
              disabled={!base || base + KEEP_FOR_FEES > qor}
              onClick={() =>
                run(async (acct) => setNote(explain(await deposit(net, acct, v.address, base ?? 0n))))
              }
            >
              {withLock('Deposit')}
            </PrimaryButton>
          )}
          {tab === 'withdraw' && v && account && (
            <PrimaryButton
              busy={busy}
              disabled={!base || base * WEI_PER_UQOR > v.availableWei}
              onClick={() =>
                run(async (acct) =>
                  setNote(
                    explain(await withdraw(net, acct, v.address, account.evm as `0x${string}`, base ?? 0n)),
                  ),
                )
              }
            >
              {withLock('Withdraw')}
            </PrimaryButton>
          )}
          {tab === 'limit' && v && (
            <PrimaryButton
              busy={busy}
              disabled={base === null}
              onClick={() =>
                run(async (acct) => setNote(explain(await setDailyLimit(net, acct, v.address, base ?? 0n))))
              }
            >
              {withLock('Set the limit')}
            </PrimaryButton>
          )}
        </div>
      </div>
    </>
  )
}
