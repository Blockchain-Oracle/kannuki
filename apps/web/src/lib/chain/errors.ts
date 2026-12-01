/**
 * Every chain refusal becomes one availability-graph condition (context/product-fidelity/capability-graph.yaml), so
 * screens never show raw chain text. Codes: qorechain-core x/<module>/types/errors.go and the spikes.
 */

export type RefusalCondition =
  | 'refused-pqc-21'
  | 'already-protected'
  | 'insufficient'
  | 'no-funds-for-fee'
  | 'sequence-mismatch'
  | 'amm-impact'
  | 'quote-moved'
  | 'no-pool'
  | 'allowance-exceeded'
  | 'allowance-relink'
  | 'allowance-expired'
  | 'allowance-invalid-rule'
  | 'allowance-not-permitted'
  | 'allowance-replay'
  | 'allowance-failed'
  | 'mainnet-testnet-only'
  | 'refused-no-window'
  | 'window-expired'
  | 'chain-unreachable'
  | 'refused-other'

export interface ChainRefusal {
  codespace: string
  code: number
  log: string
  condition: RefusalCondition
}

export function classifyRefusal(codespace: string, code: number, log = ''): RefusalCondition {
  const l = log.toLowerCase()
  switch (codespace) {
    case 'pqc':
      if (code === 7) return 'already-protected'
      if (code === 20 || code === 21 || code === 8) return 'refused-pqc-21'
      if (l.includes('window')) return l.includes('expired') ? 'window-expired' : 'refused-no-window'
      return 'refused-other'
    case 'sdk':
      if (code === 32 || code === 3) return 'sequence-mismatch'
      if (code === 5) return l.includes('fee') ? 'no-funds-for-fee' : 'insufficient'
      if (code === 13) return 'no-funds-for-fee'
      return 'refused-other'
    case 'amm':
      if (code === 18) return 'amm-impact'
      if (code === 4) return 'quote-moved'
      if (code === 1 || code === 3) return 'no-pool'
      return 'refused-other'
    case 'abstractaccount':
      if (code === 5) return 'allowance-exceeded'
      if (code === 6) return 'allowance-expired'
      if (code === 8) return 'allowance-invalid-rule'
      if (code === 9) return 'mainnet-testnet-only'
      if (code === 10) return 'allowance-not-permitted'
      if (code === 11) return 'allowance-replay'
      return 'refused-other'
    default:
      if (l.includes('hybrid pqc signature verification failed')) return 'refused-pqc-21'
      return 'refused-other'
  }
}

/**
 * Pull (codespace, code) out of a chain error message, e.g. "… [codespace: pqc, code: 21]" or
 * "code 21 (codespace: pqc)". Falls back to known phrases.
 */
export function parseChainError(message: string): { codespace: string; code: number } | null {
  const a = /codespace[:=\s]+([a-z_]+)[^\d]{0,20}code[:=\s]+(\d+)/i.exec(message)
  if (a) return { codespace: a[1], code: Number(a[2]) }
  const b = /code[:=\s]+(\d+)\s*\(codespace[:=\s]+([a-z_]+)\)/i.exec(message)
  if (b) return { codespace: b[2], code: Number(b[1]) }
  if (/hybrid pqc signature verification failed/i.test(message)) return { codespace: 'pqc', code: 21 }
  if (/account sequence mismatch/i.test(message)) return { codespace: 'sdk', code: 32 }
  if (/insufficient funds/i.test(message)) return { codespace: 'sdk', code: 5 }
  return null
}

export function refusalFrom(codespace: string, code: number, log = ''): ChainRefusal {
  return { codespace, code, log, condition: classifyRefusal(codespace, code, log) }
}
