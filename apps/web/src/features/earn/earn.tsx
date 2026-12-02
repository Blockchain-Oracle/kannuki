'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Lock, PiggyBank } from 'lucide-react'
import { useState } from 'react'
import { TokenIcon } from '@/components/wallet/token-icon'
import { CONDITIONS } from '@/lib/availability/conditions'
import { vaultOf } from '@/lib/chain/reads'
import { claimAllMsgs, positions, tierApr, tierLocks, validators } from '@/lib/chain/staking'
import { signAndSend } from '@/lib/chain/tx'
import { formatAmount } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { PasskeyError } from '@/lib/keys/passkey'
import { QOR_IDENTITY } from '@/lib/tokens'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'
import { ValidatorMark } from './stake-sheet'

/** Earn: QOR staked with validators, and the savings vault (24 h wait on big withdrawals). */
export function Earn() {
  const { net, account, withActive } = useWallet()
  const withLock = useWithLock()
  const qc = useQueryClient()
  const sheets = useSheets()
  const t = useT()
  const pos = useQuery({
    queryKey: ['positions', net.id, account?.qor1],
    queryFn: () => positions(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
    refetchInterval: 30_000,
  })
  const vals = useQuery({
    queryKey: ['validators', net.id],
    queryFn: () => validators(net),
    staleTime: 5 * 60_000,
  })
  const apr = useQuery({ queryKey: ['tier-apr', net.id], queryFn: () => tierApr(net), staleTime: 5 * 60_000 })
  const locks = useQuery({
    queryKey: ['tier-locks', net.id, account?.qor1],
    queryFn: () => tierLocks(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
  })
  const [claiming, setClaiming] = useState(false)
  const [claimNote, setClaimNote] = useState<string | null>(null)
  const staked = pos.data?.positions.reduce((s, p) => s + p.staked, 0n) ?? 0n
  const rewards = pos.data?.positions.reduce((s, p) => s + p.rewards, 0n) ?? 0n

  async function claimAll() {
    if (!account || !pos.data) return
    setClaiming(true)
    setClaimNote(null)
    try {
      const withRewards = pos.data.positions.filter((p) => p.rewards > 0n).map((p) => p.validator)
      const { msgs, gas } = claimAllMsgs(account.qor1, withRewards, (locks.data?.claimable ?? 0n) > 0n)
      const o = await withActive((acct) => signAndSend(net, acct, msgs, { gas }))
      setClaimNote(
        o.status === 'included'
          ? 'Claimed: rewards are in your balance.'
          : o.status === 'unknown'
            ? 'Sent; waiting for a block.'
            : (CONDITIONS[o.refusal.condition as keyof typeof CONDITIONS]?.copy ?? 'The chain refused it.'),
      )
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['positions', net.id, account.qor1] }),
        qc.invalidateQueries({ queryKey: ['tier-locks', net.id, account.qor1] }),
      ])
    } catch (e) {
      setClaimNote(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed.'
          : 'Nothing was claimed.',
      )
    } finally {
      setClaiming(false)
    }
  }
  const vault = useQuery({
    queryKey: ['vault', net.id, account?.evm],
    queryFn: () => vaultOf(net, account?.evm ?? ''),
    enabled: Boolean(account),
  })
  const tiers = apr.data?.tiers ?? []
  return (
    <div className="px-4 py-6 lg:px-8">
      <h1 className="px-2 text-[28px] font-semibold lg:px-0">{t('earn.title')}</h1>
      <div className="mt-4 space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        <div className="space-y-4">
          <div className="rounded-3xl bg-surface p-5 lg:rounded-[28px] lg:p-7">
            <p className="flex items-center gap-2 font-semibold">
              <TokenIcon token={QOR_IDENTITY} size={22} /> Staking QOR
            </p>
            {apr.data && (
              <p
                className={`mt-1 text-sm font-medium ${apr.data.baseBps > 0 ? 'text-success' : 'text-muted-foreground'}`}
              >
                {apr.data.baseBps > 0 ? `${(apr.data.baseBps / 100).toFixed(1)}% a year · ` : ''}up to +
                {(Math.max(0, ...apr.data.tiers.map((t) => t.bonusBps)) / 100).toFixed(0)}% a year when locked
              </p>
            )}
            <p className="mt-3 font-display text-[36px] leading-none tabular">
              {pos.data ? formatAmount(staked, 6) : '—'} <span className="text-[20px]">QOR</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {rewards > 0n ? `${formatAmount(rewards, 6)} QOR in rewards` : 'No rewards yet'}
              {locks.data && locks.data.claimable > 0n
                ? ` · ${formatAmount(locks.data.claimable, 6)} QOR tier bonus`
                : ''}
            </p>
            {tiers.length > 0 && (
              <div className="mt-5">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <Lock className="size-4" /> Lock it for a bonus
                </p>
                {/* The longer the lock, the taller the step: the bonus as a staircase, read from QoreChain. */}
                <ul className="mt-3 flex items-end gap-2">
                  {tiers.map((tier) => {
                    const top = Math.max(...tiers.map((x) => x.bonusBps), 1)
                    return (
                      <li key={tier.months} className="flex-1">
                        <div
                          className="flex flex-col justify-between rounded-2xl bg-background p-3.5"
                          style={{ height: `${72 + (tier.bonusBps / top) * 72}px` }}
                        >
                          <span className="text-[22px] leading-none font-semibold tracking-tight tabular">
                            +{(tier.bonusBps / 100).toFixed(1)}%
                          </span>
                          <span className="text-sm text-muted-foreground">{tier.months} months</span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">
                  From 10 QOR. You pick the lock when you stake.
                </p>
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => sheets.open('stake', { mode: 'stake' })}
                className="rounded-full bg-primary px-5 py-2.5 text-[15px] font-semibold text-primary-foreground"
              >
                Stake
              </button>
              {(rewards > 0n || (locks.data?.claimable ?? 0n) > 0n) && (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={claimAll}
                  className="rounded-full bg-background px-5 py-2.5 text-[15px] font-semibold disabled:opacity-50"
                >
                  {claiming ? 'Claiming…' : withLock('Claim')}
                </button>
              )}
            </div>
            {claimNote && <p className="mt-3 text-sm text-muted-foreground">{claimNote}</p>}
          </div>

          {(pos.data?.positions.length ?? 0) > 0 && (
            <section>
              <h2 className="px-2 pb-1 text-[15px] font-semibold">Your validators</h2>
              {pos.data?.positions.map((p) => {
                const v = vals.data?.find((x) => x.address === p.validator)
                return (
                  <button
                    key={p.validator}
                    type="button"
                    onClick={() => sheets.open('stake', { mode: 'manage', validator: p.validator })}
                    className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-surface"
                  >
                    <ValidatorMark v={{ moniker: v?.moniker ?? '?' }} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{v?.moniker ?? p.validator.slice(0, 16)}</span>
                      <span className="block text-sm text-muted-foreground">
                        {formatAmount(p.rewards, 6)} QOR rewards
                      </span>
                    </span>
                    <span className="tabular">{formatAmount(p.staked, 6)} QOR</span>
                  </button>
                )
              })}
            </section>
          )}

          {(pos.data?.unbonding.length ?? 0) > 0 && (
            <section>
              <h2 className="px-2 pb-1 text-[15px] font-semibold">Unstaking</h2>
              {pos.data?.unbonding.map((u) => {
                const days = Math.max(0, Math.ceil((u.completes.getTime() - Date.now()) / 86_400_000))
                return (
                  <div
                    key={`${u.validator}-${u.completes.toISOString()}`}
                    className="flex items-center justify-between px-2 py-2.5"
                  >
                    <span className="text-sm text-muted-foreground">
                      {vals.data?.find((x) => x.address === u.validator)?.moniker ?? 'Validator'}
                    </span>
                    <span className="text-right">
                      <span className="block tabular">{formatAmount(u.amount, 6)} QOR</span>
                      <span className="block text-xs text-muted-foreground">
                        {days === 0 ? 'Free today' : `Free in ${days} days`}
                      </span>
                    </span>
                  </div>
                )
              })}
            </section>
          )}

          {(locks.data?.locks.filter((l) => !l.released).length ?? 0) > 0 && (
            <section>
              <h2 className="px-2 pb-1 text-[15px] font-semibold">Locked for a bonus</h2>
              {locks.data?.locks
                .filter((l) => !l.released)
                .map((l) => (
                  <div key={l.id.toString()} className="flex items-center justify-between px-2 py-2.5">
                    <span>
                      <span className="block font-medium">
                        {l.months} months · +{(l.bonusBps / 100).toFixed(1)}%
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Until {l.ends.toLocaleDateString()}
                      </span>
                    </span>
                    <span className="tabular">{formatAmount(l.amount, 6)} QOR</span>
                  </div>
                ))}
            </section>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-3xl bg-surface p-5 lg:rounded-[28px] lg:p-7">
            <p className="flex items-center gap-2 font-semibold">
              <PiggyBank className="size-5" /> Savings vault
            </p>
            {net.testnetOnlyFeatures ? (
              <>
                <p className="mt-3 font-display text-[36px] leading-none tabular">
                  {vault.data ? formatAmount(vault.data.balanceWei / 1_000_000_000_000n, 6) : '0'}{' '}
                  <span className="text-[20px]">QOR</span>
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {vault.data
                    ? 'Big withdrawals wait 24 hours and can be cancelled.'
                    : 'A contract only you can open, checked by your second key.'}
                </p>
                <p className="mt-5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Taking money out
                </p>
                <ul className="mt-2 divide-y rounded-2xl bg-background">
                  <li className="flex items-center justify-between px-4 py-3">
                    <span className="text-[15px]">Up to your daily limit</span>
                    <span className="text-[15px] font-semibold">At once</span>
                  </li>
                  <li className="flex items-center justify-between px-4 py-3">
                    <span className="text-[15px]">Anything bigger</span>
                    <span className="text-[15px] font-semibold">24 hours, cancel any time</span>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => sheets.open('vault')}
                  className="mt-4 rounded-full bg-primary px-5 py-2.5 text-[15px] font-semibold text-primary-foreground"
                >
                  {vault.data ? 'Open' : 'Start saving'}
                </button>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                The vault runs on testnet for now: mainnet doesn’t have the post-quantum checks it uses yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
