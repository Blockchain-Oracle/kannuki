/**
 * Who a payment can go to, from whatever the person typed or scanned: a qor1 address, the same account's 0x form,
 * a QoreX @handle, or an address on another Cosmos chain (sent over IBC on the matching testnet channel).
 */
import { bech32 } from 'bech32'

export type Recipient =
  | { kind: 'qor'; qor1: string; label?: string }
  | { kind: 'handle'; handle: string; qor1: string }
  | { kind: 'ibc'; address: string; chain: string; channel: string; relayerIdle: boolean }

/** QoreChain testnet IBC channels (context: IBC probe, 1 Dec). Channel 8's client has expired. */
export const IBC_CHAINS: Record<string, { chain: string; channel: string; expired?: boolean }> = {
  cosmos: { chain: 'Cosmos Hub testnet', channel: 'channel-0' },
  osmo: { chain: 'Osmosis testnet', channel: 'channel-1' },
  inj: { chain: 'Injective testnet', channel: 'channel-2' },
  akash: { chain: 'Akash sandbox', channel: 'channel-3' },
  celestia: { chain: 'Celestia testnet', channel: 'channel-4' },
  testcore: { chain: 'Coreum testnet', channel: 'channel-5' },
  dydx: { chain: 'dYdX testnet', channel: 'channel-6' },
  fetch: { chain: 'Fetch.ai testnet', channel: 'channel-7' },
  allo: { chain: 'Allora testnet', channel: 'channel-8', expired: true },
  ixo: { chain: 'ixo testnet', channel: 'channel-9' },
}

function decodeBech32(s: string): { prefix: string; bytes: number[] } | null {
  try {
    const d = bech32.decode(s)
    return { prefix: d.prefix, bytes: bech32.fromWords(d.words) }
  } catch {
    return null
  }
}

export function evmToQor1(evm: string): string {
  const hex = evm.slice(2)
  const bytes = Array.from({ length: 20 }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16))
  return bech32.encode('qor', bech32.toWords(bytes))
}

export type ParseResult =
  | { ok: true; recipient: Recipient }
  | { ok: false; reason: string }
  | { ok: 'handle'; handle: string }

/** What the typed text is (a handle needs a lookup: the caller resolves it). */
export function parseRecipient(input: string): ParseResult {
  const s = input.trim()
  if (!s) return { ok: false, reason: '' }
  if (s.startsWith('@'))
    return /^@[a-z0-9_]{3,20}$/i.test(s)
      ? { ok: 'handle', handle: s.slice(1).toLowerCase() }
      : { ok: false, reason: 'That handle isn’t valid.' }
  if (/^0x[0-9a-fA-F]{40}$/.test(s))
    return {
      ok: true,
      recipient: { kind: 'qor', qor1: evmToQor1(s), label: 'Same account as this 0x address' },
    }
  const d = decodeBech32(s.toLowerCase())
  if (!d) return { ok: false, reason: 'Not an address we recognise.' }
  if (d.prefix === 'qor') {
    if (d.bytes.length !== 20)
      return { ok: false, reason: 'That qor1 address is a contract or module, not an account.' }
    return { ok: true, recipient: { kind: 'qor', qor1: s.toLowerCase() } }
  }
  const chain = IBC_CHAINS[d.prefix]
  if (!chain) return { ok: false, reason: `QoreChain has no IBC channel to “${d.prefix}” addresses.` }
  if (chain.expired) return { ok: false, reason: `The channel to ${chain.chain} has expired.` }
  return {
    ok: true,
    recipient: {
      kind: 'ibc',
      address: s.toLowerCase(),
      chain: chain.chain,
      channel: chain.channel,
      relayerIdle: true,
    },
  }
}
