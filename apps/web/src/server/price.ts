import 'server-only'

/**
 * QOR's market price (MEXC QOR/USDT, the venue QOR trades on), cached 30 s so visitors don't each call MEXC. Used by
 * /api/price and by pages that render a dollar amount on the server (rob-me and its share card).
 */
type Cached = { at: number; body: { usd: number; changePct: number } | null }
const g = globalThis as unknown as { __kannukiPrice?: Cached }

export async function qorPrice(): Promise<{ usd: number; changePct: number } | null> {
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
  return g.__kannukiPrice.body
}
