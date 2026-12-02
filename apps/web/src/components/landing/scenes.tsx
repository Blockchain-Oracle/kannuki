'use client'

/**
 * Three scenes that share one stage. On a laptop the words scroll on the left while the picture stays pinned on the
 * right and changes with the scene in view; on a phone each scene is words, then its picture.
 */
import { ArrowRight } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { AskStage } from './ask-stage'
import { ConnectStage } from './connect-stage'
import { TwoKeys } from './two-keys'

const SCENES = [
  {
    eyebrow: 'Two keys',
    title: 'Phish the words. Get nothing.',
    body: 'QoreChain checks two signatures. Kannuki makes the second key on your device, never from your 12 words.',
    link: { label: 'How it works', href: '/docs/how-it-works' },
    Visual: TwoKeys,
  },
  {
    eyebrow: 'Ask Kannuki',
    title: 'Say it. It fills the screen. You approve.',
    body: 'Type or speak, in English, French, Turkish or Pidgin. It never signs for you.',
    link: { label: 'How Ask Kannuki works', href: '/docs/features/ask-kannuki' },
    Visual: AskStage,
  },
  {
    eyebrow: 'For apps',
    title: 'Apps ask. You see who, and what.',
    body: 'Kannuki shows up in an app’s own wallet list. Sign in, pay, swap, stake, call a contract: each opens its own window, signed with both keys.',
    link: { label: 'See an app use it', href: '/connect' },
    Visual: ConnectStage,
  },
]

export function Scenes() {
  const [active, setActive] = useState(0)
  const steps = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.scene))
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    )
    for (const el of steps.current) if (el) io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <section className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-16">
      <div>
        {SCENES.map((s, i) => (
          <div
            key={s.eyebrow}
            ref={(el) => {
              steps.current[i] = el
            }}
            data-scene={i}
            className="flex flex-col justify-center py-14 text-center lg:min-h-[86vh] lg:py-0 lg:text-left"
          >
            <p className="text-[13px] font-semibold tracking-[0.2em] text-link uppercase">{s.eyebrow}</p>
            <h2 className="mt-4 text-[36px] leading-[1.08] font-medium tracking-[-0.04em] text-balance sm:text-[52px]">
              {s.title}
            </h2>
            <p className="mx-auto mt-5 max-w-md text-[19px] leading-relaxed text-muted-foreground lg:mx-0">
              {s.body}
            </p>
            <Link
              href={s.link.href as Route}
              className="mt-6 inline-flex items-center justify-center gap-1.5 font-semibold text-link lg:justify-start"
            >
              {s.link.label} <ArrowRight className="size-4" />
            </Link>
            <div className="mt-12 text-left lg:hidden">
              <s.Visual />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden lg:block">
        <div className="sticky top-0 grid h-screen place-items-center">
          {SCENES.map((s, i) => (
            <div
              key={s.eyebrow}
              aria-hidden={active !== i}
              inert={active !== i}
              className={`col-start-1 row-start-1 w-full max-w-[700px] transition-all duration-500 ${active === i ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0'}`}
            >
              <s.Visual />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
