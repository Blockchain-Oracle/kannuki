import { encode } from 'uqr'

/**
 * A QR code drawn as SVG on a white tile (scanners need contrast). With a logo, error correction goes up to H (30%) and
 * the network's logo sits in the centre on a white cut-out covering well under that, so every scanner still reads it.
 */
export function Qr({
  value,
  size = 220,
  label,
  logo,
}: {
  value: string
  size?: number
  label: string
  logo?: string
}) {
  const { data } = encode(value, { ecc: logo ? 'H' : 'Q', border: 0 })
  const n = data.length
  const cell = 100 / n
  const rects: string[] = []
  data.forEach((row, y) => {
    row.forEach((on, x) => {
      if (on) rects.push(`M${x * cell} ${y * cell}h${cell}v${cell}h-${cell}z`)
    })
  })
  const hole = 22
  const at = (100 - hole) / 2
  return (
    <div className="rounded-3xl border bg-white p-4" style={{ width: size + 32 }}>
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        role="img"
        aria-label={label}
        shapeRendering="crispEdges"
      >
        <path d={rects.join('')} fill="#131416" />
        {logo && (
          <>
            <rect
              x={at - 1.5}
              y={at - 1.5}
              width={hole + 3}
              height={hole + 3}
              rx={6}
              fill="#fff"
              shapeRendering="auto"
            />
            <image href={logo} x={at} y={at} width={hole} height={hole} clipPath="inset(0 round 5)" />
          </>
        )}
      </svg>
    </div>
  )
}
