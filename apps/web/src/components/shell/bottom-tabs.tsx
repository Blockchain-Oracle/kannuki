'use client'

import { History, House, ShieldCheck, Sprout } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useT } from '@/lib/i18n'

const TABS = [
  { href: '/app' as Route, label: 'tab.home' as const, Icon: House },
  { href: '/app/earn' as Route, label: 'tab.earn' as const, Icon: Sprout },
  { href: '/app/activity' as Route, label: 'tab.activity' as const, Icon: History },
  { href: '/app/security' as Route, label: 'tab.security' as const, Icon: ShieldCheck },
]

/** The four places, always one tap away, at every width (as the reference). */
export function BottomTabs() {
  const path = usePathname()
  const t = useT()
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="grid grid-cols-4">
        {TABS.map(({ href, label, Icon }) => {
          const active = (href as string) === '/app' ? path === '/app' : path.startsWith(href)
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition-colors ${active ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <Icon className="size-[22px]" strokeWidth={active ? 2.4 : 1.75} />
                {t(label)}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
