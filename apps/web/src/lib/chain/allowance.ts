/**
 * A daily allowance: small QOR payments without Face ID (testnet; the module is off on mainnet).
 *
 * - A fresh ed25519 key lives in this browser, encrypted with a non-extractable browser key (so it needs no prompt;
 *   that is the point). It is never the 12 words' key and never key two.
 * - Linking is one owner transaction under Face ID: [MsgUpdateSpendingRules, MsgRegisterAuthenticator] with the key's
 *   possession proof, permission `send` only, a rule bounding uqor per payment and per UTC day, expiring in 29 days
 *   (the chain refuses more than 30).
 * - A payment is a MsgExecuteCosmos signed by that key over the chain's digest (with its own per-key nonce) and
 *   broadcast by Kannuki's relayer, which pays the fee. The chain enforces the limits; Kannuki can't exceed them.
 * - Freeze is an owner transaction (MsgRevokeAuthenticator); the browser stops using the key at once.
 */
import { ed25519 } from '@noble/curves/ed25519'
import {
  buildPhantomExecuteCosmos,
  fetchAuthenticators,
  fetchAuthNonce,
  linkAuthenticatorMsgs,
  revokeAuthenticatorMsg,
  signAuthenticatorLinkEd25519,
  type UnifiedAccount,
} from '@qorechain/sdk'
import { createStore, del, get, set } from 'idb-keyval'
import { GAS, type Network } from './network'
import { restGet } from './rest'
import { signAndSend, type TxOutcome } from './tx'

/** Days a link lasts; the chain refuses expiries more than 30 days after the block time. */
export const ALLOWANCE_DAYS = 29
/** Renewal is offered from this many days before expiry. */
export const RENEW_WITHIN_DAYS = 5
const LABEL = 'Kannuki allowance'
const RULE_ID = 'kannuki-daily'

interface StoredKey {
  pubHex: string
  iv: string
  sealed: string
  aes: CryptoKey
  perTx: string
  daily: string
  expiryUnix: number
  /** Set the moment Freeze is pressed, before the revoke lands: the key is never used again. */
  frozen?: boolean
}

const store = () => createStore('kannuki-allowance', 'kv')
const keyId = (net: Network, qor1: string) => `${net.id}:${qor1}`

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function sealSeed(seed: Uint8Array): Promise<{ aes: CryptoKey; iv: string; sealed: string }> {
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const out = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new Uint8Array(seed))
  return { aes, iv: b64(iv), sealed: b64(new Uint8Array(out)) }
}

async function openSeed(k: StoredKey): Promise<Uint8Array> {
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(k.iv) }, k.aes, unb64(k.sealed)),
  )
}

const unhex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => Number.parseInt(x, 16))

/** Every allowance key this wallet linked that the chain still accepts (renewals and old browsers included). */
async function liveKeys(net: Network, qor1: string): Promise<string[]> {
  // An account that never linked a key has no record at all: QoreChain answers 404, which means "none", not a
  // failure. Any other error still stops the caller, so a renewal never goes ahead without revoking the old key.
  const linked = await fetchAuthenticators({ rest: net.rest[0], address: qor1 }).catch((e: unknown) => {
    if (e instanceof Error && /HTTP 404/.test(e.message)) return []
    throw e
  })
  const now = Date.now() / 1000
  return linked
    .filter((a) => a.label === LABEL && a.scheme === 'ed25519' && !a.revoked && Number(a.expiryUnix) > now)
    .map((a) => a.pubkeyHex.toLowerCase())
}

function revokeAll(owner: string, pubHexes: string[]) {
  return pubHexes.map((h) => revokeAuthenticatorMsg({ owner, scheme: 'ed25519', pubkey: unhex(h) }))
}

export interface AllowanceState {
  /** No key here, or the chain doesn't list it as active. */
  on: boolean
  frozen: boolean
  perTx: bigint
  daily: bigint
  expiryUnix: number
  daysLeft: number
  pubHex: string | null
  /** Freeze was pressed but the chain still lists the key: the browser won't use it, the chain would still accept it. */
  revokePending: boolean
}

