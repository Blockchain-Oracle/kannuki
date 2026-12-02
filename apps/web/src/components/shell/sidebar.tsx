'use client'

/**
 * Desktop sidebar: the brand panel (indigo in both themes) with the four places, the smaller destinations the phone
 * keeps in its menu, the public wallet's live count, and the account's address at the foot.
 */
import { useQuery } from '@tanstack/react-query'
import {
  Bell,
  BookOpen,
  Contact,
  HelpCircle,
  History,
  House,
  LifeBuoy,
  PlugZap,
  Settings,
  ShieldCheck,
  ShieldX,
  Sprout,
} from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { BrandMark } from '@/components/brand/brand-mark'
import { Logo } from '@/components/brand/gate-mark'
import { shortAddress } from '@/lib/chain/account'
import { useT } from '@/lib/i18n'
import { appPath, inExtension } from '@/lib/nav'
import { type SheetName, useSheets } from '@/lib/wallet/sheets'

const PLACES = [
  { href: '/app' as Route, label: 'tab.home' as const, Icon: House },
  { href: '/app/earn' as Route, label: 'tab.earn' as const, Icon: Sprout },
  { href: '/app/activity' as Route, label: 'tab.activity' as const, Icon: History },
  { href: '/app/security' as Route, label: 'tab.security' as const, Icon: ShieldCheck },
]

export function Sidebar({
  qor1,
  protectedNow,
  unseen,
}: {
  qor1: string
  protectedNow: boolean
  unseen: number
}) {
  const path = usePathname()
  const [extension, setExtension] = useState(false)
  useEffect(() => setExtension(inExtension()), [])
  const t = useT()
  const sheets = useSheets()
  const rob = useQuery({
    queryKey: ['rob-feed'],
    queryFn: async () => (await fetch('/api/rob').then((r) => r.json())) as { stats?: { total: number } },
    staleTime: 30_000,
  })
  const more: { sheet: SheetName; label: string; Icon: typeof Bell; badge?: number }[] = [
    { sheet: 'contacts', label: t('menu.contacts'), Icon: Contact },
    { sheet: 'notifications', label: t('menu.notifications'), Icon: Bell, badge: unseen || undefined },
    { sheet: 'settings', label: t('menu.settings'), Icon: Settings },
    { sheet: 'how', label: t('menu.how'), Icon: HelpCircle },
    { sheet: 'support', label: t('menu.support'), Icon: LifeBuoy },
    ...(extension ? [{ sheet: 'sites' as SheetName, label: t('menu.sites'), Icon: PlugZap }] : []),
  ]
  return (
    <aside className="flex w-[232px] shrink-0 flex-col rounded-[28px] bg-sidebar p-4 text-sidebar-foreground">
      <Link
        href="/app"
        aria-label="Kannuki home"
        onClick={(e) => {
          if (sheets.name && appPath() === '/app') {
            e.preventDefault()
            sheets.close()
          }
        }}
        className="px-2 pt-2 pb-6"
      >
        <Logo size="lg" />
      </Link>
      <nav aria-label="Main">
        <ul className="space-y-1">
          {PLACES.map(({ href, label, Icon }) => {
            const here = (href as string) === '/app' ? path === '/app' : path.startsWith(href)
            // One highlight at a time: while Settings, Contacts and the rest are open, they hold it.
            const active = here && !more.some((m) => m.sheet === sheets.name)
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={(e) => {
                    if (here && sheets.name) {
                      e.preventDefault()
                      sheets.close()
                    }
                  }}
                  aria-current={here ? 'page' : undefined}
                  className={`flex h-11 items-center gap-3 rounded-full px-4 text-[15px] font-semibold transition-colors ${active ? 'bg-sidebar-active text-sidebar-active-foreground' : 'text-sidebar-muted hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground'}`}
                >
                  <Icon className="size-5" strokeWidth={active ? 2.3 : 1.9} />
                  {t(label)}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
      <ul className="mt-6 space-y-0.5 border-t border-sidebar-foreground/10 pt-4">
        {more.map(({ sheet, label, Icon, badge }) => (
          <li key={sheet}>
            <button
              type="button"
              onClick={() => sheets.open(sheet)}
              className={`flex h-9 w-full items-center gap-3 rounded-full px-4 text-sm font-medium transition-colors ${sheets.name === sheet ? 'bg-sidebar-foreground/15 text-sidebar-foreground' : 'text-sidebar-muted hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground'}`}
            >
              <Icon className="size-4" />
              <span className="flex-1 text-left">{label}</span>
              {badge ? (
                <span className="grid min-w-5 place-items-center rounded-full bg-error px-1.5 text-[11px] font-bold text-white">
                  {badge}
                </span>
              ) : null}
            </button>
          </li>
        ))}
        <li>
          <Link
            href={'/docs' as Route}
            className="flex h-9 items-center gap-3 rounded-full px-4 text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground"
          >
            <BookOpen className="size-4" /> {t('menu.docs')}
          </Link>
        </li>
        {/* Not shown inside the extension itself. */}
        {!extension && (
          <li>
            <Link
              href={'/docs/extension' as Route}
              className="flex h-9 items-center gap-3 rounded-full px-4 text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground"
            >
              <BrandMark name="chrome" className="size-4" /> {t('menu.extension')}
            </Link>
          </li>
        )}
      </ul>
      <div className="mt-auto space-y-3 pt-6">
        <Link
          href="/rob-me"
          className="block rounded-2xl bg-sidebar-foreground/8 p-3.5 transition-colors hover:bg-sidebar-foreground/12"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-sidebar-muted">
            <ShieldX className="size-3.5 text-error" /> Public wallet
          </span>
          <span className="mt-1 block text-sm font-semibold">
            {rob.data?.stats
              ? `${rob.data.stats.total} robbery attempts, all refused`
              : 'Its 12 words are public'}
          </span>
          <span className="mt-0.5 block text-xs font-semibold text-link">Try to rob it →</span>
        </Link>
        <button
          type="button"
          onClick={() => sheets.open('receive')}
          title="Your address: copy it or show its QR"
          className="flex h-10 w-full items-center gap-2 rounded-full bg-sidebar-foreground/8 px-3 text-left hover:bg-sidebar-foreground/12"
        >
          {/* biome-ignore lint/performance/noImgElement: tiny local logo */}
          <img src="/tokens/qor.png" alt="" width={20} height={20} className="size-5 rounded-full bg-white" />
          <span className="flex-1 truncate font-mono text-xs">{shortAddress(qor1, 8, 6)}</span>
          <span
            className={`size-2 rounded-full ${protectedNow ? 'bg-success' : 'bg-warning'}`}
            title={protectedNow ? 'Protected' : 'Not protected yet'}
          />
        </button>
      </div>
    </aside>
  )
}
