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

export async function denomMetadata(
  net: Network,
): Promise<Map<string, { symbol: string; decimals: number }>> {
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
export async function balances(
  net: Network,
  qor1: string,
  evmAddress: string,
  /** ERC-20 contracts the person added by address (read on the EVM side). */
  extra: { address: string; symbol: string; decimals: number }[] = [],
): Promise<AssetBalance[]> {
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
    const known = new Set(FEST_TOKENS.map((t) => t.address.toLowerCase()))
    const added = extra.filter((t) => !known.has(t.address.toLowerCase()))
    const addedSides = await Promise.all(
      added.map((t) =>
        evmRpc<string>(net, 'eth_call', [erc20BalanceCall(t.address, evmAddress), 'latest'])
          .then((hex) => BigInt(hex && hex !== '0x' ? hex : '0x0'))
          .catch(() => 0n),
      ),
    )
    added.forEach((t, i) => {
      const denom = `erc20:${t.address}`
      const row = out.get(denom) ?? { denom, symbol: t.symbol, decimals: t.decimals, main: 0n, evm: 0n }
      row.symbol = t.symbol
      row.decimals = t.decimals
      row.evm = addedSides[i]
      out.set(denom, row)
    })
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
  body: {
    tx_json?: string
    tx_bytes?: string
    public_key: unknown
    account_number: string
    sequence: string
  },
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

export interface HistoryItem {
  hash: string
  height: number
  time: string
  code: number
  kind: 'sent' | 'received' | 'protected' | 'contract' | 'swap' | 'stake' | 'other'
  /** Coins moved, base units, signed from the account's point of view. */
  coins: { denom: string; amount: bigint }[]
  counterparty: string | null
  hybridVerified: boolean
}

interface TxSearchBody {
  tx_responses?: {
    txhash: string
    height: string
    timestamp: string
    code: number
    tx: { body: { messages: Record<string, unknown>[] } }
    events: { type: string; attributes: { key: string; value: string }[] }[]
  }[]
}

function parseItem(address: string, r: NonNullable<TxSearchBody['tx_responses']>[number]): HistoryItem {
  const msg = r.tx.body.messages[0] ?? {}
  const type = String(msg['@type'] ?? '')
  const verified = r.events.some(
    (e) =>
      e.type === 'pqc_hybrid_verify' &&
      e.attributes.some((a) => a.key === 'status' && a.value === 'verified'),
  )
  const base = {
    hash: r.txhash,
    height: Number(r.height),
    time: r.timestamp,
    code: r.code,
    hybridVerified: verified,
  }
  if (type.endsWith('MsgSend')) {
    const from = String(msg.from_address)
    const out = from === address
    const coins = ((msg.amount as { denom: string; amount: string }[]) ?? []).map((c) => ({
      denom: c.denom,
      amount: (out ? -1n : 1n) * BigInt(c.amount),
    }))
    return {
      ...base,
      kind: out ? 'sent' : 'received',
      coins,
      counterparty: out ? String(msg.to_address) : from,
    }
  }
  if (type.includes('MsgRegisterPQCKey')) return { ...base, kind: 'protected', coins: [], counterparty: null }
  if (type.includes('MsgCrossVMCall') || type.includes('MsgOpenEVMWindow'))
    return { ...base, kind: 'contract', coins: [], counterparty: String(msg.target_contract ?? '') || null }
  if (type.includes('amm')) return { ...base, kind: 'swap', coins: [], counterparty: null }
  if (type.includes('staking') || type.includes('distribution'))
    return { ...base, kind: 'stake', coins: [], counterparty: String(msg.validator_address ?? '') || null }
  return { ...base, kind: 'other', coins: [], counterparty: null }
}

/** The account's transactions, newest first: what it signed and what it received. */
export async function history(net: Network, address: string, limit = 25): Promise<HistoryItem[]> {
  const q = (query: string) =>
    restGet<TxSearchBody>(
      net,
      `/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(query)}&order_by=ORDER_BY_DESC&pagination.limit=${limit}`,
    ).catch(() => ({ tx_responses: [] }) as TxSearchBody)
  const [signed, received] = await Promise.all([
    q(`message.sender='${address}'`),
    q(`transfer.recipient='${address}'`),
  ])
  const seen = new Map<string, HistoryItem>()
  for (const r of [...(signed.tx_responses ?? []), ...(received.tx_responses ?? [])]) {
    if (!seen.has(r.txhash)) seen.set(r.txhash, parseItem(address, r))
  }
  return [...seen.values()].sort((a, b) => b.height - a.height).slice(0, limit)
}

/** QOR delegated to validators (base units) and unclaimed rewards. */
export async function stakingSummary(
  net: Network,
  address: string,
): Promise<{ staked: bigint; rewards: bigint }> {
  const [del, rew] = await Promise.all([
    restGet<{ delegation_responses: { balance: { amount: string } }[] }>(
      net,
      `/cosmos/staking/v1beta1/delegations/${address}`,
    ).catch(() => ({ delegation_responses: [] })),
    restGet<{ total: { denom: string; amount: string }[] }>(
      net,
      `/cosmos/distribution/v1beta1/delegators/${address}/rewards`,
    ).catch(() => ({ total: [] })),
  ])
  const staked = del.delegation_responses.reduce((s, d) => s + BigInt(d.balance.amount), 0n)
  const r = rew.total.find((t) => t.denom === 'uqor')
  return { staked, rewards: r ? BigInt(r.amount.split('.')[0]) : 0n }
}

/** The account's savings vault (0x) and its balance in wei, or null when it has none. */
export async function vaultOf(
  net: Network,
  ownerEvm: string,
): Promise<{ address: string; balanceWei: bigint } | null> {
  if (!net.testnetOnlyFeatures) return null
  const { VAULT_FACTORY } = await import('./network')
  const data = `0x0709df45${ownerEvm.toLowerCase().replace(/^0x/, '').padStart(64, '0')}`
  const res = await evmRpc<string>(net, 'eth_call', [{ to: VAULT_FACTORY, data }, 'latest'])
  const addr = `0x${res.slice(-40)}`
  if (/^0x0{40}$/.test(addr)) return null
  const bal = await evmRpc<string>(net, 'eth_getBalance', [addr, 'latest'])
  return { address: addr, balanceWei: BigInt(bal) }
}

/** Read an ERC-20's symbol, decimals and the holder's balance (Add token by contract). Null when it isn't one. */
export async function erc20Info(
  net: Network,
  address: string,
  holder: string,
): Promise<{ symbol: string; decimals: number; balance: bigint } | null> {
  const call = (data: string) =>
    evmRpc<string>(net, 'eth_call', [{ to: address, data }, 'latest']).catch(() => '0x')
  const [sym, dec, bal] = await Promise.all([
    call('0x95d89b41'),
    call('0x313ce567'),
    evmRpc<string>(net, 'eth_call', [erc20BalanceCall(address, holder), 'latest']).catch(() => '0x'),
  ])
  if (!dec || dec === '0x' || !sym || sym === '0x') return null
  let symbol = ''
  try {
    const hex = sym.slice(2)
    // Dynamic string: offset (32) + length (32) + bytes; some tokens return bytes32 instead.
    const len = hex.length >= 128 ? Number.parseInt(hex.slice(64, 128), 16) : 0
    const raw = len > 0 && len <= 64 ? hex.slice(128, 128 + len * 2) : hex.slice(0, 64)
    symbol = (raw.match(/../g) ?? [])
      .map((b) => Number.parseInt(b, 16))
      .filter((c) => c > 31 && c < 127)
      .map((c) => String.fromCharCode(c))
      .join('')
  } catch {
    symbol = ''
  }
  const decimals = Number(BigInt(dec))
  if (!symbol || !Number.isFinite(decimals) || decimals > 36) return null
  return { symbol: symbol.slice(0, 12), decimals, balance: BigInt(bal && bal !== '0x' ? bal : '0x0') }
}
