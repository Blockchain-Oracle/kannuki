/**
 * Exchange rates for showing balances in local money (USD base), from open.er-api.com (keyless, daily ECB-and-more
 * rates). Cached six hours; when the source is down, the last answer stands and the app keeps showing USD.
 */
const CURRENCIES = ['USD', 'NGN', 'EUR', 'GBP', 'TRY'] as const
let cache: { at: number; body: { rates: Record<string, number>; updated: string } } | null = null

export async function GET(): Promise<Response> {
  if (!cache || Date.now() - cache.at > 6 * 60 * 60_000) {
    try {
      const r = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(8000) })
      const d = (await r.json()) as {
        result?: string
        rates?: Record<string, number>
        time_last_update_utc?: string
      }
      if (d.result === 'success' && d.rates) {
        const rates = Object.fromEntries(CURRENCIES.map((c) => [c, d.rates?.[c] ?? (c === 'USD' ? 1 : 0)]))
        cache = { at: Date.now(), body: { rates, updated: d.time_last_update_utc ?? '' } }
      }
    } catch {
      // keep the last answer
    }
  }
  return Response.json(cache?.body ?? { rates: { USD: 1 }, updated: '' }, {
    headers: { 'Cache-Control': 'public, max-age=3600' },
  })
}
