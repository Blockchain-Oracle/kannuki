/**
 * Swap on QoreChain's own AMM (x/amm, testnet). Pools trade bank-form coins only; a fest token held on the EVM side is
 * moved to the main side inside the same transaction (MsgConvertERC20 first). Routes: the direct pool, else two hops
 * through QOR, all in ONE transaction (one approval). Every hop carries a min_out from the person's slippage, so the
 * chain refuses (amm 4) rather than fill at a worse price; trades over 5% price impact are refused by the chain (amm 18)
 * and blocked here first.
 */
import type { EncodeObject, UnifiedAccount } from '@qorechain/sdk'
import { ammSwapExactIn, ammSwapExactOut, bankSend, convertErc20 } from './msgs'
import { FEST_TOKENS, GAS, type Network, QOR } from './network'
import { denomMetadata, type SwapQuote } from './reads'
import { ChainHttpError, restGet } from './rest'

export interface Pool {
  id: bigint
  a: string
  b: string
  reserveA: bigint
  reserveB: bigint
}

export interface SwapToken {
  denom: string
  symbol: string
  decimals: number
}

/** The chain refuses trades above this price impact; the app stops at the same line. */
export const MAX_IMPACT_BPS = 500
/** Above this, the quote card warns. */
export const WARN_IMPACT_BPS = 200
export const DEFAULT_SLIPPAGE_BPS = 50

export async function listPools(net: Network): Promise<Pool[]> {
  const body = await restGet<{
    pools: {
      id: string
      token_a: string
      token_b: string
      reserve_a: string
      reserve_b: string
      status: string
    }[]
  }>(net, '/qorechain/amm/v1/pools')
  return body.pools
    .filter((p) => p.status === 'active' && BigInt(p.reserve_a) > 0n && BigInt(p.reserve_b) > 0n)
    .map((p) => ({
      id: BigInt(p.id),
      a: p.token_a,
      b: p.token_b,
      reserveA: BigInt(p.reserve_a),
      reserveB: BigInt(p.reserve_b),
    }))
}

/** Every token that trades in some pool, with its symbol and decimals (QOR first). */
export async function swapTokens(net: Network, pools: Pool[]): Promise<SwapToken[]> {
  const meta = await denomMetadata(net).catch(() => new Map<string, { symbol: string; decimals: number }>())
  const denoms = new Set<string>()
  for (const p of pools) {
    denoms.add(p.a)
    denoms.add(p.b)
  }
  const out: SwapToken[] = []
  for (const d of denoms) {
    if (d === QOR.denom) continue
    const fest = FEST_TOKENS.find((t) => `erc20:${t.address}`.toLowerCase() === d.toLowerCase())
    const m = meta.get(d)
    out.push({
      denom: d,
      symbol: fest?.symbol ?? m?.symbol ?? d.slice(0, 10),
      decimals: fest?.decimals ?? m?.decimals ?? 0,
    })
  }
  out.sort((x, y) => x.symbol.localeCompare(y.symbol))
  return [{ denom: QOR.denom, symbol: QOR.symbol, decimals: QOR.decimals }, ...out]
}

const pair = (p: Pool, x: string, y: string) => (p.a === x && p.b === y) || (p.a === y && p.b === x)

/** Every way through: each direct pool, and two hops via QOR. Empty when the tokens never meet. */
export function findRoutes(pools: Pool[], from: string, to: string): Pool[][] {
  if (from === to) return []
  const routes: Pool[][] = pools.filter((p) => pair(p, from, to)).map((p) => [p])
  if (from !== QOR.denom && to !== QOR.denom) {
    for (const a of pools.filter((p) => pair(p, from, QOR.denom)))
      for (const b of pools.filter((p) => pair(p, QOR.denom, to))) routes.push([a, b])
  }
  return routes
}

/** The price impact the chain reported when it refused a quote ("impact 8841 bps over the pool price…"). */
export function refusedImpact(e: unknown): number | null {
  if (!(e instanceof ChainHttpError)) return null
  const m = /impact (\d+) bps/.exec(JSON.stringify(e.body))
  return m ? Number(m[1]) : null
}

export type BestQuote =
  | { ok: true; quote: RouteQuote }
  | { ok: false; reason: 'no-route' | 'impact'; impactBps?: number }

/** Quote every route and keep the one that gives the most; the chain's own refusals say why none works. */
export async function bestQuote(
  net: Network,
  pools: Pool[],
  from: string,
  to: string,
  amountIn: bigint,
): Promise<BestQuote> {
  const routes = findRoutes(pools, from, to)
  if (routes.length === 0) return { ok: false, reason: 'no-route' }
  const results = await Promise.all(
    routes.map((r) => quoteRoute(net, r, from, amountIn).catch((e: unknown) => e)),
  )
  const good = results.filter(
    (r): r is RouteQuote => !(r instanceof Error) && typeof r === 'object' && r !== null && 'amountOut' in r,
  )
  if (good.length) return { ok: true, quote: good.reduce((x, y) => (y.amountOut > x.amountOut ? y : x)) }
  const impacts = results.map(refusedImpact).filter((x): x is number => x !== null)
  return { ok: false, reason: 'impact', impactBps: impacts.length ? Math.min(...impacts) : undefined }
}

