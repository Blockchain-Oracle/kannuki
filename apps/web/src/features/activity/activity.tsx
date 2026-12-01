'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, FileCode2, Layers, ShieldCheck } from 'lucide-react'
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

/** Every transaction of this account, newest first, each with the chain's proof that both keys signed. */
export function Activity() {
  const t = useT()
  const { net, account } = useWallet()
  const sheets = useSheets()
  const q = useQuery({
    queryKey: ['history', net.id, account?.qor1],
    queryFn: () => history(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
    refetchInterval: 10_000,
  })
  return (
    <div className="px-4 py-6">
      <h1 className="px-2 text-[28px] font-semibold">{t('activity.title')}</h1>
      <div className="mt-4">
        {q.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface" />
            ))}
          </div>
        ) : q.data && q.data.length > 0 ? (
          <ul>
            {q.data.map((t) => {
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
