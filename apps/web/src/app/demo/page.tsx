import { ArrowUpRight } from 'lucide-react'
import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { BrandMark } from '@/components/brand/brand-mark'
import { LandingNav } from '@/components/landing/landing-nav'
import { DEMO_VIDEOS } from '@/lib/demo'

export const metadata: Metadata = {
  title: 'Demo',
  description:
    'Watch the 12 words fail: the $100 mainnet dare whose seed phrase is public, and the wallet around it.',
}

/** Only videos that are up have a tab; the first one is the default. */
const VIDEOS = DEMO_VIDEOS.filter((v) => v.youtube)

export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams
  const video = VIDEOS.find((x) => x.id === v) ?? VIDEOS[0]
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
        <h1 className="text-[40px] leading-[1.02] font-medium tracking-[-0.045em] text-balance sm:text-[60px]">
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
            <p className="mt-4 max-w-2xl text-pretty text-muted-foreground">{video.blurb}</p>
            <div className="mt-6 aspect-video w-full overflow-hidden rounded-3xl border bg-black">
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
              <Link
                href={video.next.href as Route}
                className="flex h-12 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground"
              >
                {video.next.label}
              </Link>
              {video.posts.map((p) => (
                <a
                  key={p.href}
                  href={p.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-12 items-center gap-2 rounded-full border bg-background px-5 font-semibold"
                >
                  <BrandMark name={p.site} className="size-5" />
                  {p.label}
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </a>
              ))}
              <Link
                href="/start"
                className="flex h-12 items-center rounded-full border bg-background px-6 font-semibold"
              >
                Make your own wallet
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
