import 'server-only'
import { TxBody, TxRaw } from 'cosmjs-types/cosmos/tx/v1beta1/tx'
import { count, desc, gte } from 'drizzle-orm'
import { NETWORKS } from '@/lib/chain/network'
import { registry } from '@/lib/chain/registry'
import { restGet } from '@/lib/chain/rest'
import { db, hasDatabase } from './db/client'
import { robAttempts, robComments } from './db/schema'

/** The public account (its 12 words are published on purpose; its backup code is not). */
export function robmeConfig(): { words: string; qor1: string; evm: string } | null {
  const words = process.env.ROBME_MNEMONIC
  const qor1 = process.env.ROBME_QOR1
  const evm = process.env.ROBME_EVM
  return words && qor1 && evm ? { words, qor1, evm } : null
}

type Snapshot = { at: number; balanceUqor: string; lastOutgoing: string | null }
const g = globalThis as unknown as { __kannukiRobSnap?: Snapshot }

/** Balance and the last time the account itself sent anything, cached 5 s (public fair-use limits). */
export async function robmeSnapshot(qor1: string): Promise<Snapshot> {
  if (g.__kannukiRobSnap && Date.now() - g.__kannukiRobSnap.at < 5000) return g.__kannukiRobSnap
  const net = NETWORKS.testnet
  const [bal, sent] = await Promise.all([
    restGet<{ balances: { denom: string; amount: string }[] }>(net, `/cosmos/bank/v1beta1/balances/${qor1}`),
    restGet<{ tx_responses?: { timestamp: string; tx: { body: { messages: { '@type': string }[] } } }[] }>(
      net,
      `/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(`message.sender='${qor1}'`)}&order_by=ORDER_BY_DESC&pagination.limit=5`,
    ).catch(() => ({ tx_responses: [] })),
  ])
  const outgoing = (sent.tx_responses ?? []).find((t) =>
    t.tx.body.messages.some((m) => m['@type'].endsWith('MsgSend')),
  )
  g.__kannukiRobSnap = {
    at: Date.now(),
    balanceUqor: bal.balances.find((b) => b.denom === 'uqor')?.amount ?? '0',
    lastOutgoing: outgoing?.timestamp ?? null,
  }
  return g.__kannukiRobSnap
}

export async function robStats(): Promise<{ total: number; today: number }> {
  if (!hasDatabase()) return { total: 0, today: 0 }
  const database = await db()
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const [all, day] = await Promise.all([
    database.select({ n: count() }).from(robAttempts),
    database.select({ n: count() }).from(robAttempts).where(gte(robAttempts.createdAt, since)),
  ])
  return { total: all[0]?.n ?? 0, today: day[0]?.n ?? 0 }
}

export async function robFeed(limit = 30) {
  if (!hasDatabase()) return { attempts: [], comments: [] }
  const database = await db()
  const attempts = await database
    .select({
      id: robAttempts.id,
      action: robAttempts.action,
      codespace: robAttempts.codespace,
      code: robAttempts.code,
      txHash: robAttempts.txHash,
      createdAt: robAttempts.createdAt,
    })
    .from(robAttempts)
    .orderBy(desc(robAttempts.id))
    .limit(limit)
  const comments = await database
    .select({
      id: robComments.id,
      attemptId: robComments.attemptId,
      body: robComments.body,
      createdAt: robComments.createdAt,
    })
    .from(robComments)
    .orderBy(desc(robComments.id))
    .limit(limit)
  return { attempts, comments }
}

/** Does every message in these signed bytes act as the public account? (The relay forwards nothing else.) */
export function isFromAccount(txBase64: string, qor1: string): boolean {
  try {
    const raw = TxRaw.decode(Uint8Array.from(Buffer.from(txBase64, 'base64')))
    const body = TxBody.decode(raw.bodyBytes)
    if (body.messages.length === 0 || body.messages.length > 4) return false
    return body.messages.every((m) => {
      const v = registry().decode({ typeUrl: m.typeUrl, value: m.value }) as Record<string, unknown>
      return [v.fromAddress, v.sender, v.delegatorAddress].includes(qor1)
    })
  } catch {
    return false
  }
}
