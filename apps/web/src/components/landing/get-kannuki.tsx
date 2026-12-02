'use client'

/**
 * The one control that stays with the visitor down the whole page. On a laptop it opens a card with every way to get
 * Kannuki (scan for the phone, the web wallet, the Chrome extension); on a phone it goes straight to the wallet.
 */
import { ArrowRight, QrCode, X } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { BrandMark } from '@/components/brand/brand-mark'
import { Qr } from '@/components/wallet/qr'

const PILL =
  'h-12 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-semibold whitespace-nowrap text-primary-foreground shadow-[0_8px_24px_rgb(14_16_22/0.18)] transition-transform active:scale-[0.98]'

export function GetKannuki() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  return (
    <div
      ref={box}
      className="fixed top-5 right-5 z-50 sm:top-6 sm:right-8 xl:right-[max(2rem,calc((100vw-1280px)/2+2rem))]"
    >
      <Link href="/app" className={`${PILL} inline-flex sm:hidden`}>
        Open wallet
      </Link>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="get-kannuki"
        onClick={() => setOpen((o) => !o)}
        className={`${PILL} hidden sm:inline-flex`}
      >
        <QrCode className="size-4" /> Get Kannuki
      </button>
      {open && (
        <div
          id="get-kannuki"
          role="dialog"
          aria-label="Get Kannuki"
          className="absolute top-0 right-0 w-[328px] rounded-[28px] bg-background p-6 shadow-[0_30px_80px_rgb(14_16_22/0.22)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-150 dark:ring-1 dark:ring-white/10"
        >
          <button
            type="button"
            aria-label="Close"
            onClick={() => setOpen(false)}
            className="absolute top-4 right-4 grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-surface hover:text-foreground"
          >
            <X className="size-4" />
          </button>
          <p className="text-[19px] font-medium tracking-tight">Get Kannuki</p>
          <p className="mt-0.5 text-sm text-muted-foreground">Scan to open it on your phone</p>
          <div className="mt-4 grid place-items-center rounded-3xl bg-surface p-4 [&>div]:border-0">
            <Qr
              value="https://kannuki.xyz/app"
              size={208}
              label="Open Kannuki on your phone"
              logo="/icon-128.png"
            />
          </div>
          <Link
            href="/app"
            className="mt-3 flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-semibold text-primary-foreground"
          >
            Open the web wallet
          </Link>
          <Link
            href={'/docs/extension' as Route}
            className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-surface text-[15px] font-semibold hover:bg-surface-2"
          >
            <BrandMark name="chrome" className="size-4" /> Get the Chrome extension{' '}
            <ArrowRight className="size-4" />
          </Link>
          <Link
            href={'/docs/android' as Route}
            className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-surface text-[15px] font-semibold hover:bg-surface-2"
          >
            <BrandMark name="android" className="size-4" /> Get the Android app{' '}
            <ArrowRight className="size-4" />
          </Link>
        </div>
      )}
    </div>
  )
}
