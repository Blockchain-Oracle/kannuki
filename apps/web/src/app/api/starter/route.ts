import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { bankSend } from '@/lib/chain/msgs'
import { FEST_TOKENS, GAS, NETWORKS } from '@/lib/chain/network'
import { restGet, restGetOrNull } from '@/lib/chain/rest'
import { signAndSend } from '@/lib/chain/tx'
import { db, hasDatabase } from '@/server/db/client'
import { starterGrants } from '@/server/db/schema'
import { serverEnv } from '@/server/env'
import { ipHash, rateLimit } from '@/server/rate-limit'
import { queued, starterAccount } from '@/server/treasury'

const Body = z.object({ address: z.string().regex(/^qor1[02-9ac-hj-np-z]{38}$/) })
const FUSD = `erc20:${FEST_TOKENS[0].address}`
/** Keep enough for the treasury's own fees. */
const FEE_RESERVE = 100_000n

async function treasuryBalances(address: string): Promise<Map<string, bigint>> {
  const body = await restGet<{ balances: { denom: string; amount: string }[] }>(
    NETWORKS.testnet,
    `/cosmos/bank/v1beta1/balances/${address}`,
  )
  return new Map(body.balances.map((b) => [b.denom, BigInt(b.amount)]))
}

/** What's left in the starter account, so the app can say so before anyone asks (Add funds). */
export async function GET(): Promise<Response> {
  const treasury = starterAccount()
  if (!treasury) return Response.json({ available: false, reason: 'not-configured' })
  const bal = await treasuryBalances(treasury.cosmos).catch(() => null)
  if (!bal) return Response.json({ available: false, reason: 'chain-unreachable' })
  const { STARTER_QOR_UQOR } = serverEnv()
  const qor = bal.get('uqor') ?? 0n
  return Response.json({
    available: qor >= STARTER_QOR_UQOR + FEE_RESERVE,
    grantsLeft: Number(qor / (STARTER_QOR_UQOR + 30_000n)),
    grantUqor: STARTER_QOR_UQOR.toString(),
    treasury: treasury.cosmos,
  })
}

/** Give a new testnet wallet its starter test QOR (and fUSD when the treasury has some). Once per address. */
export async function POST(request: Request): Promise<Response> {
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'bad-address' }, { status: 400 })
  const { address } = parsed.data
  const treasury = starterAccount()
  if (!treasury || !hasDatabase()) return Response.json({ error: 'starter-unavailable' }, { status: 503 })
  const ip = ipHash(request)
  // Eight a day per visitor: a room of judges can share one address, and each new wallet is 1 test QOR.
  const limit = rateLimit(`starter:${ip}`, 8, 24 * 60 * 60 * 1000)
  if (!limit.ok)
    return Response.json(
      { error: 'rate-limited', retryAfterSeconds: limit.retryAfterSeconds },
      { status: 429 },
    )

  const database = await db()
  const grantFor = async () =>
    (
      await database
        .select()
        .from(starterGrants)
        .where(and(eq(starterGrants.network, 'testnet'), eq(starterGrants.address, address)))
        .limit(1)
    )[0]
  const early = await grantFor()
  if (early?.status === 'sent') return Response.json({ status: 'already', hash: early.txHash })

  // One grant per address: the check and the claim happen inside the treasury's one-at-a-time queue, so two requests
  // for the same address can't both send (Codex S15 review). Only a failed grant is retried.
  return queued(async () => {
    const existing = await grantFor()
    if (existing && existing.status !== 'failed') {
      if (existing.status === 'pending' && existing.txHash) {
        const tx = await restGetOrNull<{ tx_response?: { code?: number } }>(
          NETWORKS.testnet,
          `/cosmos/tx/v1beta1/txs/${existing.txHash}`,
        )
        if (tx?.tx_response?.code === 0) {
          await database
            .update(starterGrants)
            .set({ status: 'sent' })
            .where(eq(starterGrants.id, existing.id))
          return Response.json({ status: 'already', hash: existing.txHash })
        }
      }
      return Response.json({
        status: existing.status === 'sent' ? 'already' : 'pending',
        hash: existing.txHash,
      })
    }
    const { STARTER_QOR_UQOR, STARTER_FUSD } = serverEnv()
    const bal = await treasuryBalances(treasury.cosmos)
    if ((bal.get('uqor') ?? 0n) < STARTER_QOR_UQOR + FEE_RESERVE) {
      return Response.json({ error: 'starter-unavailable' }, { status: 503 })
    }
    const coins = [{ denom: 'uqor', amount: STARTER_QOR_UQOR.toString() }]
    if ((bal.get(FUSD) ?? 0n) >= STARTER_FUSD) coins.push({ denom: FUSD, amount: STARTER_FUSD.toString() })
    if (existing)
      await database
        .update(starterGrants)
        .set({ status: 'sending', ipHash: ip, txHash: null })
        .where(eq(starterGrants.id, existing.id))
    else
      await database
        .insert(starterGrants)
        .values({ network: 'testnet', address, ipHash: ip, status: 'sending' })
    const outcome = await signAndSend(
      NETWORKS.testnet,
      treasury,
      [bankSend(treasury.cosmos, address, coins)],
      {
        gas: GAS.bankSend,
        waitMs: 30_000,
      },
    )
    const hash = outcome.status === 'refused' ? null : outcome.hash
    const status =
      outcome.status === 'included' ? 'sent' : outcome.status === 'unknown' ? 'pending' : 'failed'
    await database
      .update(starterGrants)
      .set({ txHash: hash, status })
      .where(and(eq(starterGrants.network, 'testnet'), eq(starterGrants.address, address)))
    if (status === 'failed') return Response.json({ error: 'starter-failed' }, { status: 502 })
    return Response.json({ status, hash, coins })
  })
}
