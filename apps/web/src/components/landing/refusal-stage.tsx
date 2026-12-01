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

  return (
    <div className="w-full max-w-[420px] rounded-[32px] border bg-surface p-5 shadow-2xl">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-sm font-semibold">
          <GateMark className="size-5" /> Public wallet
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-muted px-2.5 py-1 text-xs font-semibold text-success">
          <Check className="size-3.5" /> Protected
        </span>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Its 12 words are on the page. Still in it:</p>
      <p className="font-display text-[44px] leading-none tabular">
        {q.data?.balanceUqor ? formatAmount(BigInt(q.data.balanceUqor), 6) : '—'}{' '}
        <span className="text-[22px]">QOR</span>
      </p>

      <div className="mt-5 rounded-2xl bg-background p-4">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {latest ? `Latest attempt · ${ago(latest.createdAt)}` : 'Try the first attempt'}
        </p>
        <p className="mt-1 font-semibold">
          {latest ? (ACTION[latest.action] ?? latest.action) : 'Send everything'}, signed with the 12 words
        </p>
        <div className="mt-3 flex items-center gap-2 text-sm" aria-live="polite">
          {phase === 'signing' ? (
            <>
              <span className="size-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" />
              <span className="text-muted-foreground">QoreChain checks the second signature…</span>
            </>
          ) : (
            <>
              <ShieldX className="size-4 text-error" />
              <span className="font-semibold text-error">
                Refused · {latest?.codespace ?? 'pqc'} {latest?.code ?? 21}
              </span>
              <span className="text-muted-foreground">no block, no fee</span>
            </>
          )}
        </div>
      </div>

      {attempts.length > 1 && (
        <ul className="mt-3 space-y-1.5">
          {attempts.slice(1, 4).map((a) => (
            <li key={a.id} className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{ACTION[a.action] ?? a.action}</span>
              <span className="text-error">
                refused · {a.codespace ?? 'pqc'} {a.code ?? 21}{' '}
                <span className="text-muted-foreground">· {ago(a.createdAt)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/rob-me"
        className="mt-5 flex h-12 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground"
      >
        Try to rob it yourself
      </Link>
    </div>
  )
}
