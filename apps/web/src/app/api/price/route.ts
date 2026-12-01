/**
 * QOR's market price (MEXC QOR/USDT, the venue QOR trades on), cached for 30 s so visitors don't each call MEXC.
 * Test tokens have no market price and are shown as "—".
 */
type Cached = { at: number; body: { usd: number; changePct: number } | null }
const g = globalThis as unknown as { __kannukiPrice?: Cached }

export async function GET(): Promise<Response> {
  const now = Date.now()
  if (!g.__kannukiPrice || now - g.__kannukiPrice.at > 30_000) {
    try {
      const res = await fetch('https://api.mexc.com/api/v3/ticker/24hr?symbol=QORUSDT', {
        signal: AbortSignal.timeout(4000),
        cache: 'no-store',
      })
      const t = (await res.json()) as { lastPrice?: string; priceChangePercent?: string }
      const usd = Number(t.lastPrice)
      g.__kannukiPrice = {
        at: now,
        body:
          Number.isFinite(usd) && usd > 0
            ? { usd, changePct: Number(t.priceChangePercent ?? 0) * 100 }
            : null,
      }
    } catch {
      g.__kannukiPrice = { at: now, body: g.__kannukiPrice?.body ?? null }
    }
  }
  return Response.json({ qor: g.__kannukiPrice.body }, { headers: { 'cache-control': 'public, max-age=15' } })
}