/** What this browser holds, checked against the chain's list of linked keys (a revoked or expired key is off). */
export async function allowanceState(net: Network, qor1: string): Promise<AllowanceState> {
  const k = await get<StoredKey>(keyId(net, qor1), store())
  const off: AllowanceState = {
    on: false,
    frozen: false,
    perTx: 0n,
    daily: 0n,
    expiryUnix: 0,
    daysLeft: 0,
    pubHex: null,
    revokePending: false,
  }
  if (!k) return off
  const linked = await fetchAuthenticators({ rest: net.rest[0], address: qor1 }).catch(() => null)
  const mine = linked?.find((a) => a.pubkeyHex.toLowerCase() === k.pubHex)
  const now = Date.now() / 1000
  const live = Boolean(mine && !mine.revoked && Number(mine.expiryUnix) > now)
  const active = live && !k.frozen
  return {
    on: active,
    frozen: Boolean(k.frozen),
    perTx: BigInt(k.perTx),
    daily: BigInt(k.daily),
    expiryUnix: k.expiryUnix,
    daysLeft: Math.max(0, Math.floor((k.expiryUnix - now) / 86_400)),
    pubHex: k.pubHex,
    revokePending: Boolean(k.frozen) && live,
  }
}

/**
 * The link transaction on its own: a fresh allowance key with its spending rule, and the revocation of any older
 * key in the same transaction (so only one key is ever live). No storage is touched: the caller keeps or drops the key.
 */
export async function allowanceLink(
  net: Network,
  owner: UnifiedAccount,
  limits: { perTx: bigint; daily: bigint },
) {
  const seed = ed25519.utils.randomPrivateKey()
  const proof = signAuthenticatorLinkEd25519({
    chainId: net.chainId,
    account: owner.cosmos,
    privateKey: seed,
  })
  const expiryUnix = Math.floor(Date.now() / 1000) + ALLOWANCE_DAYS * 86_400
  const msgs = linkAuthenticatorMsgs({
    owner: owner.cosmos,
    chainId: net.chainId,
    scheme: 'ed25519',
    pubkey: proof.pubkey,
    possessionProof: proof.possessionProof,
    permissions: ['send'],
    expiryUnix,
    label: LABEL,
    spendingRule: {
      id: RULE_ID,
      enabled: true,
      perTxLimit: limits.perTx,
      dailyLimit: limits.daily,
      allowedDenoms: ['uqor'],
      denomLimits: [
        { denom: 'uqor', perTxLimit: limits.perTx.toString(), dailyLimit: limits.daily.toString() },
      ],
    },
  })
  const older = await liveKeys(net, owner.cosmos)
  return {
    seed,
    pubkey: proof.pubkey,
    expiryUnix,
    msgs: [...revokeAll(owner.cosmos, older), ...msgs],
    gas: GAS.linkAuthenticator + older.length * GAS.revokeAuthenticator,
  }
}

/** Link (or renew) the allowance: one owner transaction, under Face ID (the caller runs it inside withActive). */
export async function linkAllowance(
  net: Network,
  owner: UnifiedAccount,
  limits: { perTx: bigint; daily: bigint },
  onPhase?: Parameters<typeof signAndSend>[3]['onPhase'],
): Promise<TxOutcome> {
  const link = await allowanceLink(net, owner, limits)
  try {
    const outcome = await signAndSend(net, owner, link.msgs, { gas: link.gas, onPhase })
    if (outcome.status === 'included') {
      const sealed = await sealSeed(link.seed)
      await set(
        keyId(net, owner.cosmos),
        {
          pubHex: hex(link.pubkey),
          ...sealed,
          perTx: limits.perTx.toString(),
          daily: limits.daily.toString(),
          expiryUnix: link.expiryUnix,
        } satisfies StoredKey,
        store(),
      )
    }
    return outcome
  } finally {
    link.seed.fill(0)
  }
}

/**
 * Freeze: this browser stops using the key at once, then every live allowance key is revoked on chain (Face ID). Until
 * that lands the state says so (`revokePending`), with a retry: "off" is only shown once the chain agrees.
 */
