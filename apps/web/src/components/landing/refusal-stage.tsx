'use client'

/**
 * The landing's stage: the public rob-me wallet, live. Its words are published; the latest real attempts (signed in
 * visitors' browsers with those words) replay here as they happened: signed with the words, then refused by QoreChain.
 */
import { useQuery } from '@tanstack/react-query'
import { Check, ShieldX } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { formatAmount } from '@/lib/format'

interface Feed {
  ready?: boolean
  words?: string
  balanceUqor?: string | null
  stats?: { total: number }
  feed?: {
    attempts: {
      id: number
      action: string
      codespace: string | null
      code: number | null
      createdAt: string
    }[]
  }
}

const ACTION: Record<string, string> = {
  send: 'Send everything',
  rotate: 'Change its lock',
  window: 'Open its EVM side',
  'own-tool': 'Own tool',
}

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86_400)} d ago`
}

export function RefusalStage() {
  const q = useQuery({
    queryKey: ['rob-feed'],
    queryFn: async () => (await fetch('/api/rob').then((r) => r.json())) as Feed,
    refetchInterval: 10_000,
  })
  const attempts = q.data?.feed?.attempts ?? []
  const latest = attempts[0]
  // Replay the newest attempt: signing → refused.
  const [phase, setPhase] = useState<'signing' | 'refused'>('signing')
  useEffect(() => {
    setPhase('signing')
    const t = setTimeout(() => setPhase('refused'), 1400)
    const loop = setInterval(() => {
      setPhase('signing')
      setTimeout(() => setPhase('refused'), 1400)
    }, 6000)
    return () => {
      clearTimeout(t)
      clearInterval(loop)
    }
  }, [])

  const words = q.data?.words?.split(' ') ?? []

  return (
    <div className="w-full rounded-[36px] bg-background p-6 shadow-[0_30px_80px_rgb(14_16_22/0.18)] dark:ring-1 dark:ring-white/10">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-[15px] font-semibold">
          <GateMark className="size-5" /> Public wallet
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-muted px-2.5 py-1 text-xs font-semibold text-success">
          <Check className="size-3.5" /> Protected
        </span>
      </div>
      <p className="mt-5 text-sm text-muted-foreground">Its 12 words, for anyone to use:</p>
      <ol className="mt-2 grid grid-cols-4 gap-1.5">
        {(words.length ? words : Array.from({ length: 12 }, () => '')).map((w, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: a seed phrase is an ordered list
            key={i}
            className="flex h-9 items-center justify-center rounded-xl bg-surface font-mono text-[13px]"
          >
            {w || <span className="h-2 w-10 animate-pulse rounded-full bg-surface-2" />}
          </li>
        ))}
      </ol>
      <p className="mt-5 text-sm text-muted-foreground">Still in it:</p>
      <p className="mt-1 text-[48px] leading-none font-semibold tracking-[-0.03em] tabular">
        {q.data?.balanceUqor ? formatAmount(BigInt(q.data.balanceUqor), 6) : '—'}{' '}
        <span className="text-[22px] font-medium text-muted-foreground">QOR</span>
      </p>

      <div className="mt-5 rounded-3xl bg-surface p-5">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {latest ? `Latest attempt · ${ago(latest.createdAt)}` : 'Try the first attempt'}
        </p>
        <p className="mt-1 font-semibold">
          {latest ? (ACTION[latest.action] ?? latest.action) : 'Send everything'}, signed with the 12 words
        </p>
        <div className="mt-3 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-sm" aria-live="polite">
          {phase === 'signing' ? (
            <>
              <span className="size-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" />
              <span className="text-muted-foreground">QoreChain checks the second signature…</span>
            </>
          ) : (
            <>
              <ShieldX className="size-4 text-error" />
              <span className="font-semibold whitespace-nowrap text-error">
                Refused · {latest?.codespace ?? 'pqc'} {latest?.code ?? 21}
              </span>
              <span className="text-muted-foreground">no block, no fee</span>
            </>
          )}
        </div>
      </div>
      <Link
        href="/rob-me"
        className="mt-5 flex h-[52px] items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground transition-transform active:scale-[0.98]"
      >
        Try to rob it yourself
      </Link>
    </div>
  )
}
