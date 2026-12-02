'use client'

import NumberFlow from '@number-flow/react'
import { useQuery } from '@tanstack/react-query'

function useRobStats() {
  return useQuery({
    queryKey: ['rob-stats'],
    queryFn: async () =>
      (await fetch('/api/rob').then((r) => r.json())) as {
        stats?: { total: number }
        balanceUqor?: string | null
      },
    refetchInterval: 10_000,
  })
}

/** Live count of attempts on the public wallet (every one refused by QoreChain), as one line. */
export function LiveCounter() {
  const q = useRobStats()
  return (
    <span className="inline-block text-[15px] text-muted-foreground">
      <span className="relative mr-2.5 inline-flex size-2.5 align-[0.05em]">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-error opacity-60" />
        <span className="relative inline-flex size-2.5 rounded-full bg-error" />
      </span>
      <span>
        <NumberFlow value={q.data?.stats?.total ?? 0} className="font-semibold text-foreground tabular" />{' '}
        robbery attempts on our public wallet. All refused.
      </span>
    </span>
  )
}

/** The same count as a headline number. */
export function RefusedNumber({ className }: { className?: string }) {
  const q = useRobStats()
  return <NumberFlow value={q.data?.stats?.total ?? 0} className={className} />
}
