'use client'

/**
 * Every chain read the screens make, as TanStack Query options with one key scheme. Balances refresh every 8 s and on
 * focus; protection every 15 s until protected; the QOR price every 30 s.
 */
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { Network } from '@/lib/chain/network'
import { type AssetBalance, balances, keyTwoStatus } from '@/lib/chain/reads'
import { currentPrefs } from '@/lib/prefs'

export const qk = {
  balances: (net: string, qor1: string) => ['balances', net, qor1] as const,
  keyTwo: (net: string, qor1: string) => ['key-two', net, qor1] as const,
  price: () => ['price'] as const,
  starter: () => ['starter'] as const,
}

export function balancesQuery(net: Network, qor1: string, evm: string) {
  return queryOptions({
    queryKey: qk.balances(net.id, qor1),
    queryFn: () => balances(net, qor1, evm, currentPrefs().customTokens),
    refetchInterval: 8_000,
  })
}

export function useBalances(net: Network, qor1?: string, evm?: string) {
  return useQuery({ ...balancesQuery(net, qor1 ?? '', evm ?? ''), enabled: Boolean(qor1 && evm) })
}

/** "protected" when the chain's key two equals ours; "other" when the account has a different one. */
export function useProtection(net: Network, qor1?: string, expectedHex?: string) {
  return useQuery({
    queryKey: qk.keyTwo(net.id, qor1 ?? ''),
    enabled: Boolean(qor1),
    queryFn: async () => {
      const s = await keyTwoStatus(net, qor1 ?? '')
      if (!s.registered) return 'none' as const
      return s.publicKeyHex === expectedHex && s.possessionProven
        ? ('protected' as const)
        : ('other' as const)
    },
    refetchInterval: (q) => (q.state.data === 'protected' ? 60_000 : 15_000),
  })
}

export function usePrice() {
  return useQuery({
    queryKey: qk.price(),
    queryFn: async () =>
      (await fetch('/api/price').then((r) => r.json())) as { qor: { usd: number; changePct: number } | null },
    refetchInterval: 30_000,
    staleTime: 15_000,
  })
}

export function useStarterStatus() {
  return useQuery({
    queryKey: qk.starter(),
    queryFn: async () =>
      (await fetch('/api/starter').then((r) => r.json())) as {
        available: boolean
        grantsLeft?: number
        grantUqor?: string
        treasury?: string
        reason?: string
      },
    staleTime: 30_000,
  })
}

export type { AssetBalance }
