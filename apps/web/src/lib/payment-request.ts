/**
 * Payment requests and what a scanned code means. A Kannuki request is a link that opens Send filled in
 * (`https://kannuki.xyz/app?sheet=send&to=…&amount=…&denom=…`), so any phone camera can open it, and Kannuki's own
 * scanner reads it too. Plain addresses, @handles, `qorechain:` URIs and EIP-681 `ethereum:0x…@9800` work as well.
 */
import { parseRecipient } from './recipients'

export interface PaymentRequest {
  to: string
  /** Decimal amount as typed by the requester, if any. */
  amount?: string
  /** Bank denom (uqor, erc20:0x…), if any. */
  denom?: string
}

export function requestLink(origin: string, req: PaymentRequest): string {
  const q = new URLSearchParams({ sheet: 'send', to: req.to })
  if (req.amount) q.set('amount', req.amount)
  if (req.denom) q.set('denom', req.denom)
  return `${origin}/app?${q}`
}

/** Read whatever a QR code held. Null when it isn't something you can pay. */
export function readPaymentCode(raw: string): PaymentRequest | null {
  const text = raw.trim()
  try {
    if (/^https?:\/\//i.test(text)) {
      const u = new URL(text)
      const to = u.searchParams.get('to')
      if (u.searchParams.get('sheet') === 'send' && to)
        return {
          to,
          amount: u.searchParams.get('amount') ?? undefined,
          denom: u.searchParams.get('denom') ?? undefined,
        }
      return null
    }
    const qc = /^qorechain:([^?]+)(?:\?(.*))?$/i.exec(text)
    if (qc) {
      const q = new URLSearchParams(qc[2] ?? '')
      return { to: qc[1] ?? '', amount: q.get('amount') ?? undefined, denom: q.get('denom') ?? undefined }
    }
    // EIP-681: ethereum:0xADDR@9800?value=… (value in wei of QOR on the EVM side).
    const eth = /^ethereum:(0x[0-9a-fA-F]{40})(?:@(\d+))?(?:\?(.*))?$/.exec(text)
    if (eth) {
      if (eth[2] && eth[2] !== '9800' && eth[2] !== '9801') return null
      const value = new URLSearchParams(eth[3] ?? '').get('value')
      const amount =
        value && /^\d+$/.test(value) ? (Number(BigInt(value) / 10n ** 12n) / 1e6).toString() : undefined
      return { to: eth[1] ?? '', amount, denom: amount ? 'uqor' : undefined }
    }
  } catch {
    return null
  }
  return parseRecipient(text).ok !== false ? { to: text } : null
}
