/**
 * The allowance relayer. It takes a MsgExecuteCosmos the person's allowance key already signed, checks it is a plain
 * QOR transfer that names this relayer, and broadcasts it in a transaction the relayer signs (both keys) and pays for.
 * It can't change the payment: the chain checks the key's signature over every field, its nonce, and the spending
 * rule. The relayer checks that signature itself first (the chain only does so after the fee is charged), so a
 * payload nobody's allowance key signed costs it nothing. A transfer the chain refuses after acceptance comes back
 * as success=false with an
 * abstractaccount_execution_failed event: that is reported as refused, never as paid.
 */
import { createHash } from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519'
import { cosmosAuthSignBytes, fetchAuthNonce } from '@qorechain/sdk'
import { GAS, NETWORKS } from '@/lib/chain/network'
import { restGetOrNull } from '@/lib/chain/rest'
import { signAndSend } from '@/lib/chain/tx'
import { ipHash, rateLimit } from '@/server/rate-limit'
import { relayerAccount, relayerReady, relayQueued } from '@/server/treasury'

const TYPE_URL = '/qorechain.abstractaccount.v1.MsgExecuteCosmos'

/** The fields of MsgExecuteCosmos the relayer checks (proto qorechain/abstractaccount/v1/tx.proto). */
interface ExecuteCosmos {
  relayer: string
  account: string
  scheme: string
  pubkey: Uint8Array
  signature: Uint8Array
  to: string
  amount: { denom: string; amount: string }[]
  nonce: string
}
/** Keep the relayer able to pay fees: below this it stops relaying and the app asks for Face ID instead. */
const MIN_RELAYER_UQOR = 100_000n
/** No allowance payment through Kannuki above this, whatever the rule says. */
const MAX_UQOR = 100_000_000n

/** Payloads already relayed (by signature), so a replay can't spend the relayer's fees: kept for a day. */
const seen = new Map<string, number>()
function firstTime(signature: Uint8Array): boolean {
  const now = Date.now()
  for (const [k, at] of seen) if (now - at > 86_400_000) seen.delete(k)
  const id = createHash('sha256').update(signature).digest('hex')
  if (seen.has(id)) return false
  seen.set(id, now)
  return true
}

/** Did this allowance key really sign this exact payment? The same 32 bytes the chain rebuilds, checked here. */
function signedByKey(chainId: string, v: ExecuteCosmos, coin: { denom: string; amount: string }): boolean {
  try {
    if (!(v.pubkey instanceof Uint8Array) || v.pubkey.length !== 32) return false
    if (!(v.signature instanceof Uint8Array) || v.signature.length !== 64) return false
    const digest = cosmosAuthSignBytes({
      chainId,
      account: v.account,
      pubkey: v.pubkey,
      to: v.to,
      amount: `${coin.amount}${coin.denom}`,
      nonce: BigInt(v.nonce),
    })
    return ed25519.verify(v.signature, digest, v.pubkey)
  } catch {
    return false
  }
}

function fromWire(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(fromWire)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    if (typeof o.$b === 'string') return Uint8Array.from(Buffer.from(o.$b, 'base64'))
    if (typeof o.$n === 'string') return BigInt(o.$n)
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, fromWire(x)]))
  }
  return v
}

async function relayerBalance(): Promise<bigint> {
  const r = relayerAccount()
  if (!r) return 0n
  const b = await restGetOrNull<{ balance?: { amount: string } }>(
    NETWORKS.testnet,
    `/cosmos/bank/v1beta1/balances/${r.cosmos}/by_denom?denom=uqor`,
  )
  return BigInt(b?.balance?.amount ?? '0')
}

export async function GET(): Promise<Response> {
  const r = relayerAccount()
  if (!r) return Response.json({ available: false })
  return Response.json({ relayer: r.cosmos, available: (await relayerBalance()) >= MIN_RELAYER_UQOR })
}

