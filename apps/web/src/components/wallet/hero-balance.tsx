'use client'

import NumberFlow from '@number-flow/react'
import { useFiat } from '@/lib/prefs'

/** The total balance in the reference's big condensed numerals, animated when it changes. */
export function HeroBalance({
  value,
  changeUsd,
  changePct,
  loading,
  inQor,
}: {
  value: number | null
  changeUsd?: number | null
  changePct?: number | null
  loading?: boolean
  /** The same money in QOR ("12.5 QOR"), shown under the total: on testnet the fiat figure is cents at most. */
  inQor?: string | null
}) {
  const fiat = useFiat()
  if (loading || value === null) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <div className="h-14 w-48 animate-pulse rounded-xl bg-surface" />
        <div className="h-4 w-28 animate-pulse rounded-md bg-surface" />
      </div>
    )
  }
  const up = (changePct ?? 0) >= 0
  return (
    <div className="lg:pt-1">
      {/* A wallet that holds something never reads as empty: under a cent it says so instead of rounding to 0.00. */}
      {value > 0 && value * fiat.rate < 0.01 ? (
        <p className="font-display text-[52px] leading-none lg:text-[64px]">{fiat.format(value)}</p>
      ) : (
        <NumberFlow
          value={value * fiat.rate}
          locales="en-US"
          format={{
            style: 'currency',
            currency: fiat.currency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }}
          className="font-display text-[52px] leading-none lg:text-[64px]"
        />
      )}
      {inQor && <p className="mt-2 text-[17px] font-semibold tabular text-muted-foreground">{inQor}</p>}
      {changePct !== null && changePct !== undefined && (
        <p className={`mt-2 text-sm font-medium tabular ${up ? 'text-success' : 'text-error'}`}>
          {up ? '+' : '-'}
          {fiat.plain(Math.abs(changeUsd ?? 0))} ({up ? '+' : ''}
          {changePct.toFixed(2)}%)
          <span className="ml-1.5 text-muted-foreground">today</span>
        </p>
      )}
    </div>
  )
}
