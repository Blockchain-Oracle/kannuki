'use client'

import { useQuery } from '@tanstack/react-query'
import { Layers, PiggyBank } from 'lucide-react'
import { stakingSummary, vaultOf } from '@/lib/chain/reads'
import { formatAmount } from '@/lib/format'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Earn: QOR staked with validators, and the savings vault (24 h wait on big withdrawals). */
export function Earn() {
  const { net, account } = useWallet()
  const sheets = useSheets()
  const staking = useQuery({
    queryKey: ['staking', net.id, account?.qor1],
    queryFn: () => stakingSummary(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
  })
  const vault = useQuery({
    queryKey: ['vault', net.id, account?.evm],
    queryFn: () => vaultOf(net, account?.evm ?? ''),
    enabled: Boolean(account),
  })
  return (
    <div className="space-y-4 px-4 py-6">
      <h1 className="px-2 text-[28px] font-semibold">Earn</h1>
      <div className="rounded-3xl bg-surface p-5">
        <p className="flex items-center gap-2 font-semibold">
          <Layers className="size-5" /> Staking
        </p>
        <p className="mt-3 font-display text-[36px] leading-none tabular">
          {staking.data ? formatAmount(staking.data.staked, 6) : '—'} <span className="text-[20px]">QOR</span>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {staking.data && staking.data.rewards > 0n
            ? `${formatAmount(staking.data.rewards, 6)} QOR in rewards · `
            : ''}
          Unstaking takes 21 days.
        </p>
      </div>
      <div className="rounded-3xl bg-surface p-5">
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
                : 'No vault yet. Small withdrawals are instant; big ones wait 24 hours.'}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            The vault runs on testnet for now: mainnet doesn’t have the post-quantum checks it uses yet.
          </p>
        )}
      </div>
    </div>
  )
}
