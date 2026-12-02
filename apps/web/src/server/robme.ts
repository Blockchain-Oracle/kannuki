import 'server-only'
import { TxBody, TxRaw } from 'cosmjs-types/cosmos/tx/v1beta1/tx'
import { and, count, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import { seedOnlyAccount } from '@/lib/chain/account'
import { NETWORKS, type NetworkId } from '@/lib/chain/network'
import { registry } from '@/lib/chain/registry'
import { restGet } from '@/lib/chain/rest'
import type { DareView, Feed, RobState, Stats, WalletView } from '@/lib/robme/types'
import { db, hasDatabase } from './db/client'
import { robAttempts, robComments, robDare } from './db/schema'

export type { DareView, Feed, RobState, Stats, WalletView }

/**
 * Two wallets on one page (/rob-me):
 *   - the testnet public wallet: its words come from the env (ROBME_*), open for good;
 *   - the mainnet dare: its words come from the `rob_dare` row (written from the owner's machine), and leave this
 *     server only while QoreChain mainnet says the account's second key is registered and isn't the words' own key.
 * Every chain read is cached a few seconds so a crowd from X costs the public nodes the same as one visitor.
 */

/** Where the dare runs. Mainnet in production; a local run may point it at testnet to walk every state for free. */
export function dareNetwork(): NetworkId {
  return process.env.NODE_ENV !== 'production' && process.env.ROBME_DARE_NET === 'testnet'
    ? 'testnet'
    : 'mainnet'
}

/** The testnet public account (its 12 words are published on purpose; its backup code is not). */
export function robmeConfig(): { words: string; qor1: string; evm: string } | null {
  const words = process.env.ROBME_MNEMONIC
  const qor1 = process.env.ROBME_QOR1
  const evm = process.env.ROBME_EVM
  return words && qor1 && evm ? { words, qor1, evm } : null
}

type Sent = { hash: string; at: string; send: boolean }
type Snapshot = { at: number; balanceUqor: string; sent: Sent[] | null }
type Cached<T> = { at: number; value: T }
const g = globalThis as unknown as {
  __kannukiRobSnaps?: Map<string, Snapshot>
  __kannukiRobGuard?: Map<string, Cached<boolean>>
  __kannukiRobDerived?: Map<string, Promise<{ qor1: string; evm: string; pqcHex: string }>>
}
if (!g.__kannukiRobSnaps) g.__kannukiRobSnaps = new Map()
if (!g.__kannukiRobGuard) g.__kannukiRobGuard = new Map()
if (!g.__kannukiRobDerived) g.__kannukiRobDerived = new Map()
const snaps = g.__kannukiRobSnaps
const guards = g.__kannukiRobGuard
const derived = g.__kannukiRobDerived

/** Balance and the account's own successful transactions (newest first), cached 5 s. `sent` is null if unknown. */
export async function robmeSnapshot(network: NetworkId, qor1: string): Promise<Snapshot> {
  const key = `${network}:${qor1}`
  const hit = snaps.get(key)
  if (hit && Date.now() - hit.at < 5000) return hit
  const net = NETWORKS[network]
  const [bal, txs] = await Promise.all([
    restGet<{ balances: { denom: string; amount: string }[] }>(net, `/cosmos/bank/v1beta1/balances/${qor1}`),
    restGet<{
      tx_responses?: {
        txhash: string
        code: number
        timestamp: string
        tx: { body: { messages: { '@type': string }[] } }
      }[]
    }>(
      net,
      `/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(`message.sender='${qor1}'`)}&order_by=ORDER_BY_DESC&pagination.limit=20`,
    ).catch(() => null),
  ])
  const snap: Snapshot = {
    at: Date.now(),
    balanceUqor: bal.balances.find((b) => b.denom === 'uqor')?.amount ?? '0',
    sent: txs
      ? (txs.tx_responses ?? [])
          .filter((t) => t.code === 0)
          .map((t) => ({
            hash: t.txhash,
            at: t.timestamp,
            send: t.tx.body.messages.some((m) => m['@type'].endsWith('MsgSend')),
          }))
      : null,
  }
  snaps.set(key, snap)
  return snap
}

/** What the words alone lead to: the address and the ML-DSA key a seed-phrase wallet would register. */
function fromWords(words: string): Promise<{ qor1: string; evm: string; pqcHex: string }> {
  let p = derived.get(words)
  if (!p) {
    p = seedOnlyAccount(words).then((a) => ({
      qor1: a.cosmos,
      evm: a.evm,
      pqcHex: Buffer.from(a.pqc.publicKey).toString('hex'),
    }))
    p.catch(() => derived.delete(words))
    derived.set(words, p)
  }
  return p
}

/**
 * Is it safe to show these words? Only when, on the dare's network, the account has a second key registered AND that
 * key isn't the one the words derive (if it were, the words alone could sign). Asked of the chain on every request,
 * the answer kept 10 s at most; any error, timeout or odd answer means no.
 */
async function guardedByKeyTwo(network: NetworkId, words: string, qor1: string): Promise<boolean> {
  const key = `${network}:${qor1}`
  const hit = guards.get(key)
  if (hit && Date.now() - hit.at < 10_000) return hit.value
  let ok = false
  try {
    const mine = await fromWords(words)
    if (mine.qor1 === qor1) {
      const body = await restGet<{
        found?: boolean
        account?: { public_key?: string; address?: string } | null
      }>(NETWORKS[network], `/qorechain/pqc/v1/account/${qor1}`)
      const a = body.account
      const registered =
        body.found === true && a?.public_key && (!a.address || a.address === qor1) ? a.public_key : null
      ok = registered !== null && Buffer.from(registered, 'base64').toString('hex') !== mine.pqcHex
    }
  } catch {
    ok = false
  }
  guards.set(key, { at: Date.now(), value: ok })
  return ok
}

/** Attempts made through this page on one network (since `since`), and how many the chain accepted. */
export async function robStats(network: NetworkId, since?: Date): Promise<Stats> {
  if (!hasDatabase()) return { total: 0, today: 0, through: 0 }
  const database = await db()
  const where = and(eq(robAttempts.network, network), since ? gte(robAttempts.createdAt, since) : undefined)
  const day = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const [row] = await database
    .select({
      total: count(),
      today: sql<number>`count(*) filter (where ${robAttempts.createdAt} >= ${day})`.mapWith(Number),
      through: sql<number>`count(*) filter (where ${robAttempts.code} = 0)`.mapWith(Number),
    })
    .from(robAttempts)
    .where(where)
  return { total: row?.total ?? 0, today: row?.today ?? 0, through: row?.through ?? 0 }
}

export async function robFeed(network: NetworkId, since?: Date, limit = 30): Promise<Feed> {
  if (!hasDatabase()) return { attempts: [], comments: [] }
  const database = await db()
  const attempts = await database
    .select({
      id: robAttempts.id,
      action: robAttempts.action,
      codespace: robAttempts.codespace,
      code: robAttempts.code,
      createdAt: robAttempts.createdAt,
    })
    .from(robAttempts)
    .where(and(eq(robAttempts.network, network), since ? gte(robAttempts.createdAt, since) : undefined))
    .orderBy(desc(robAttempts.id))
    .limit(limit)
  const ids = attempts.map((a) => a.id)
  const comments = ids.length
    ? await database
        .select({
          id: robComments.id,
          attemptId: robComments.attemptId,
          body: robComments.body,
          createdAt: robComments.createdAt,
        })
        .from(robComments)
        .where(inArray(robComments.attemptId, ids))
        .orderBy(desc(robComments.id))
    : []
  return {
    attempts: attempts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    comments: comments.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
  }
}

async function testnetView(withFeed: boolean): Promise<WalletView> {
  const cfg = robmeConfig()
  if (!cfg) return { ready: false }
  const [snap, stats, feed] = await Promise.all([
    robmeSnapshot('testnet', cfg.qor1).catch(() => null),
    robStats('testnet'),
    withFeed ? robFeed('testnet') : undefined,
  ])
  return {
    ready: true,
    network: 'testnet',
    ...cfg,
    balanceUqor: snap?.balanceUqor ?? null,
    lastOutgoing: snap?.sent?.find((s) => s.send)?.at ?? null,
    stats,
    feed,
  }
}

type DareRow = typeof robDare.$inferSelect

/** The dare's row, as the owner last wrote it (read on every request: starting or ending it needs no deploy). */
export async function dareRow(): Promise<DareRow | null> {
  if (!hasDatabase()) return null
  const database = await db()
  const rows = await database.select().from(robDare).where(eq(robDare.network, dareNetwork())).limit(1)
  return rows[0] ?? null
}

/** The dare as visitors may see it. Nothing derived from the words leaves here unless the chain guard passes. */
export async function dareView(withFeed: boolean, row?: DareRow | null): Promise<DareView> {
  const network = dareNetwork()
  const r = row === undefined ? await dareRow().catch(() => null) : row
  if (!r) return { phase: 'soon', network, startsAt: null }
  if (!(await guardedByKeyTwo(network, r.words, r.qor1))) return { phase: 'soon', network, startsAt: null }
  const now = Date.now()
  if (now < r.startsAt.getTime()) return { phase: 'soon', network, startsAt: r.startsAt.toISOString() }
  const mine = await fromWords(r.words)
  const [snap, stats, feed] = await Promise.all([
    robmeSnapshot(network, r.qor1).catch(() => null),
    robStats(network, r.startsAt),
    withFeed ? robFeed(network, r.startsAt) : undefined,
  ])
  const start = r.startsAt.getTime()
  const end = r.endsAt.getTime()
  const during = (snap?.sent ?? [])
    .filter((s) => {
      const t = Date.parse(s.at)
      return t >= start && t < end && s.hash !== r.takeoutTx
    })
    .at(-1)
  return {
    phase: during ? 'taken' : now >= end ? 'over' : 'live',
    network,
    words: r.words,
    qor1: r.qor1,
    evm: mine.evm,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    balanceUqor: snap?.balanceUqor ?? null,
    takenTx: during?.hash ?? null,
    takeoutTx: r.takeoutTx,
    historyKnown: Boolean(snap?.sent),
    stats,
    feed,
  }
}

/** Both wallets for the page, the API and the share card. */
export async function robState(withFeed = true): Promise<RobState> {
  const [testnet, mainnet] = await Promise.all([
    testnetView(withFeed),
    dareView(withFeed).catch((): DareView => ({ phase: 'soon', network: dareNetwork(), startsAt: null })),
  ])
  return { ...testnet, now: Date.now(), mainnet }
}

/** The one message each attack signs; the relay forwards nothing else. */
export const ATTACK_TYPE = {
  send: '/cosmos.bank.v1beta1.MsgSend',
  rotate: '/qorechain.pqc.v1.MsgRotatePQCKey',
  window: '/qorechain.pqc.v1.MsgOpenEVMWindow',
} as const

/** Is this exactly one message of the attack's own type, acting as this account? */
export function isAttackOn(txBase64: string, action: keyof typeof ATTACK_TYPE, qor1: string): boolean {
  try {
    const raw = TxRaw.decode(Uint8Array.from(Buffer.from(txBase64, 'base64')))
    const body = TxBody.decode(raw.bodyBytes)
    if (body.messages.length !== 1) return false
    const m = body.messages[0]
    if (m.typeUrl !== ATTACK_TYPE[action]) return false
    const v = registry().decode({ typeUrl: m.typeUrl, value: m.value }) as Record<string, unknown>
    return (action === 'send' ? v.fromAddress : v.sender) === qor1
  } catch {
    return false
  }
}
