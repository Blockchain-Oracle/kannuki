'use client'

/**
 * A half-circle dial for choosing or showing an amount: drag along the arc, tap − or +, use the arrow keys, or type
 * the number in the middle. Read-only, it shows how much of a limit is left.
 */
import { Minus, Plus } from 'lucide-react'
import { useId, useRef } from 'react'

const W = 300
const CX = W / 2
const CY = 156
const R = 126
const TICKS = 21

const point = (fraction: number, radius = R) => {
  const a = Math.PI * (1 - fraction)
  return { x: CX + radius * Math.cos(a), y: CY - radius * Math.sin(a) }
}
const arc = (to: number) => {
  const end = point(Math.min(Math.max(to, 0.0001), 1))
  return `M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${end.x} ${end.y}`
}

export function ArcDial({
  value,
  min = 0,
  max,
  step = 1,
  unit,
  label,
  onChange,
  text,
  onText,
  minLabel,
  maxLabel,
}: {
  value: number
  min?: number
  max: number
  step?: number
  unit: string
  label: string
  /** Leave out for a read-only dial. */
  onChange?: (v: number) => void
  /** The number as typed (so "2." and "" can exist while typing). */
  text?: string
  onText?: (t: string) => void
  minLabel?: string
  maxLabel?: string
}) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const fraction = max > min ? Math.min(Math.max((value - min) / (max - min), 0), 1) : 0
  const thumb = point(fraction)
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step))
  const set = (v: number) => onChange?.(Number(snap(v).toFixed(6)))

  const fromPointer = (e: React.PointerEvent) => {
    const box = svg.current?.getBoundingClientRect()
    if (!box) return
    const x = ((e.clientX - box.left) / box.width) * W - CX
    const y = CY - ((e.clientY - box.top) / box.height) * (CY + 24)
    // Below the dial's base line counts as its nearer end.
    const a = y <= 0 ? (x < 0 ? Math.PI : 0) : Math.atan2(y, x)
    set(min + (1 - a / Math.PI) * (max - min))
  }

  return (
    <div className="relative mx-auto w-full max-w-[340px] select-none">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${CY + 24}`}
        aria-hidden="true"
        className={`w-full touch-none ${onChange ? 'cursor-pointer' : ''}`}
        onPointerDown={
          onChange
            ? (e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                fromPointer(e)
              }
            : undefined
        }
        onPointerMove={onChange ? (e) => e.buttons === 1 && fromPointer(e) : undefined}
      >
        {Array.from({ length: TICKS }, (_, i) => {
          const f = i / (TICKS - 1)
          const a = point(f, R - 20)
          const b = point(f, R - (i % 5 === 0 ? 30 : 25))
          return (
            <line
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed tick marks
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className={f <= fraction ? 'stroke-foreground/45' : 'stroke-foreground/15'}
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          )
        })}
        <path d={arc(1)} className="fill-none stroke-surface-2" strokeWidth={16} strokeLinecap="round" />
        {fraction > 0 && (
          <path
            d={arc(fraction)}
            className="fill-none stroke-foreground transition-[d] duration-150"
            strokeWidth={16}
            strokeLinecap="round"
          />
        )}
        {onChange && (
          <>
            <circle
              cx={thumb.x}
              cy={thumb.y}
              r={15}
              className="fill-background stroke-foreground"
              strokeWidth={4}
            />
            <circle cx={thumb.x} cy={thumb.y} r={4} className="fill-foreground" />
          </>
        )}
      </svg>
      {onChange && (
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => set(Number(e.target.value))}
          aria-label={label}
          aria-valuetext={`${value} ${unit}`}
          className="sr-only"
        />
      )}
      {/* The amount, in the dial's mouth. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[30px] flex flex-col items-center">
        <span className="text-[13px] text-muted-foreground">{label}</span>
        <span className="flex items-baseline gap-1.5">
          {onText ? (
            <input
              id={id}
              value={text ?? String(value)}
              onChange={(e) => onText(e.target.value)}
              inputMode="decimal"
              aria-label={`${label} (${unit})`}
              style={{ width: `${Math.max((text ?? String(value)).length, 1) + 0.4}ch` }}
              className="pointer-events-auto rounded-lg bg-transparent text-center font-display text-[52px] leading-none tabular outline-none focus:bg-surface"
            />
          ) : (
            <span className="font-display text-[52px] leading-none tabular">{text ?? value}</span>
          )}
          <span className="text-[20px] font-semibold">{unit}</span>
        </span>
      </div>
      <div className="flex items-center justify-between px-0.5">
        {onChange ? (
          <button
            type="button"
            aria-label={`Less: ${label}`}
            onClick={() => set(value - step)}
            className="grid size-11 place-items-center rounded-full bg-surface transition-colors hover:bg-surface-2"
          >
            <Minus className="size-5" />
          </button>
        ) : (
          <span className="text-sm text-muted-foreground tabular">{minLabel}</span>
        )}
        {onChange && (minLabel || maxLabel) ? (
          <span className="text-xs text-muted-foreground tabular">
            {minLabel} to {maxLabel}
          </span>
        ) : null}
        {onChange ? (
          <button
            type="button"
            aria-label={`More: ${label}`}
            onClick={() => set(value + step)}
            className="grid size-11 place-items-center rounded-full bg-surface transition-colors hover:bg-surface-2"
          >
            <Plus className="size-5" />
          </button>
        ) : (
          <span className="text-sm text-muted-foreground tabular">{maxLabel}</span>
        )}
      </div>
    </div>
  )
}
