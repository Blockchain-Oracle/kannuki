'use client'

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { PriceChart } from '@/components/wallet/price-chart'
import { TokenIcon } from '@/components/wallet/token-icon'
import { formatAmount, formatWhen, toUnits } from '@/lib/format'
import { useFiat } from '@/lib/prefs'
import { useBalances, usePrice } from '@/lib/queries'
import { tokenIdentity } from '@/lib/tokens'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** One asset: price and chart (QOR), what you hold on each side of the account, and its details. */
export function AssetSheet({ denom, onClose }: { denom: string; onClose: () => void }) {
  const { net, account } = useWallet()
  const fiat = useFiat()
  const sheets = useSheets()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const [hover, setHover] = useState<{ price: number; at: number } | null>(null)
  const row = balances.data?.find((b) => b.denom === denom)
  const token = tokenIdentity(denom, row?.symbol)
  const isQor = denom === 'uqor'
  const usd = isQor ? (price.data?.qor?.usd ?? null) : null
  const shown = hover?.price ?? usd
  const total = (row?.main ?? 0n) + (row?.evm ?? 0n)
  const decimals = row?.decimals ?? 6
  const contract = denom.startsWith('erc20:') ? denom.slice(6) : null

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
      />
      <div className="space-y-6 px-5 pb-10">
        {isQor ? (
          <div>
            <p className="font-display text-[44px] leading-none tabular">
              {shown === null ? '—' : `$${shown.toPrecision(4)}`}
            </p>
            <p className="mt-1 h-5 text-sm text-muted-foreground">
              {hover ? formatWhen(new Date(hover.at)) : 'QOR on MEXC'}
            </p>
            <div className="mt-4">
              <PriceChart onHover={setHover} />
            </div>
          </div>
        ) : (
          <p className="rounded-2xl bg-surface px-4 py-3 text-sm text-muted-foreground">
            Test token: there is no market price for it.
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
            {row && row.evm > 0n && (
              <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Main balance</dt>
                  <dd className="tabular">{formatAmount(row.main, decimals)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">EVM side (same account)</dt>
                  <dd className="tabular">{formatAmount(row.evm, decimals)}</dd>
                </div>
              </dl>
            )}
          </div>
        </section>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => sheets.open('send', { denom })}
            disabled={total === 0n}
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
