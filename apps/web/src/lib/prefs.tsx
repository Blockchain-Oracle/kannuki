'use client'

/**
 * This device's preferences: local currency, language and the default swap slippage. Kept in localStorage (nothing
 * here is secret); every screen reads them through these hooks.
 */
import { useQuery } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'

export type Currency = 'USD' | 'NGN' | 'EUR' | 'GBP' | 'TRY'
export type Language = 'en' | 'fr' | 'tr' | 'pcm'
export interface Prefs {
  currency: Currency
  language: Language
  slippageBps: number
  /** Home lists tokens with no balance too (QOR always shows). */
  showEmptyTokens: boolean
  /** Home lists the fest's test tokens (fUSD, fETH, fBTC). */
  showTestTokens: boolean
  /** Ask for Face ID (or the browser lock) before showing the wallet. Off by default: balances are public on chain. */
  lockOnOpen: boolean
  /** Reviews open with their technical details (sequence, gas, signatures, messages). */
  showDetails: boolean
  /** Home's token order. */
  tokenSort: 'value' | 'name'
  /** Tokens the person hid from Home (by denom). */
  hiddenTokens: string[]
  /** ERC-20 contracts the person added by address (testnet EVM side), lower-case 0x. */
  customTokens: { address: string; symbol: string; decimals: number }[]
}

export const CURRENCIES: { code: Currency; name: string }[] = [
  { code: 'USD', name: 'US dollar' },
  { code: 'NGN', name: 'Naira' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'Pound' },
  { code: 'TRY', name: 'Lira' },
]
export const LANGUAGES: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'pcm', name: 'Naijá (Pidgin)' },
]

const KEY = 'kannuki:prefs'
const DEFAULTS: Prefs = {
  currency: 'USD',
  language: 'en',
  slippageBps: 50,
  showEmptyTokens: false,
  showTestTokens: true,
  lockOnOpen: false,
  showDetails: false,
  tokenSort: 'value',
  hiddenTokens: [],
  customTokens: [],
}
const subscribers = new Set<() => void>()
let snapshot: Prefs | null = null

function read(): Prefs {
  if (snapshot) return snapshot
  try {
    snapshot = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) }
  } catch {
    snapshot = DEFAULTS
  }
  return snapshot
}

/** The current preferences outside React (query functions). */
export function currentPrefs(): Prefs {
  return typeof localStorage === 'undefined' ? DEFAULTS : read()
}

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const prefs = useSyncExternalStore(
    (cb) => {
      subscribers.add(cb)
      return () => subscribers.delete(cb)
    },
    read,
    () => DEFAULTS,
  )
  const set = useCallback((patch: Partial<Prefs>) => {
    snapshot = { ...read(), ...patch }
    localStorage.setItem(KEY, JSON.stringify(snapshot))
    for (const s of subscribers) s()
  }, [])
  return [prefs, set]
}

/** A USD amount in the person's currency ("—" when unknown; "<₦0.01" for dust). */
export function useFiat(): {
  format: (usd: number | null | undefined) => string
  /** Rounded to cents with no "<" (for a signed change line: "+$0.00", not "+<$0.01"). */
  plain: (usd: number) => string
  /** A unit price: four significant digits below one unit of currency (0.002593), cents above. */
  price: (usd: number | null | undefined) => string
  currency: Currency
  rate: number
} {
  const [prefs] = usePrefs()
  const fx = useQuery({
    queryKey: ['fx'],
    queryFn: async () => (await fetch('/api/fx').then((r) => r.json())) as { rates: Record<string, number> },
    staleTime: 60 * 60_000,
    enabled: prefs.currency !== 'USD',
  })
  const rate = prefs.currency === 'USD' ? 1 : (fx.data?.rates[prefs.currency] ?? 0)
  const currency: Currency = rate ? prefs.currency : 'USD'
  const effective = rate || 1
  const fmt = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const tiny = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 2,
  }).format(0.01)
  return {
    currency,
    rate: effective,
    format: (usd) => {
      if (usd === null || usd === undefined || Number.isNaN(usd)) return '—'
      const v = usd * effective
      if (v > 0 && v < 0.01) return `<${tiny}`
      return fmt.format(v)
    },
    plain: (usd) => fmt.format(usd * effective),
    price: (usd) => {
      if (usd === null || usd === undefined || Number.isNaN(usd)) return '—'
      const v = usd * effective
      if (v >= 1 || v === 0) return fmt.format(v)
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        maximumSignificantDigits: 4,
      }).format(v)
    },
  }
}
