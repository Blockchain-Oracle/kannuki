import { z } from 'zod'
import { NETWORKS } from '@/lib/chain/network'
import { restPost } from '@/lib/chain/rest'
import { db, hasDatabase } from '@/server/db/client'
import { robAttempts } from '@/server/db/schema'
import { ipHash, rateLimit } from '@/server/rate-limit'
import { dareView, isAttackOn, robmeConfig, robState } from '@/server/robme'

export const dynamic = 'force-dynamic'

/** Both wallets on /rob-me: the testnet public wallet and the mainnet dare (words only once the chain guard passes). */
export async function GET(): Promise<Response> {
  return Response.json(await robState(true), { headers: { 'cache-control': 'no-store' } })
}

const Attempt = z.object({
  network: z.enum(['testnet', 'mainnet']).default('testnet'),
  action: z.enum(['send', 'rotate', 'window']),
  txBytes: z.string().max(90_000),
})

/**
 * Relay a visitor's own signed attempt to QoreChain and record the chain's answer. The server signs nothing: it
 * forwards the visitor's bytes exactly, so every refusal shown is QoreChain's verdict. Mainnet bytes are relayed only
 * while the dare is live, and only when every message acts as the dare's own account.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = Attempt.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'bad-attempt' }, { status: 400 })
  const { network, action, txBytes } = parsed.data
  const ip = ipHash(request)
  const limit = rateLimit(`rob:${ip}`, 20, 60 * 60 * 1000)
  if (!limit.ok)
    return Response.json(
      { error: 'rate-limited', retryAfterSeconds: limit.retryAfterSeconds },
      { status: 429 },
    )
  let qor1: string
  let target: (typeof NETWORKS)[keyof typeof NETWORKS]
  if (network === 'testnet') {
    const cfg = robmeConfig()
    if (!cfg) return Response.json({ error: 'not-ready' }, { status: 503 })
    qor1 = cfg.qor1
    target = NETWORKS.testnet
  } else {
    const dare = await dareView(false)
    if (dare.phase !== 'live') return Response.json({ error: 'dare-not-live' }, { status: 409 })
    qor1 = dare.qor1
    target = NETWORKS[dare.network]
  }
  if (!isAttackOn(txBytes, action, qor1)) return Response.json({ error: 'not-this-wallet' }, { status: 400 })
  const res = await restPost<{
    tx_response?: { txhash: string; code: number; codespace?: string; raw_log?: string }
  }>(target, '/cosmos/tx/v1beta1/txs', {
    tx_bytes: txBytes,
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
        network: target.id,
        action,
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
