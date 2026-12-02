/**
 * Reading what a site asked for, before the person sees it: a transaction's messages decoded from their bytes, the
 * ones no site may ask for, the fee, and an EVM transaction turned into what Kannuki will really send. Used by the
 * extension's approval window (never by its service worker, which only routes).
 */
import type { EncodeObject } from '@qorechain/sdk'
import { decodeFunctionData, erc20Abi, formatUnits, type Hex, hexToBytes, isAddress, isHex } from 'viem'
import { shortAddress } from '@/lib/chain/account'
import { FEST_TOKENS, GAS, type Network } from '@/lib/chain/network'
import { registry } from '@/lib/chain/registry'
import { evmRpc } from '@/lib/chain/rest'
import type { EncodedMessage } from './protocol'

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))

/** A message's bytes, whichever way the site wrote them. */
export function messageBytes(value: EncodedMessage['value']): Uint8Array {
  if (value instanceof Uint8Array) return value
  if (Array.isArray(value)) return Uint8Array.from(value)
  if (typeof value === 'string') return isHex(value) ? hexToBytes(value) : fromBase64(value)
  throw new Error('unreadable message value')
}

/**
 * What a site may never ask Kannuki to sign: anything that changes who holds the account (its keys, its allowance
 * keys, permission for someone else to act) or opens its EVM side. Those happen only inside the wallet.
 */
const NEVER = [
  'MsgRegisterPQCKey',
  'MsgRegisterPQCKeyV2',
  'MsgRotatePQCKey',
  'MsgOpenEVMWindow',
  'MsgCloseEVMWindow',
  'MsgRegisterAuthenticator',
  'MsgUpdateSpendingRules',
  'MsgRevokeAuthenticator',
  'MsgExecuteCosmos',
  'MsgGrant',
  'MsgRevoke',
  'MsgExec',
  'MsgGrantAllowance',
  'MsgEthereumTx',
]

const GAS_BY_TYPE: Record<string, number> = {
  MsgSend: GAS.bankSend,
  MsgTransfer: GAS.ibcTransfer,
  MsgSwapExactIn: GAS.ammSwap,
  MsgSwapExactOut: GAS.ammSwap,
  MsgDelegate: GAS.delegate,
  MsgUndelegate: GAS.undelegate,
  MsgBeginRedelegate: GAS.redelegate,
  MsgWithdrawDelegatorReward: GAS.claimRewards,
  MsgLockDelegation: GAS.lockDelegation,
  MsgClaimBonus: GAS.claimBonus,
  MsgConvertERC20: GAS.convertErc20,
  MsgCrossVMCall: GAS.crossVmCall,
}
const GAS_UNKNOWN = 400_000
const GAS_CEILING = 3_000_000

export type ReadTransaction = { ok: true; msgs: EncodeObject[]; gas: number } | { ok: false; reason: string }

/** Decode a site's messages with QoreChain's own registry, refuse the ones no site may ask for, and size the fee. */
export function readTransaction(messages: unknown, gasLimit?: number | string): ReadTransaction {
  if (!Array.isArray(messages) || messages.length === 0)
    return { ok: false, reason: 'The site sent no messages to sign.' }
  if (messages.length > 8)
    return { ok: false, reason: 'The site sent more messages than Kannuki signs at once.' }
  const reg = registry()
  const msgs: EncodeObject[] = []
  let gas = 0
  for (const m of messages as EncodedMessage[]) {
    const type = String(m?.typeUrl ?? '')
      .split('.')
      .pop() as string
    if (!type) return { ok: false, reason: 'A message has no type.' }
    if (NEVER.includes(type))
      return { ok: false, reason: `A site can’t ask for this (${type}). Do it inside Kannuki.` }
    try {
      const value = reg.decode({ typeUrl: m.typeUrl, value: messageBytes(m.value) })
      msgs.push({ typeUrl: m.typeUrl, value })
    } catch {
      return {
        ok: false,
        reason: `Kannuki doesn’t know this kind of message (${type}), so it won’t sign it.`,
      }
    }
    gas += GAS_BY_TYPE[type] ?? GAS_UNKNOWN
  }
  const asked = Number(gasLimit)
  if (Number.isFinite(asked) && asked > gas) gas = Math.min(Math.ceil(asked), GAS_CEILING)
  return { ok: true, msgs, gas }
}

/** An EVM app's eth_sendTransaction, as Kannuki will carry it out. */
export type EvmIntent =
  | { kind: 'call'; to: Hex; data: Hex; from?: string }
  | { kind: 'transfer'; to: Hex; uqor: bigint }
  | { kind: 'no'; reason: string }

