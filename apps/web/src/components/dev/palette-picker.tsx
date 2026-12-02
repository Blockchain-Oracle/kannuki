'use client'

/**
 * Colours picker, for choosing the palette on the real app (Abu, 2 Dec: "you should have done a template so I can
 * just choose"). It sets `data-palette` on <html> and flips light/dark, and remembers the choice in this browser. It
 * shows on localhost, or anywhere once opened with `?colours` in the address. Removed when the palette is settled.
 */
import { Palette } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'

const KEY = 'kannuki:palette'
const PALETTES = [
  {
    id: 'graphite',
    name: 'Graphite',
    note: 'White with a soft glow / greys. Black or white buttons.',
    dots: ['#f5f5f6', '#0e1016', '#111114'],
  },
  {
    id: 'lime',
    name: 'Graphite + lime',
    note: 'Same neutrals, lime buttons.',
    dots: ['#f5f5f6', '#b9f302', '#111114'],
  },
  {
    id: 'cobalt',
    name: 'Graphite + blue',
    note: 'Same neutrals, blue buttons.',
    dots: ['#f5f5f6', '#1f4bff', '#111114'],
  },
  {
    id: 'solar',
    name: 'Solar',
    note: 'Warm white / near-black, yellow buttons.',
    dots: ['#f6f5f0', '#ffe838', '#0e0e0f'],
  },
  {
    id: 'indigo',
    name: 'Indigo (first try)',
    note: 'The blue sidebar you didn’t like, for comparison.',
    dots: ['#e9ecff', '#1a1f5c', '#0a0c24'],
  },
] as const

export function PalettePicker() {
  const { resolvedTheme, setTheme } = useTheme()
  const [show, setShow] = useState(false)
  const [open, setOpen] = useState(false)
  const [palette, setPalette] = useState<string>('graphite')

  useEffect(() => {
    const saved = localStorage.getItem(KEY) ?? 'graphite'
    setPalette(saved)
    if (saved !== 'graphite') document.documentElement.dataset.palette = saved
    const asked = new URLSearchParams(window.location.search).has('colours')
    if (asked) localStorage.setItem(`${KEY}:show`, '1')
    setShow(
      asked ||
        localStorage.getItem(`${KEY}:show`) === '1' ||
        ['localhost', '127.0.0.1'].includes(window.location.hostname),
    )
  }, [])

  function pick(id: string) {
    setPalette(id)
    localStorage.setItem(KEY, id)
    if (id === 'graphite') delete document.documentElement.dataset.palette
    else document.documentElement.dataset.palette = id
  }

  if (!show) return null
  return (
    <div className="fixed right-4 bottom-24 z-[100] flex flex-col items-end text-sm lg:bottom-4">
      {open && (
        <div className="mb-2 w-[300px] rounded-3xl border bg-popover p-3 text-popover-foreground shadow-2xl">
          <div className="flex items-center justify-between px-1 pb-2">
            <span className="font-semibold">Colours</span>
            <span className="flex rounded-full bg-surface p-0.5 text-xs font-semibold">
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`rounded-full px-3 py-1 capitalize ${resolvedTheme === t ? 'bg-foreground text-background' : 'text-muted-foreground'}`}
                >
                  {t}
                </button>
              ))}
            </span>
          </div>
          <ul className="space-y-1">
            {PALETTES.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => pick(p.id)}
                  aria-pressed={palette === p.id}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left ${palette === p.id ? 'bg-surface ring-2 ring-ring' : 'hover:bg-hover'}`}
                >
                  <span className="flex shrink-0">
                    {p.dots.map((d, i) => (
                      <span
                        key={d + String(i)}
                        className="-ml-1.5 size-6 rounded-full border first:ml-0"
                        style={{ background: d }}
                      />
                    ))}
                  </span>
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">{p.note}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="px-1 pt-2 text-xs text-muted-foreground">
            Try each in Light and Dark, then tell Claude the name you want.
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-full border bg-popover px-4 font-semibold text-popover-foreground shadow-xl"
      >
        <Palette className="size-4" /> Colours
      </button>
    </div>
  )
}
