/**
 * Shared by the typed command bar and the voice agent: turn what someone said into what the wallet can open, using
 * only this device's contacts and the chain's balances. Neither front door invents an address or a number.
 */
import type { Contact } from '@/lib/contacts'
import { formatAmount, formatFiat, toUnits } from '@/lib/format'
import type { AssetBalance } from '@/lib/queries'
import { parseRecipient } from '@/lib/recipients'
import { tokenIdentity } from '@/lib/tokens'

export type RecipientMatch =
  | { kind: 'none' }
  /** An address or @handle: Send checks it. */
  | { kind: 'direct'; to: string }
  | { kind: 'contact'; to: string; name: string }
  | { kind: 'choose'; options: Contact[] }
  | { kind: 'unknown'; said: string }

export function matchRecipient(said: string | null | undefined, contacts: Contact[]): RecipientMatch {
  const s = said?.trim()
  if (!s) return { kind: 'none' }
  if (parseRecipient(s).ok !== false) return { kind: 'direct', to: s }
  const lower = s.toLowerCase()
  const exact = contacts.filter((c) => c.name.toLowerCase() === lower)
  const loose = exact.length > 0 ? exact : contacts.filter((c) => c.name.toLowerCase().includes(lower))
  if (loose.length === 1 && loose[0]) return { kind: 'contact', to: loose[0].address, name: loose[0].name }
  if (loose.length > 1) return { kind: 'choose', options: loose }
  return { kind: 'unknown', said: s }
}

/** The denom of a held token by the symbol someone said ("fusd", "QOR"). */
export function findDenom(symbol: string | null | undefined, balances: AssetBalance[]): string | undefined {
  if (!symbol) return undefined
  const s = symbol.toLowerCase()
  return balances.find(
    (b) => b.symbol.toLowerCase() === s || tokenIdentity(b.denom, b.symbol).symbol.toLowerCase() === s,
  )?.denom
}

/** "12.5 QOR · 4 fUSD (QOR ≈ $3.10)" from chain balances; the model never states amounts itself. */
export function balanceSummary(balances: AssetBalance[], qorUsd: number | null | undefined): string {
  const held = balances.filter((b) => b.main + b.evm > 0n)
  if (held.length === 0) return 'Nothing yet.'
  const qor = held.find((b) => b.denom === 'uqor')
  const usd = qor && qorUsd ? toUnits(qor.main + qor.evm, 6) * qorUsd : null
  const list = held.map((b) => `${formatAmount(b.main + b.evm, b.decimals)} ${b.symbol}`).join(' · ')
  return usd !== null ? `${list} (QOR ≈ ${formatFiat(usd)})` : list
}