export async function freezeAllowance(
  net: Network,
  owner: UnifiedAccount,
  onPhase?: Parameters<typeof signAndSend>[3]['onPhase'],
): Promise<TxOutcome | null> {
  const id = keyId(net, owner.cosmos)
  const k = await get<StoredKey>(id, store())
  if (k) await set(id, { ...k, frozen: true }, store())
  const live = await liveKeys(net, owner.cosmos)
  if (live.length === 0) {
    await del(id, store())
    return null
  }
  const outcome = await signAndSend(net, owner, revokeAll(owner.cosmos, live), {
    gas: GAS.revokeAuthenticator * live.length,
    onPhase,
  })
  if (outcome.status === 'included') await del(id, store())
  return outcome
}

export type AllowancePayResult =
  | { status: 'included'; hash: string }
  | { status: 'refused'; condition: string; hash?: string }
  | { status: 'unknown'; hash: string }

/** Pay from the allowance: sign with the browser key, hand the message to Kannuki's relayer. No Face ID. */
export async function payFromAllowance(
  net: Network,
  qor1: string,
  to: string,
  amountUqor: bigint,
): Promise<AllowancePayResult> {
  const k = await get<StoredKey>(keyId(net, qor1), store())
  if (!k || k.frozen) return { status: 'refused', condition: 'allowance-off' }
  const relay = (await fetch('/api/relay').then((r) => r.json())) as { relayer?: string; available?: boolean }
  if (!relay.relayer || !relay.available) return { status: 'refused', condition: 'relayer-unavailable' }
  const seed = await openSeed(k)
  try {
    const { nonce } = await fetchAuthNonce({ rest: net.rest[0], address: qor1, pubkey: k.pubHex })
    const msg = await buildPhantomExecuteCosmos({
      wallet: {
        publicKey: ed25519.getPublicKey(seed),
        signMessage: async (m: Uint8Array) => ed25519.sign(m, seed),
      },
      relayer: relay.relayer,
      chainId: net.chainId,
      account: qor1,
      to,
      amount: `${amountUqor}uqor`,
      nonce,
    })
    const res = await fetch('/api/relay', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ network: net.id, msg: toWire(msg) }),
    })
    return (await res.json()) as AllowancePayResult
  } finally {
    seed.fill(0)
  }
}

/** JSON-safe form of an EncodeObject (bytes as base64, bigints as strings), rebuilt by the relay route. */
export function toWire(value: unknown): unknown {
  if (value instanceof Uint8Array) return { $b: b64(value) }
  if (typeof value === 'bigint') return { $n: value.toString() }
  if (Array.isArray(value)) return value.map(toWire)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, toWire(v)]),
    )
  return value
}

interface TxSearch {
  tx_responses?: {
    timestamp: string
    code: number
    tx: {
      body: {
        messages: {
          '@type': string
          account?: string
          amount?: string | { amount: string; denom: string }[]
        }[]
      }
    }
    events?: { type: string }[]
  }[]
}

/** QOR this account's allowance paid since UTC midnight, from the chain's own records (the day the chain uses). */
export async function allowanceSpentToday(net: Network, qor1: string): Promise<bigint> {
  const midnight = new Date()
  midnight.setUTCHours(0, 0, 0, 0)
  const q = encodeURIComponent(`message.action='/qorechain.abstractaccount.v1.MsgExecuteCosmos'`)
  const body = await restGet<TxSearch>(
    net,
    `/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_DESC&pagination.limit=50`,
  ).catch(() => ({ tx_responses: [] }) as TxSearch)
  let spent = 0n
  for (const r of body.tx_responses ?? []) {
    if (new Date(r.timestamp) < midnight || r.code !== 0) continue
    if (r.events?.some((e) => e.type === 'abstractaccount_execution_failed')) continue
    for (const m of r.tx.body.messages) {
      if (!m['@type'].endsWith('MsgExecuteCosmos') || m.account !== qor1) continue
      const amt =
        typeof m.amount === 'string'
          ? m.amount
          : m.amount?.[0]
            ? `${m.amount[0].amount}${m.amount[0].denom}`
            : ''
      const match = /^(\d+)uqor$/.exec(amt)
      if (match) spent += BigInt(match[1])
    }
  }
  return spent
}
