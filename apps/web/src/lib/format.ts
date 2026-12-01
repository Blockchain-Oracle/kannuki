/**
 * Number and date formats, one place (the reference's rules): fiat with 2 decimals and "<$0.01" for dust, signed
 * percentages with 2 decimals, token amounts trimmed to what matters, "—" when there is no price.
 */

export function toUnits(base: bigint, decimals: number): number {
  return Number(base) / 10 ** decimals
}

/** "1.2345 QOR"-style amount: up to 6 significant decimals, no trailing zeros. */
export function formatAmount(base: bigint, decimals: number, maxDecimals = 6): string {
  const neg = base < 0n
  const abs = neg ? -base : base
  const whole = abs / 10n ** BigInt(decimals)
  const frac = abs % 10n ** BigInt(decimals)
  let fracStr =
    decimals > 0 ? frac.toString().padStart(decimals, '0').slice(0, maxDecimals).replace(/0+$/, '') : ''
  if (whole === 0n && fracStr === '' && abs > 0n) fracStr = `${'0'.repeat(maxDecimals - 1)}1`
  const wholeStr = whole.toLocaleString('en-US')
  return `${neg ? '-' : ''}${wholeStr}${fracStr ? `.${fracStr}` : ''}`
}

export function formatFiat(value: number | null | undefined, currency = 'USD'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  if (value > 0 && value < 0.01) return '<$0.01'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

export function formatChange(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return '-'
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`
}

/** "12 Dec, 14:05" in the reader's zone. */
export function formatWhen(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

/** Parse what a person typed ("12.5") into base units, or null if it isn't a valid amount. */
export function parseAmount(input: string, decimals: number): bigint | null {
  const s = input.trim().replace(/,/g, '')
  if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') return null
  const [w, f = ''] = s.split('.')
  if (f.length > decimals) return null
  return (
    BigInt(w || '0') * 10n ** BigInt(decimals) + BigInt((f + '0'.repeat(decimals)).slice(0, decimals) || '0')
  )
}
