'use client'

import NumberFlow from '@number-flow/react'
import { useFiat } from '@/lib/prefs'

/** The total balance in the reference's big condensed numerals, animated when it changes. */
export function HeroBalance({
  value,
  changeUsd,
  changePct,
  loading,
}: {
  value: number | null
  changeUsd?: number | null
  changePct?: number | null
  loading?: boolean
}) {
  const fiat = useFiat()
  if (loading || value === null) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3 lg:items-center">
        <div className="h-14 w-48 animate-pulse rounded-xl bg-surface" />
        <div className="h-4 w-28 animate-pulse rounded-md bg-surface" />
      </div>
    )
  }
  const up = (changePct ?? 0) >= 0
  return (
    <div className="lg:py-4 lg:text-center">
      <NumberFlow
        value={value * fiat.rate}
        locales="en-US"
        format={{
          style: 'currency',
          currency: fiat.currency,
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }}
        className="font-display text-[52px] leading-none lg:text-[72px]"
      />
      {changePct !== null && changePct !== undefined && (
        <p className={`mt-2 text-sm font-medium tabular ${up ? 'text-success' : 'text-error'}`}>
          {up ? '+' : '-'}
          {fiat.format(Math.abs(changeUsd ?? 0))} ({up ? '+' : ''}
          {changePct.toFixed(2)}%)
          <span className="ml-1.5 text-muted-foreground">today</span>
        </p>
      )}
    </div>
  )
}
