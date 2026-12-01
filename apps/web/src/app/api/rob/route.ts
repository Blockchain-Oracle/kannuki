import { z } from 'zod'
import { NETWORKS } from '@/lib/chain/network'
import { restPost } from '@/lib/chain/rest'
import { db, hasDatabase } from '@/server/db/client'
import { robAttempts } from '@/server/db/schema'
import { ipHash, rateLimit } from '@/server/rate-limit'
import { isFromAccount, robFeed, robmeConfig, robmeSnapshot, robStats } from '@/server/robme'

/** The public wallet: its published words, live balance, when it last moved, and the attempts so far. */
export async function GET(): Promise<Response> {
  const cfg = robmeConfig()
  if (!cfg) return Response.json({ ready: false })
  const [snap, stats, feed] = await Promise.all([
    robmeSnapshot(cfg.qor1).catch(() => null),
    robStats(),
    robFeed(),
  ])
  return Response.json(
    {
      ready: true,
      ...cfg,
      balanceUqor: snap?.balanceUqor ?? null,
      lastOutgoing: snap?.lastOutgoing ?? null,
      stats,
      feed,
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}

const Attempt = z.object({
  action: z.enum(['send', 'rotate', 'window', 'own-tool']),
  txBytes: z.string().max(90_000),
})

/**
 * Relay a visitor's own signed attempt to QoreChain and record the chain's answer. The server signs nothing: it
 * forwards the visitor's bytes exactly, so every refusal shown is QoreChain's verdict.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = Attempt.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'bad-attempt' }, { status: 400 })
  const cfg = robmeConfig()
  if (!cfg) return Response.json({ error: 'not-ready' }, { status: 503 })
  if (!isFromAccount(parsed.data.txBytes, cfg.qor1))
    return Response.json({ error: 'not-this-wallet' }, { status: 400 })
  const ip = ipHash(request)
  const limit = rateLimit(`rob:${ip}`, 20, 60 * 60 * 1000)
  if (!limit.ok)
    return Response.json(
      { error: 'rate-limited', retryAfterSeconds: limit.retryAfterSeconds },
      { status: 429 },
    )
  const res = await restPost<{
    tx_response?: { txhash: string; code: number; codespace?: string; raw_log?: string }
  }>(NETWORKS.testnet, '/cosmos/tx/v1beta1/txs', {
    tx_bytes: parsed.data.txBytes,
    mode: 'BROADCAST_MODE_SYNC',
  }).catch((e: unknown) => ({ error: String(e) }) as { tx_response?: undefined; error: string })
  const r = res.tx_response
  if (!r) return Response.json({ error: 'chain-unreachable' }, { status: 502 })
  let attemptId: number | null = null
  if (hasDatabase()) {
    const database = await db()
    const rows = await database
      .insert(robAttempts)
      .values({
        network: 'testnet',
        action: parsed.data.action,
        codespace: r.codespace ?? null,
        code: r.code,
        txHash: r.code === 0 ? r.txhash : null,
        ipHash: ip,
      })
      .returning({ id: robAttempts.id })
    attemptId = rows[0]?.id ?? null
  }
  return Response.json({
    attemptId,
    code: r.code,
    codespace: r.codespace ?? '',
    rawLog: (r.raw_log ?? '').slice(0, 400),
    hash: r.txhash,
  })
}
