'use client'

import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { formatChange } from '@/lib/format'

const RANGES = ['1D', '1W', '1M', '3M', '1Y', 'All'] as const

/** A bare line chart (no axes), high and low marked, crosshair on hover/touch updates the price above it. */
export function PriceChart({ onHover }: { onHover?: (p: { price: number; at: number } | null) => void }) {
  const [range, setRange] = useState<(typeof RANGES)[number]>('1D')
  const [hover, setHover] = useState<number | null>(null)
  const q = useQuery({
    queryKey: ['chart', range],
    queryFn: async () =>
      (await fetch(`/api/price/chart?range=${range}`).then((r) => r.json())) as {
        points: [number, number][]
      },
    staleTime: 60_000,
  })
  const pts = q.data?.points ?? []
  const geo = useMemo(() => {
    if (pts.length < 2) return null
    const ys = pts.map((p) => p[1])
    const min = Math.min(...ys)
    const max = Math.max(...ys)
    const span = max - min || 1
    const xy = pts.map((p, i) => [(i / (pts.length - 1)) * 100, 4 + (1 - (p[1] - min) / span) * 92] as const)
    return {
      min,
      max,
      xy,
      path: xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(''),
    }
  }, [pts])
  const up = pts.length > 1 && pts[pts.length - 1][1] >= pts[0][1]
  const change = pts.length > 1 ? ((pts[pts.length - 1][1] - pts[0][1]) / pts[0][1]) * 100 : null

  return (
    <div>
      <p className={`text-sm font-medium ${up ? 'text-success' : 'text-error'}`}>
        {formatChange(change)}{' '}
        <span className="text-muted-foreground">{range === 'All' ? 'all time' : `past ${range}`}</span>
      </p>
      <div className="relative mt-3 h-48 pt-5 pb-5">
        {q.isLoading || !geo ? (
          <div className="h-full animate-pulse rounded-2xl bg-surface" />
        ) : (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-full w-full touch-none"
            role="img"
            aria-label="QOR price chart"
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              const i = Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1))
              const k = Math.max(0, Math.min(pts.length - 1, i))
              setHover(k)
              onHover?.({ price: pts[k][1], at: pts[k][0] })
            }}
            onPointerLeave={() => {
              setHover(null)
              onHover?.(null)
            }}
          >
            <path
              d={geo.path}
              fill="none"
              className={up ? 'stroke-success' : 'stroke-error'}
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
            {hover !== null && (
              <>
                <line
                  x1={geo.xy[hover][0]}
                  x2={geo.xy[hover][0]}
                  y1="0"
                  y2="100"
                  className="stroke-border"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={geo.xy[hover][0]}
                  cy={geo.xy[hover][1]}
                  r="1.4"
                  className={up ? 'fill-success' : 'fill-error'}
                />
              </>
            )}
          </svg>
        )}
        {geo && (
          <>
            <span className="absolute top-0 right-0 text-xs leading-none text-muted-foreground tabular">
              ${geo.max.toPrecision(4)}
            </span>
            <span className="absolute bottom-0 left-0 text-xs leading-none text-muted-foreground tabular">
              ${geo.min.toPrecision(4)}
            </span>
          </>
        )}
      </div>
      <div className="mt-3 flex justify-between">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRange(r)}
            className={`rounded-full px-3 py-1 text-sm font-medium ${range === r ? 'bg-surface-2' : 'text-muted-foreground'}`}
          >
            {r}
          </button>
        ))}
      </div>
    </div>
  )
}
