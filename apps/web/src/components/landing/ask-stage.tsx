'use client'

/**
 * Ask Kannuki as it works: a sentence is typed in one of the four languages, and the matching screen comes back
 * filled in, waiting for the person's own approval. Example sentences; nothing here signs.
 */
import { Mic } from 'lucide-react'
import { useEffect, useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'

const ASKS = [
  {
    lang: 'Pidgin',
    say: 'abeg send Mama 12 fUSD',
    title: 'Send 12 fUSD to Mama',
    rows: ['To · Mama', 'From · Account 1'],
  },
  {
    lang: 'Français',
    say: 'échange 5 QOR contre fUSD',
    title: 'Swap 5 QOR for fUSD',
    rows: ['Pool · QOR / fUSD', 'Slippage · 0.5%'],
  },
  {
    lang: 'Türkçe',
    say: '10 QOR stake et, 6 ay kilitle',
    title: 'Stake 10 QOR, lock 6 months',
    rows: ['Bonus · +3.0%', 'Unlocks · in 6 months'],
  },
  {
    lang: 'English',
    say: 'how much do I have?',
    title: 'You have 42.5 QOR and 12 fUSD',
    rows: ['Main balance · 30 QOR', 'Staking · 12.5 QOR'],
  },
]

export function AskStage() {
  const [i, setI] = useState(0)
  // Rest on a finished request: the first one is already typed and answered when the section comes into view.
  const [typed, setTyped] = useState(ASKS[0]?.say.length ?? 0)
  const ask = ASKS[i] ?? ASKS[0]
  const done = typed >= ask.say.length

  useEffect(() => {
    // With motion turned down, rest on the finished request instead of typing and cycling.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (!done) {
      const t = setTimeout(() => setTyped((n) => n + 1), 55)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => {
      setI((n) => (n + 1) % ASKS.length)
      setTyped(0)
    }, 4200)
    return () => clearTimeout(t)
  }, [done])

  return (
    <div className="relative mx-auto w-full max-w-[440px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-12 -z-10 bg-[radial-gradient(closest-side,var(--glow),transparent)] opacity-70 blur-2xl"
      />
      <div className="rounded-[36px] bg-background p-6 shadow-[0_30px_80px_rgb(14_16_22/0.16)] dark:ring-1 dark:ring-white/10">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-[15px] font-semibold">
            <GateMark className="size-5" /> Ask Kannuki
          </span>
          <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-muted-foreground">
            {ask.lang}
          </span>
        </div>
        <div className="mt-5 flex h-14 items-center gap-3 rounded-full bg-surface px-5 text-[17px]">
          <span className="min-w-0 flex-1 truncate" aria-live="off">
            {ask.say.slice(0, typed)}
            <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 animate-pulse bg-foreground" />
          </span>
          <Mic className="size-5 shrink-0 text-muted-foreground" />
        </div>
        <div className="relative mt-4 h-[212px] rounded-3xl bg-surface p-5">
          <div
            aria-hidden="true"
            className={`absolute inset-5 space-y-3 transition-opacity duration-300 ${done ? 'opacity-0' : 'opacity-100'}`}
          >
            <span className="block h-3 w-24 animate-pulse rounded-full bg-surface-2" />
            <span className="block h-6 w-3/4 animate-pulse rounded-full bg-surface-2" />
            <span className="block h-3 w-1/2 animate-pulse rounded-full bg-surface-2" />
            <span className="block h-3 w-2/5 animate-pulse rounded-full bg-surface-2" />
          </div>
          <div
            className={`transition-all duration-500 ${done ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}
          >
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Ready for you
            </p>
            <p className="mt-1.5 text-[22px] leading-tight font-semibold tracking-tight">{ask.title}</p>
            <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
              {ask.rows.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <span className="mt-4 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground">
              Review
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
