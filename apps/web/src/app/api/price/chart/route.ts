/** QOR/USDT candles from MEXC for the asset sheet's chart, cached per range for 60 s. */
const RANGES = {
  '1D': { interval: '15m', limit: 96 },
  '1W': { interval: '60m', limit: 168 },
  '1M': { interval: '4h', limit: 180 },
  '3M': { interval: '1d', limit: 90 },
  '1Y': { interval: '1d', limit: 365 },
  All: { interval: '1W', limit: 300 },
} as const
type Range = keyof typeof RANGES
const g = globalThis as unknown as {
  __kannukiCandles?: Map<string, { at: number; points: [number, number][] }>
}
if (!g.__kannukiCandles) g.__kannukiCandles = new Map()
const cache = g.__kannukiCandles

export async function GET(request: Request): Promise<Response> {
  const range = (new URL(request.url).searchParams.get('range') ?? '1D') as Range
  const spec = RANGES[range] ?? RANGES['1D']
  const hit = cache.get(range)
  if (!hit || Date.now() - hit.at > 60_000) {
    try {
      const res = await fetch(
        `https://api.mexc.com/api/v3/klines?symbol=QORUSDT&interval=${spec.interval}&limit=${spec.limit}`,
        { signal: AbortSignal.timeout(5000), cache: 'no-store' },
      )
      const rows = (await res.json()) as [number, string, string, string, string][]
      cache.set(range, { at: Date.now(), points: rows.map((r) => [r[0], Number(r[4])]) })
    } catch {
      if (!hit) return Response.json({ points: [] }, { status: 502 })
    }
  }
  return Response.json(
    { points: cache.get(range)?.points ?? [] },
    { headers: { 'cache-control': 'public, max-age=30' } },
  )
}