export function readEvmTransaction(params: unknown): EvmIntent {
  const tx = (Array.isArray(params) ? params[0] : params) as
    | { to?: string; data?: string; input?: string; value?: string; from?: string }
    | undefined
  if (!tx || typeof tx !== 'object') return { kind: 'no', reason: 'The site sent no transaction.' }
  const data = (tx.data ?? tx.input ?? '0x') as Hex
  let value = 0n
  try {
    value = tx.value ? BigInt(tx.value) : 0n
  } catch {
    return { kind: 'no', reason: 'The amount isn’t a number.' }
  }
  if (!tx.to || !isAddress(tx.to))
    return {
      kind: 'no',
      reason: 'Publishing a contract needs an open EVM window, and Kannuki never opens one for a site.',
    }
  if (!isHex(data)) return { kind: 'no', reason: 'The call data isn’t readable.' }
  const hasData = data.length > 2
  if (value > 0n && hasData)
    return {
      kind: 'no',
      reason:
        'This call sends QOR along with it. That needs an open EVM window, which anyone holding your 12 words could use, so Kannuki won’t do it for a site.',
    }
  if (value > 0n) {
    // 18 decimals on the EVM side, 6 on the main side: only whole micro-QOR can move.
    if (value % 10n ** 12n !== 0n)
      return { kind: 'no', reason: 'The amount is finer than QoreChain can send.' }
    return { kind: 'transfer', to: tx.to as Hex, uqor: value / 10n ** 12n }
  }
  if (!hasData) return { kind: 'no', reason: 'The transaction does nothing: no call and no amount.' }
  return { kind: 'call', to: tx.to as Hex, data, from: tx.from }
}

export interface CallSummary {
  /** One plain sentence. */
  line: string
  /** Shown as a caution under the sentence. */
  warning?: string
  fn: string
}

const UNLIMITED = 2n ** 255n

/** Say what a contract call does when it's one Kannuki can read (the test tokens' transfer and approve). */
export function describeCall(to: Hex, data: Hex): CallSummary {
  const token = FEST_TOKENS.find((t) => t.address.toLowerCase() === to.toLowerCase())
  const selector = data.slice(0, 10)
  try {
    const { functionName, args } = decodeFunctionData({ abi: erc20Abi, data })
    const symbol = token?.symbol ?? 'tokens'
    const units = (v: bigint) => (token ? formatUnits(v, token.decimals) : v.toString())
    if (functionName === 'transfer') {
      const [dest, amount] = args as [Hex, bigint]
      return { fn: 'transfer', line: `Send ${units(amount)} ${symbol} to ${shortAddress(dest)}` }
    }
    if (functionName === 'approve') {
      const [spender, amount] = args as [Hex, bigint]
      return amount >= UNLIMITED
        ? {
            fn: 'approve',
            line: `Let ${shortAddress(spender)} spend your ${symbol}`,
            warning: 'No limit: it could take all of this token, now or later.',
          }
        : amount === 0n
          ? { fn: 'approve', line: `Stop ${shortAddress(spender)} spending your ${symbol}` }
          : { fn: 'approve', line: `Let ${shortAddress(spender)} spend up to ${units(amount)} ${symbol}` }
    }
    if (functionName === 'transferFrom') {
      const [from, dest, amount] = args as [Hex, Hex, bigint]
      return {
        fn: 'transferFrom',
        line: `Move ${units(amount)} ${symbol} from ${shortAddress(from)} to ${shortAddress(dest)}`,
      }
    }
  } catch {
    // not an ERC-20 call Kannuki can read
  }
  return {
    fn: selector,
    line: `Call ${shortAddress(to)}`,
    warning: 'Kannuki can’t read what this call does. Approve it only if you trust this site.',
  }
}

/**
 * Gas for a contract call sent on the native lane: the EVM's own estimate (it needs no signature) plus the native
 * transaction's overhead. `null` means the call would fail right now, so approving it would only burn the fee.
 */
export async function crossVmGas(net: Network, from: string, to: Hex, data: Hex): Promise<number | null> {
  try {
    const est = Number.parseInt(await evmRpc<string>(net, 'eth_estimateGas', [{ from, to, data }]), 16)
    if (!Number.isFinite(est)) return null
    return Math.min(Math.max(GAS.crossVmCall, Math.ceil(est * 1.6) + 280_000), GAS_CEILING)
  } catch {
    return null
  }
}

/** A personal_sign payload as text when it is text, else as hex. */
export function readPersonalMessage(params: unknown): { hex: Hex; text: string | null } | null {
  if (!Array.isArray(params)) return null
  // Apps pass (message, address); a few pass them the other way round.
  const raw = [params[0], params[1]].find((p) => typeof p === 'string' && !isAddress(p)) as string | undefined
  if (raw === undefined) return null
  if (!isHex(raw)) {
    const hex =
      `0x${Array.from(new TextEncoder().encode(raw), (b) => b.toString(16).padStart(2, '0')).join('')}` as Hex
    return { hex, text: raw }
  }
  let text: string | null = null
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(hexToBytes(raw))
    // biome-ignore lint/suspicious/noControlCharactersInRegex: printable text only
    if (!/[\u0000-\u0008\u000e-\u001f]/.test(decoded)) text = decoded
  } catch {
    text = null
  }
  return { hex: raw, text }
}
