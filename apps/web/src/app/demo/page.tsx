import { ArrowUpRight } from 'lucide-react'
import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { BrandMark } from '@/components/brand/brand-mark'
import { LandingNav } from '@/components/landing/landing-nav'
import { DEMO_VIDEOS } from '@/lib/demo'
import { dareRow } from '@/server/robme'

export const metadata: Metadata = {
  title: 'Demo',
  description: 'Watch the 12 words fail: the demo, and the $100 mainnet dare whose seed phrase is public.',
}

/** Only videos that are up have a tab; the first one is the default. */
const VIDEOS = DEMO_VIDEOS.filter((v) => v.youtube)

const when = (d: Date) =>
  `${new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }).format(d)} UTC`

/** The dare's window, read from the same row /rob-me reads, so this page stays true after the dare ends. */
async function dareStatus() {
  const row = await dareRow().catch(() => null)
  if (!row) return null
  const now = Date.now()
  if (now < row.startsAt.getTime()) return { line: `Starts ${when(row.startsAt)}.`, over: false }
  if (now < row.endsAt.getTime())
    return { line: `Open until ${when(row.endsAt)}. Break it, you keep it.`, over: false }
  return { line: `Ended ${when(row.endsAt)}.`, over: true }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams
  const video = VIDEOS.find((x) => x.id === v) ?? VIDEOS[0]
  const status = video?.id === 'dare' ? await dareStatus() : null
  const next = status?.over ? { label: 'See how it ended', href: '/rob-me' } : video?.next
  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-frame">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[800px] bg-[image:var(--frame-glow)] [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="relative">
        <LandingNav />
      </div>
      <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 pt-6 pb-20 sm:px-8">
        <h1 className="text-[40px] leading-[1.02] font-medium tracking-[-0.04em] text-balance sm:text-[60px]">
          Watch the 12 words fail
        </h1>
        {VIDEOS.length > 1 && (
          <nav
            aria-label="Videos"
            className="mt-6 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-background p-1.5 [scrollbar-width:none] dark:ring-1 dark:ring-white/10 [&::-webkit-scrollbar]:hidden"
          >
            {VIDEOS.map((x, i) => (
              <Link
                key={x.id}
                href={(i === 0 ? '/demo' : `/demo?v=${x.id}`) as Route}
                replace
                scroll={false}
                aria-current={x.id === video?.id ? 'page' : undefined}
                className={`flex h-10 shrink-0 items-center rounded-full px-4 text-[15px] font-semibold whitespace-nowrap transition-colors sm:px-5 ${x.id === video?.id ? 'bg-primary text-primary-foreground' : 'hover:bg-surface'}`}
              >
                {x.tab}
              </Link>
            ))}
          </nav>
        )}
        {video && (
          <>
            <p className="mt-4 max-w-2xl text-pretty text-muted-foreground">
              {video.blurb}
              {status && <> {status.line}</>}
            </p>
            {/* Sized to the screen's height on laptops so the buttons under it stay in view. */}
            <div className="mt-6 aspect-video w-full max-w-[min(100%,calc((100dvh-380px)*16/9))] min-w-[min(100%,560px)] overflow-hidden rounded-[32px] bg-black shadow-[var(--glow,0_30px_80px_-30px_rgb(0_0_0/0.35))]">
              <iframe
                key={video.id}
                className="size-full"
                src={`https://www.youtube-nocookie.com/embed/${video.youtube}?rel=0`}
                title={`Kannuki: ${video.tab}`}
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              {next && (
                <Link
                  href={next.href as Route}
                  className="flex h-12 items-center justify-center rounded-full bg-primary px-6 font-semibold text-primary-foreground max-sm:w-full"
                >
                  {next.label}
                </Link>
              )}
              <Link
                href="/start"
                className="flex h-12 items-center justify-center rounded-full border bg-background px-6 font-semibold max-sm:w-full"
              >
                Make your own wallet
              </Link>
              {[
                { site: 'youtube' as const, label: 'On YouTube', href: `https://youtu.be/${video.youtube}` },
                ...(video.x ? [{ site: 'x' as const, label: 'On X', href: video.x }] : []),
              ].map((p) => (
                <a
                  key={p.href}
                  href={p.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-12 items-center justify-center gap-2 rounded-full border bg-background px-5 font-semibold whitespace-nowrap max-sm:flex-1 max-sm:px-3"
                >
                  <BrandMark name={p.site} className="size-5" />
                  {p.label}
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </a>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
