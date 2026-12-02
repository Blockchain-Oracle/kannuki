import type { Route } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/brand/gate-mark'

const LINKS: { label: string; href: string; external?: boolean }[] = [
  { label: 'Demo', href: '/demo' },
  { label: 'Docs', href: '/docs' },
  { label: 'Try to rob it', href: '/rob-me' },
  { label: 'GitHub', href: 'https://github.com/Blockchain-Oracle/kannuki', external: true },
]

/** The landing's header: the mark, the places in one pill in the middle, the wallet on the right. */
export function LandingNav() {
  return (
    <header className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3 px-5 py-6 sm:px-8">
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
              className="rounded-full px-4 py-2 text-[15px] font-medium transition-colors hover:bg-surface"
            >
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
      </nav>
      <div className="flex items-center gap-2">
        <Link href={'/docs' as Route} className="rounded-full px-3 py-2 text-[15px] font-medium md:hidden">
          Docs
        </Link>
        <Link
          href="/app"
          className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-[15px] font-semibold whitespace-nowrap text-primary-foreground sm:h-12 sm:px-6 shadow-[0_8px_24px_rgb(14_16_22/0.18)] transition-transform active:scale-[0.98]"
        >
          Open wallet
        </Link>
      </div>
    </header>
  )
}
