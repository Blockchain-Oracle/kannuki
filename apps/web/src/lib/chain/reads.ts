/**
 * Chain reads the screens need. Balances merge the two sides of one account: the main (bank) side, and the EVM side
 * for the fest tokens, which keep a separate ERC-20 balance there. QOR is counted once (same balance on both sides).
 */
import { FEST_TOKENS, type Network, QOR } from './network'
import { evmRpc, restGet, restGetOrNull, restPost } from './rest'

export interface AssetBalance {
  /** Bank denom (uqor, erc20:0x…, ibc/…). */
  denom: string
  symbol: string
  decimals: number
  /** Main side, base units. */
  main: bigint
  /** EVM side (fest tokens only), base units. */
  evm: bigint
}

interface BankBalances {
  balances: { denom: string; amount: string }[]
}

interface DenomMetadata {
  metadatas: {
    base: string
    symbol: string
    display: string
    denom_units: { denom: string; exponent: number }[]
  }[]
}

function erc20BalanceCall(token: string, holder: string): { to: string; data: string } {
  return { to: token, data: `0x70a08231${holder.toLowerCase().replace(/^0x/, '').padStart(64, '0')}` }
}

let metadataCache: {
  net: string
  at: number
  byBase: Map<string, { symbol: string; decimals: number }>
} | null = null

async function denomMetadata(net: Network): Promise<Map<string, { symbol: string; decimals: number }>> {
  if (metadataCache && metadataCache.net === net.id && Date.now() - metadataCache.at < 10 * 60_000) {
    return metadataCache.byBase
  }
  const body = await restGet<DenomMetadata>(net, '/cosmos/bank/v1beta1/denoms_metadata?pagination.limit=200')
  const byBase = new Map<string, { symbol: string; decimals: number }>()
  for (const m of body.metadatas) {
    const display = m.denom_units.find((u) => u.denom === m.display)
    byBase.set(m.base, { symbol: m.symbol || m.display, decimals: display?.exponent ?? 0 })
  }
  metadataCache = { net: net.id, at: Date.now(), byBase }
  return byBase
}

/** Every asset the account holds, both sides merged, QOR first. */
export async function balances(net: Network, qor1: string, evmAddress: string): Promise<AssetBalance[]> {
  const [bank, meta] = await Promise.all([
    restGet<BankBalances>(net, `/cosmos/bank/v1beta1/balances/${qor1}?pagination.limit=200`),
    denomMetadata(net).catch(() => new Map<string, { symbol: string; decimals: number }>()),
  ])
  const out = new Map<string, AssetBalance>()
  out.set(QOR.denom, { denom: QOR.denom, symbol: QOR.symbol, decimals: QOR.decimals, main: 0n, evm: 0n })
  for (const b of bank.balances) {
    const m = meta.get(b.denom)
    const existing = out.get(b.denom)
    if (existing) existing.main = BigInt(b.amount)
    else
      out.set(b.denom, {
        denom: b.denom,
        symbol: m?.symbol ?? b.denom,
        decimals: m?.decimals ?? 0,
        main: BigInt(b.amount),
        evm: 0n,
      })
  }
  if (net.testnetOnlyFeatures) {
    const evmSides = await Promise.all(
      FEST_TOKENS.map((t) =>
        evmRpc<string>(net, 'eth_call', [erc20BalanceCall(t.address, evmAddress), 'latest'])
          .then((hex) => BigInt(hex && hex !== '0x' ? hex : '0x0'))
          .catch(() => 0n),
      ),
    )
    FEST_TOKENS.forEach((t, i) => {
      const denom = `erc20:${t.address}`
      const row = out.get(denom) ?? { denom, symbol: t.symbol, decimals: t.decimals, main: 0n, evm: 0n }
      row.symbol = t.symbol
      row.decimals = t.decimals
      row.evm = evmSides[i]
      out.set(denom, row)
    })
  }
  return [...out.values()]
}

export interface KeyTwoStatus {
  registered: boolean
  possessionProven: boolean
  /** Hex of the registered ML-DSA-87 public key. */
  publicKeyHex: string | null
}

interface PqcAccountBody {
  account?: { public_key?: string; possession_proven?: boolean; key_type?: string }
}

/** Is key two registered for this account (and with proof of possession)? */
export async function keyTwoStatus(net: Network, qor1: string): Promise<KeyTwoStatus> {
  const body = await restGetOrNull<PqcAccountBody>(net, `/qorechain/pqc/v1/account/${qor1}`)
  const a = body?.account
  if (!a?.public_key) return { registered: false, possessionProven: false, publicKeyHex: null }
  const bytes = Uint8Array.from(atob(a.public_key), (c) => c.charCodeAt(0))
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return { registered: true, possessionProven: Boolean(a.possession_proven), publicKeyHex: hex }
}

export interface SwapQuote {
  amountOut: bigint
  fee: bigint
  impactBps: number
}

/** The chain's own quote for a swap into pool `poolId`. Throws a ChainHttpError over the 5% impact cap. */
export async function quoteExactIn(
  net: Network,
  poolId: bigint,
  denomIn: string,
  amountIn: bigint,
): Promise<SwapQuote> {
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

export interface ReadbackScreen {
  title: string
  content: string
  indent: number
  expert: boolean
}

/** The chain's own plain-language rendering of an unsigned tx (2 s deadline on the node). */
export async function chainReadback(
  net: Network,
  body: { tx_json: string; public_key: unknown; account_number: string; sequence: string },
): Promise<ReadbackScreen[]> {
  const res = await restPost<{ screens?: ReadbackScreen[] }>(
    net,
    '/qorechain/pqc/v1/textual_sign_doc',
    body,
    2500,
  )
  return res.screens ?? []
}

export interface TxProof {
  code: number
  height: number
  hybridVerified: boolean
  keyRegistered: boolean
}

interface TxEventsBody {
  tx_response?: {
    code: number
    height: string
    events: { type: string; attributes: { key: string; value: string }[] }[]
  }
}

/** Read the chain's own record that both signatures were checked (`pqc_hybrid_verify: verified`). */
export async function txProof(net: Network, hash: string): Promise<TxProof | null> {
  const body = await restGetOrNull<TxEventsBody>(net, `/cosmos/tx/v1beta1/txs/${hash}`)
  const r = body?.tx_response
  if (!r) return null
  const attr = (type: string, key: string) =>
    r.events
      .filter((e) => e.type === type)
      .flatMap((e) => e.attributes.filter((a) => a.key === key).map((a) => a.value))
  return {
    code: r.code,
    height: Number(r.height),
    hybridVerified: attr('pqc_hybrid_verify', 'status').includes('verified'),
    keyRegistered: r.events.some((e) => e.type === 'pqc_key_registered'),
  }
}
