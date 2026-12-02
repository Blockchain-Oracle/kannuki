'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, FileCode2, Layers, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { shortAddress } from '@/lib/chain/account'
import { history } from '@/lib/chain/reads'
import { formatAmount, formatWhen } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { tokenIdentity } from '@/lib/tokens'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

const KIND = {
  sent: { Icon: ArrowUpRight, title: 'Sent' },
  received: { Icon: ArrowDownLeft, title: 'Received' },
  protected: { Icon: ShieldCheck, title: 'Protected' },
  contract: { Icon: FileCode2, title: 'Contract call' },
  swap: { Icon: ArrowLeftRight, title: 'Swap' },
  stake: { Icon: Layers, title: 'Staking' },
  other: { Icon: Layers, title: 'Transaction' },
} as const

type Filter = 'all' | 'sent' | 'received' | 'swap' | 'stake' | 'more'
const FILTERS: { id: Filter; label: string; kinds: (keyof typeof KIND)[] }[] = [
  { id: 'all', label: 'All', kinds: [] },
  { id: 'sent', label: 'Sent', kinds: ['sent'] },
  { id: 'received', label: 'Received', kinds: ['received'] },
  { id: 'swap', label: 'Swaps', kinds: ['swap'] },
  { id: 'stake', label: 'Staking', kinds: ['stake'] },
  { id: 'more', label: 'Other', kinds: ['protected', 'contract', 'other'] },
]

/** Every transaction of this account, newest first, each with the chain's proof that both keys signed. */
export function Activity() {
  const t = useT()
  const { net, account } = useWallet()
  const sheets = useSheets()
  const [filter, setFilter] = useState<Filter>('all')
  const q = useQuery({
    queryKey: ['history', net.id, account?.qor1],
    queryFn: () => history(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
    refetchInterval: 10_000,
  })
  const all = q.data ?? []
  const kinds = FILTERS.find((f) => f.id === filter)?.kinds ?? []
  const rows = filter === 'all' ? all : all.filter((x) => kinds.includes(x.kind))
  return (
    <div className="px-4 py-6">
      <h1 className="px-2 text-[28px] font-semibold">{t('activity.title')}</h1>
      {all.length > 0 && (
        <div
          className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-6 pb-1"
          role="tablist"
          aria-label="Filter activity"
        >
          {FILTERS.map((f) => {
            const n = f.id === 'all' ? all.length : all.filter((x) => f.kinds.includes(x.kind)).length
            if (f.id !== 'all' && n === 0) return null
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${filter === f.id ? 'bg-primary text-primary-foreground' : 'bg-surface text-muted-foreground hover:text-foreground'}`}
              >
                {f.label} <span className="font-normal opacity-70">{n}</span>
              </button>
            )
          })}
        </div>
      )}
      <div className="mt-4">
        {q.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface" />
            ))}
          </div>
        ) : rows.length > 0 ? (
          <ul>
            {rows.map((t) => {
              const { Icon, title } = KIND[t.kind]
              const coin = t.coins[0]
              const token = coin ? tokenIdentity(coin.denom) : null
              return (
                <li key={t.hash}>
                  <a
                    href={net.explorerTx(t.hash)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 rounded-2xl px-2 py-3 hover:bg-hover"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2">
                      <Icon className="size-5" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        {title}
                        {t.code !== 0 && <span className="ml-2 text-xs font-medium text-error">Failed</span>}
                      </span>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        {formatWhen(t.time)}
                        {t.counterparty ? ` · ${shortAddress(t.counterparty)}` : ''}
                        {t.hybridVerified ? ' · both keys' : ''}
                      </span>
                    </span>
                    {coin && token && (
                      <span
                        className={`text-right font-semibold tabular ${coin.amount < 0n ? '' : 'text-success'}`}
                      >
                        {coin.amount < 0n ? '-' : '+'}
                        {formatAmount(coin.amount < 0n ? -coin.amount : coin.amount, 6)} {token.symbol}
                      </span>
                    )}
                  </a>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="flex flex-col items-center rounded-3xl bg-surface px-6 py-10 text-center">
            <p className="font-semibold">Nothing here yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Add funds to your wallet to get started.</p>
            <button
              type="button"
              onClick={() => sheets.open('add-funds')}
              className="mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Add funds
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
