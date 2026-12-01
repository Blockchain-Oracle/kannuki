'use client'

import { Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { subscribePhoneWaiting } from '@/lib/pair/remote'

/** While a transaction waits for the paired phone: where to look, and a way out. */
export function PhoneBanner() {
  const [w, setW] = useState<{ what: string; cancel: () => void } | null>(null)
  useEffect(() => subscribePhoneWaiting(setW), [])
  if (!w) return null
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-[max(6px,env(safe-area-inset-top))] z-[60] mx-auto flex w-fit max-w-[min(440px,calc(100vw-24px))] items-center gap-3 rounded-full border bg-surface py-1.5 pr-1.5 pl-4 shadow-lg"
    >
      <Smartphone className="size-4 shrink-0 animate-pulse text-link" />
      <span className="text-sm">
        <span className="font-semibold">Approve on your phone</span>
        <span className="text-muted-foreground"> · {w.what}</span>
      </span>
      <button
        type="button"
        onClick={w.cancel}
        className="rounded-full bg-background px-3 py-1.5 text-sm font-semibold"
      >
        Cancel
      </button>
    </div>
  )
}
