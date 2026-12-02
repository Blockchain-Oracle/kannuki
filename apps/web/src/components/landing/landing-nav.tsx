import type { Route } from 'next'
import Link from 'next/link'
import { BrandMark } from '@/components/brand/brand-mark'
import { Logo } from '@/components/brand/gate-mark'
import { GetKannuki } from './get-kannuki'
import { PhoneMenu } from './phone-menu'
import { ThemeToggle } from './theme-toggle'

const LINKS: { label: string; href: string; external?: boolean }[] = [
  { label: 'Demo', href: '/demo' },
  { label: 'Docs', href: '/docs' },
  { label: 'Try to rob it', href: '/rob-me' },
  { label: 'For apps', href: '/connect' },
  { label: 'GitHub', href: 'https://github.com/Blockchain-Oracle/kannuki', external: true },
]

/** The public pages' header: the mark, the places in one pill, and the fixed Get Kannuki control. */
export function LandingNav() {
  return (
    <header className="relative mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3 px-5 py-6 sm:px-8">
      <Link href="/" aria-label="Kannuki, home">
        <Logo size="lg" className="[&>span]:text-[24px] [&>svg]:size-7" />
      </Link>
      <nav
        aria-label="Site"
        className="absolute left-1/2 hidden -translate-x-1/2 items-center rounded-full bg-background p-1.5 shadow-[0_1px_2px_rgb(14_16_22/0.06)] md:flex"
      >
        {LINKS.map((l) =>
          l.external ? (
            <a
              key={l.label}
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[15px] font-medium transition-colors hover:bg-surface"
            >
              {l.label === 'GitHub' && <BrandMark name="github" className="size-4" />}
              {l.label}
            </a>
          ) : (
            <Link
              key={l.label}
              href={l.href as Route}
              className="rounded-full px-4 py-2 text-[15px] font-medium transition-colors hover:bg-surface"
            >
              {l.label}
            </Link>
          ),
        )}
        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
        <ThemeToggle className="size-9 rounded-full transition-colors hover:bg-surface" />
      </nav>
      {/* The action is the fixed pill (Get Kannuki, or Open wallet on a phone); this keeps the row's balance. */}
      <div className="flex shrink-0 items-center gap-2">
        {/* On a phone the places and the light/dark switch are behind one menu button. */}
        <PhoneMenu />
        <span className="h-12 w-[136px] sm:w-[148px]" aria-hidden="true" />
      </div>
      <GetKannuki />
    </header>
  )
}
