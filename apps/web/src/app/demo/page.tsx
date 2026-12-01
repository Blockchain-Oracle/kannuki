import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/brand/gate-mark'
import { DEMO_FILE, DEMO_POSTER, DEMO_YOUTUBE_ID } from '@/lib/demo'

export const metadata: Metadata = {
  title: 'Demo',
  description:
    'Kannuki in under two minutes: a wallet whose 12 words are public, robbed live and refused by QoreChain, then the wallet around it.',
}

const STEPS: { at: string; what: string; href: string }[] = [
  { at: '0:00', what: 'The problem: seed phrases get phished', href: '/' },
  { at: '0:20', what: 'Our public wallet: its 12 words are on the page', href: '/rob-me' },
  { at: '0:25', what: 'Rob it with the words: refused by QoreChain, pqc 21', href: '/rob-me' },
  { at: '0:39', what: 'Why: key two is random, behind your Face ID, registered first', href: '/docs/how-it-works' },
  { at: '0:51', what: 'The wallet around it: receive, swap, stake, vault, allowance, phone approval', href: '/app' },
  { at: '1:12', what: 'Ask Kannuki: say or type what you want; you approve', href: '/app?sheet=command' },
] = [
  { at: '0:00', what: 'The problem: seed phrases get phished', href: '/' },
  { at: '0:18', what: 'Our public wallet: its 12 words are on the page', href: '/rob-me' },
  { at: '0:23', what: 'Rob it with the words: refused by QoreChain, pqc 21', href: '/rob-me' },
  {
    at: '0:35',
    what: 'Why: key two is random, behind your Face ID, registered first',
    href: '/docs/how-it-works',
  },
  {
    at: '0:46',
    what: 'The wallet around it: receive, swap, stake, vault, allowance, phone approval',
    href: '/app',
  },
  { at: '1:05', what: 'Ask Kannuki: say or type what you want; you approve', href: '/app?sheet=command' },
]

export default function Page() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-2">
          <Link
            href={'/docs' as Route}
            className="rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            Docs
          </Link>
          <Link
            href="/app"
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Open wallet
          </Link>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16">
        <h1 className="font-display text-[40px] leading-none sm:text-[56px]">Kannuki in 90 seconds</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Recorded on kannuki.xyz against QoreChain testnet: the refusals are the chain’s real answers.
        </p>
        <div className="mt-8 aspect-video w-full overflow-hidden rounded-3xl border bg-black">
          {DEMO_YOUTUBE_ID ? (
            <iframe
              className="size-full"
              src={`https://www.youtube-nocookie.com/embed/${DEMO_YOUTUBE_ID}`}
              title="Kannuki demo"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            // biome-ignore lint/a11y/useMediaCaption: captions are burned into the video
            <video
              className="size-full"
              src={DEMO_FILE}
              poster={DEMO_POSTER}
              controls
              playsInline
              preload="metadata"
            />
          )}
        </div>
        <ol className="mt-8 grid gap-2 sm:grid-cols-2">
          {STEPS.map((s) => (
            <li key={s.at}>
              <Link
                href={s.href as Route}
                className="flex items-start gap-3 rounded-2xl bg-surface p-4 hover:bg-surface-2"
              >
                <span className="font-mono text-sm text-muted-foreground tabular">{s.at}</span>
                <span className="text-[15px]">{s.what}</span>
              </Link>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/rob-me"
            className="flex h-12 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground"
          >
            Try to rob it yourself
          </Link>
          <Link href="/start" className="flex h-12 items-center rounded-full bg-surface px-6 font-semibold">
            Make your own wallet
          </Link>
        </div>
      </main>
    </div>
  )
}