export async function POST(request: Request): Promise<Response> {
  const relayer = relayerAccount()
  if (!relayer) return Response.json({ status: 'refused', condition: 'relayer-unavailable' }, { status: 503 })
  if (!rateLimit(`relay:${ipHash(request)}`, 30, 60 * 60 * 1000).ok)
    return Response.json({ status: 'refused', condition: 'relayer-unavailable' }, { status: 429 })
  const body = (await request.json().catch(() => null)) as { network?: string; msg?: unknown } | null
  if (body?.network !== 'testnet')
    return Response.json({ status: 'refused', condition: 'mainnet-testnet-only' })
  const msg = fromWire(body.msg) as { typeUrl?: string; value?: ExecuteCosmos }
  const v = msg?.value
  const coin = v?.amount?.length === 1 ? v.amount[0] : null
  if (
    msg?.typeUrl !== TYPE_URL ||
    !v ||
    v.relayer !== relayer.cosmos ||
    v.scheme !== 'ed25519' ||
    !coin ||
    coin.denom !== 'uqor' ||
    // Canonical digits only: the signature is over this exact text.
    !/^[1-9]\d*$/.test(coin.amount) ||
    typeof v.account !== 'string' ||
    typeof v.to !== 'string' ||
    BigInt(coin.amount) <= 0n ||
    BigInt(coin.amount) > MAX_UQOR
  )
    return Response.json({ status: 'refused', condition: 'allowance-not-permitted' }, { status: 400 })
  if ((await relayerBalance()) < MIN_RELAYER_UQOR)
    return Response.json({ status: 'refused', condition: 'relayer-unavailable' })

  const net = NETWORKS.testnet
  // Before paying a fee: the key must be linked and the message must carry the nonce the chain expects next, and this
  // exact signed payload must not have been relayed before. (The chain checks all of it too; this saves the fee.)
  const auth = await fetchAuthNonce({ rest: net.rest[0], address: v.account, pubkey: v.pubkey }).catch(
    () => null,
  )
  if (!auth?.linked)
    return Response.json({ status: 'refused', condition: 'allowance-expired' }, { status: 409 })
  if (String(auth.nonce) !== String(v.nonce))
    return Response.json({ status: 'refused', condition: 'allowance-replay' }, { status: 409 })
  // Nobody's key signed it: refuse before a fee is spent (and before it can take a replay slot).
  if (!signedByKey(net.chainId, v, coin))
    return Response.json({ status: 'refused', condition: 'allowance-not-permitted' }, { status: 400 })
  if (!firstTime(v.signature))
    return Response.json({ status: 'refused', condition: 'allowance-replay' }, { status: 409 })

  // The relayer's own second key goes on chain first (once): without it QoreChain refuses everything it carries.
  if (!(await relayerReady()))
    return Response.json({ status: 'refused', condition: 'relayer-unavailable' }, { status: 503 })
  const outcome = await relayQueued(() =>
    signAndSend(net, relayer, [{ typeUrl: TYPE_URL, value: v }], {
      gas: GAS.executeCosmos,
      memo: 'Kannuki allowance',
    }),
  )
  if (outcome.status === 'refused' || outcome.status === 'failed')
    return Response.json({
      status: 'refused',
      condition: outcome.refusal.condition,
      hash: outcome.hash ?? undefined,
    })
  if (outcome.status === 'unknown') return Response.json({ status: 'unknown', hash: outcome.hash })
  // Included with code 0 can still mean "nothing moved": the chain reports that in an event.
  const tx = await restGetOrNull<{ tx_response?: { events?: { type: string }[] } }>(
    net,
    `/cosmos/tx/v1beta1/txs/${outcome.hash}`,
  )
  if (tx?.tx_response?.events?.some((e) => e.type === 'abstractaccount_execution_failed'))
    return Response.json({ status: 'refused', condition: 'allowance-failed', hash: outcome.hash })
  return Response.json({ status: 'included', hash: outcome.hash })
}