export interface RouteQuote {
  route: Pool[]
  /** Denoms along the way: [from, (QOR), to]. */
  path: string[]
  amountIn: bigint
  amountOut: bigint
  /** Pool fees, in each hop's input token. */
  fees: bigint[]
  /** Worst hop's price impact (the chain checks each hop against 5%). */
  impactBps: number
}

async function quoteHop(net: Network, poolId: bigint, denomIn: string, amountIn: bigint): Promise<SwapQuote> {
  const q = new URLSearchParams({
    pool_id: poolId.toString(),
    denom_in: denomIn,
    amount_in: amountIn.toString(),
  })
  const body = await restGet<{ amount_out: string; fee: string; impact_bps: number }>(
    net,
    `/qorechain/amm/v1/quote/exact_in?${q}`,
  )
  return { amountOut: BigInt(body.amount_out), fee: BigInt(body.fee), impactBps: Number(body.impact_bps) }
}

/** Quote a whole route by asking the chain hop by hop (its own math, its own fee). */
export async function quoteRoute(
  net: Network,
  route: Pool[],
  from: string,
  amountIn: bigint,
): Promise<RouteQuote> {
  const path = [from]
  const fees: bigint[] = []
  let amount = amountIn
  let impact = 0
  let denom = from
  for (const p of route) {
    const q = await quoteHop(net, p.id, denom, amount)
    fees.push(q.fee)
    impact = Math.max(impact, q.impactBps)
    denom = p.a === denom ? p.b : p.a
    path.push(denom)
    amount = q.amountOut
  }
  return { route, path, amountIn, amountOut: amount, fees, impactBps: impact }
}

export const withSlippage = (amount: bigint, bps: number) => (amount * BigInt(10_000 - bps)) / 10_000n

/**
 * The messages for one swap: (move from the EVM side) → hop 1 → (hop 2). Hop 2 spends exactly hop 1's guaranteed
 * minimum, so it can't fail for lack of input; anything above the minimum stays in the wallet. The slippage is split
 * across the hops and the last hop's minimum is never below the one the review shows ("You get at least"), so the
 * chain refuses the whole swap rather than fill below it (Codex S15 review).
 */
export async function swapMsgs(
  net: Network,
  account: UnifiedAccount,
  quote: RouteQuote,
  slippageBps: number,
  fromMain: bigint,
): Promise<{ msgs: EncodeObject[]; gas: number; minOut: bigint }> {
  const msgs: EncodeObject[] = []
  let gas = 0
  const from = quote.path[0] ?? ''
  if (from.startsWith('erc20:') && quote.amountIn > fromMain) {
    msgs.push(convertErc20(account, from.slice(6), (quote.amountIn - fromMain).toString()))
    gas += GAS.convertErc20
  }
  let amount = quote.amountIn
  let minOut = 0n
  const hops = quote.route.length
  const perHop = hops > 1 ? Math.floor(slippageBps / hops) : slippageBps
  const shown = withSlippage(quote.amountOut, slippageBps)
  for (let i = 0; i < hops; i++) {
    const pool = quote.route[i]
    const denomIn = quote.path[i] ?? ''
    const denomOut = quote.path[i + 1] ?? ''
    if (!pool) break
    // Re-quote later hops on the amount they're guaranteed to receive.
    const expected =
      i === 0
        ? quote.route.length === 1
          ? quote.amountOut
          : (await quoteHop(net, pool.id, denomIn, amount)).amountOut
        : (await quoteHop(net, pool.id, denomIn, amount)).amountOut
    minOut = withSlippage(expected, perHop)
    if (i === hops - 1 && minOut < shown) minOut = shown
    msgs.push(
      ammSwapExactIn(
        account.cosmos,
        pool.id,
        { denom: denomIn, amount: amount.toString() },
        denomOut,
        minOut.toString(),
      ),
    )
    gas += GAS.ammSwap
    amount = minOut
  }
  return { msgs, gas, minOut }
}

/**
 * Pay someone in a token you don't hold (scan-to-pay): buy exactly the amount they asked for with QOR (exact-out swap,
 * capped by slippage) and send it, in one transaction.
 */
export async function swapAndSendMsgs(
  net: Network,
  account: UnifiedAccount,
  pool: Pool,
  payDenom: string,
  want: { denom: string; amount: bigint },
  to: string,
  slippageBps: number,
): Promise<{ msgs: EncodeObject[]; gas: number; maxIn: bigint }> {
  const q = new URLSearchParams({
    pool_id: pool.id.toString(),
    denom_out: want.denom,
    amount_out: want.amount.toString(),
  })
  const body = await restGet<{ amount_in: string }>(net, `/qorechain/amm/v1/quote/exact_out?${q}`)
  const maxIn = (BigInt(body.amount_in) * BigInt(10_000 + slippageBps)) / 10_000n
  return {
    msgs: [
      ammSwapExactOut(
        account.cosmos,
        pool.id,
        payDenom,
        { denom: want.denom, amount: want.amount.toString() },
        maxIn.toString(),
      ),
      bankSend(account.cosmos, to, [{ denom: want.denom, amount: want.amount.toString() }]),
    ],
    gas: GAS.ammSwap + GAS.bankSend,
    maxIn,
  }
}
