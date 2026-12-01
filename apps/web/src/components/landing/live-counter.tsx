'use client'

import NumberFlow from '@number-flow/react'
import { useQuery } from '@tanstack/react-query'

/** Live count of attempts on the public wallet (every one refused by QoreChain). */
export function LiveCounter() {
  const q = useQuery({
    queryKey: ['rob-stats'],
    queryFn: async () =>
      (await fetch('/api/rob').then((r) => r.json())) as {
        stats?: { total: number }
        balanceUqor?: string | null
      },
    refetchInterval: 10_000,
  })
  return (
    <span className="inline-flex items-baseline gap-2">
      <NumberFlow value={q.data?.stats?.total ?? 0} className="font-display text-3xl text-error" />
      <span className="text-sm text-muted-foreground">attempts on our public wallet, all refused</span>
    </span>
  )
}
