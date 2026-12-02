'use client'

import { useEffect, useState } from 'react'

/** The headline's last line, changing every few seconds: each thing the words alone can't take. */
export function RotatingLine({ lines, every = 2600 }: { lines: string[]; every?: number }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setI((n) => (n + 1) % lines.length), every)
    return () => clearInterval(t)
  }, [lines.length, every])
  return (
    <span className="inline-block overflow-hidden">
      {/* Screen readers get the first line once; the changing one is decoration. */}
      <span className="sr-only">{lines[0]}</span>
      <span
        key={i}
        aria-hidden="true"
        className="inline-block whitespace-nowrap motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-500"
      >
        {lines[i]}
      </span>
    </span>
  )
}
