import { formatAmount, formatChange, toUnits } from '@/lib/format'
import { useFiat } from '@/lib/prefs'
import type { TokenIdentity } from '@/lib/tokens'
import { TokenIcon } from './token-icon'

/** One asset: logo, name, 24 h change (or "Test token"), value over amount. Both sides of the account merged. */
export function TokenRow({
  token,
  amount,
  decimals,
  priceUsd,
  changePct,
  chip,
  onClick,
}: {
  token: TokenIdentity
  amount: bigint
  decimals: number
  priceUsd: number | null
  changePct?: number | null
  chip?: string
  onClick?: () => void
}) {
  const fiat = useFiat()
  const value = priceUsd === null ? null : toUnits(amount, decimals) * priceUsd
  const up = (changePct ?? 0) >= 0
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-surface"
    >
      <TokenIcon token={token} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold">{token.name}</span>
          {chip && (
            <span className="rounded-full bg-link-muted px-2 py-0.5 text-[11px] font-semibold text-link">
              {chip}
            </span>
          )}
        </span>
        <span
          className={`block text-[13px] ${token.testToken || changePct === null || changePct === undefined ? 'text-muted-foreground' : up ? 'text-success' : 'text-error'}`}
        >
          {token.testToken ? 'Test token' : formatChange(changePct)}
        </span>
      </span>
      <span className="text-right">
        <span className="block text-[15px] font-semibold tabular">{fiat.format(value)}</span>
        <span className="block text-[13px] text-muted-foreground tabular">
          {formatAmount(amount, decimals)} {token.symbol}
        </span>
      </span>
    </button>
  )
}
