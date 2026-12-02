'use client'

/** The public pages' places on a phone: one button beside the light/dark switch, a short list under it. */
import { Menu, Moon, Sun, X } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useTheme } from 'next-themes'
import { useState } from 'react'
import { BrandMark } from '@/components/brand/brand-mark'

const PLACES: { label: string; href: string; mark?: 'chrome' | 'android' | 'github'; external?: boolean }[] =
  [
    { label: 'Demo', href: '/demo' },
    { label: 'Docs', href: '/docs' },
    { label: 'Try to rob it', href: '/rob-me' },
    { label: 'For apps', href: '/connect' },
    { label: 'Android app', href: '/docs/android', mark: 'android' },
    { label: 'Chrome extension', href: '/docs/extension', mark: 'chrome' },
    { label: 'GitHub', href: 'https://github.com/Blockchain-Oracle/kannuki', mark: 'github', external: true },
  ]

export function PhoneMenu() {
  const [open, setOpen] = useState(false)
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label={open ? 'Close the menu' : 'Open the menu'}
        aria-expanded={open}
        aria-controls="phone-menu"
        onClick={() => setOpen((o) => !o)}
        className="grid size-11 place-items-center rounded-full bg-background shadow-[0_1px_2px_rgb(14_16_22/0.06)]"
      >
        {open ? <X className="size-[18px]" /> : <Menu className="size-[18px]" />}
      </button>
      {open && (
        <nav
          id="phone-menu"
          aria-label="Site"
          className="absolute inset-x-5 top-[84px] z-40 rounded-[28px] bg-background p-2 shadow-[0_30px_80px_rgb(14_16_22/0.22)] dark:ring-1 dark:ring-white/10"
        >
          {PLACES.map((p) =>
            p.external ? (
              <a
                key={p.label}
                href={p.href}
                target="_blank"
                rel="noreferrer"
                className="flex h-12 items-center gap-3 rounded-2xl px-4 text-[17px] font-medium hover:bg-surface"
              >
                {p.mark && <BrandMark name={p.mark} className="size-[18px]" />} {p.label}
              </a>
            ) : (
              <Link
                key={p.label}
                href={p.href as Route}
                onClick={() => setOpen(false)}
                className="flex h-12 items-center gap-3 rounded-2xl px-4 text-[17px] font-medium hover:bg-surface"
              >
                {p.mark && <BrandMark name={p.mark} className="size-[18px]" />} {p.label}
              </Link>
            ),
          )}
          <div className="mx-4 my-1 h-px bg-border" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            className="flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-left text-[17px] font-medium hover:bg-surface"
          >
            <Moon className="size-[18px] dark:hidden" />
            <Sun className="hidden size-[18px] dark:block" />
            <span className="dark:hidden">Dark</span>
            <span className="hidden dark:inline">Light</span>
          </button>
        </nav>
      )}
    </div>
  )
}
