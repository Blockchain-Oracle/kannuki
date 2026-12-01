import { encode } from 'uqr'

/** A QR code drawn as SVG in the theme's text colour on a white tile (scanners need contrast), with the gate mark. */
export function Qr({ value, size = 220, label }: { value: string; size?: number; label: string }) {
  const { data } = encode(value, { ecc: 'Q', border: 0 })
  const n = data.length
  const cell = 100 / n
  const rects: string[] = []
  data.forEach((row, y) => {
    row.forEach((on, x) => {
      if (on) rects.push(`M${x * cell} ${y * cell}h${cell}v${cell}h-${cell}z`)
    })
  })
  return (
    <div className="rounded-3xl bg-white p-4" style={{ width: size + 32 }}>
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        role="img"
        aria-label={label}
        shapeRendering="crispEdges"
      >
        <path d={rects.join('')} fill="#131416" />
      </svg>
    </div>
  )
}
