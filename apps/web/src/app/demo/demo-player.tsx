'use client'

import { ArrowUpRight, Play } from 'lucide-react'
/** The demo video and its chapters: a chapter plays the video from that moment; its arrow opens the real page. */
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { DEMO_FILE, DEMO_FILE_PHONE, DEMO_POSTER, DEMO_POSTER_PHONE, DEMO_YOUTUBE_ID } from '@/lib/demo'

export interface Step {
  at: string
  what: string
  href: string
}

const seconds = (at: string) => {
  const [m, s] = at.split(':').map(Number)
  return (m ?? 0) * 60 + (s ?? 0)
}

export function DemoPlayer({ steps }: { steps: Step[] }) {
  const video = useRef<HTMLVideoElement>(null)
  // Phones get the cut recorded at phone width; it's tall, so it sits in a narrower frame.
  const [phone, setPhone] = useState(false)
  useEffect(() => setPhone(window.matchMedia('(max-width: 640px)').matches), [])
  return (
    <>
      <div
        className={`mt-8 w-full overflow-hidden rounded-3xl border bg-black ${phone && !DEMO_YOUTUBE_ID ? 'mx-auto aspect-[780/1848] max-w-[360px]' : 'aspect-video'}`}
      >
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
            ref={video}
            className="size-full"
            key={phone ? 'phone' : 'wide'}
            src={phone ? DEMO_FILE_PHONE : DEMO_FILE}
            poster={phone ? DEMO_POSTER_PHONE : DEMO_POSTER}
            controls
            playsInline
            preload="metadata"
          />
        )}
      </div>
      <ol className="mt-8 grid gap-2 sm:grid-cols-2">
        {steps.map((s) => (
          <li key={s.at} className="flex items-stretch gap-1 rounded-2xl bg-background">
            <button
              type="button"
              disabled={Boolean(DEMO_YOUTUBE_ID)}
              onClick={() => {
                const v = video.current
                if (!v) return
                v.currentTime = seconds(s.at)
                void v.play()
                v.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }}
              className="flex flex-1 items-start gap-3 rounded-2xl p-4 text-left hover:bg-surface-2"
              aria-label={`Play from ${s.at}: ${s.what}`}
            >
              <span className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 font-mono text-xs text-link tabular">
                <Play className="size-3" /> {s.at}
              </span>
              <span className="text-[15px]">{s.what}</span>
            </button>
            <Link
              href={s.href as Route}
              aria-label={`Open ${s.href}`}
              title={`Open ${s.href}`}
              className="grid w-11 place-items-center rounded-2xl text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <ArrowUpRight className="size-4" />
            </Link>
          </li>
        ))}
      </ol>
    </>
  )
}
