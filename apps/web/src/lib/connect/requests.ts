/**
 * Reading what a site asked for, before the person sees it: a transaction's messages decoded from their bytes, the
 * ones no site may ask for, the fee, and an EVM transaction turned into what Kannuki will really send. Used by the
 * extension's approval window (never by its service worker, which only routes).
 */
import type { EncodeObject } from '@qorechain/sdk'
import { decodeFunctionData, erc20Abi, formatUnits, type Hex, hexToBytes, isAddress, isHex } from 'viem'
import { shortAddress } from '@/lib/chain/account'
import { describeMsgs } from '@/lib/chain/describe'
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
 * What a site may ask Kannuki to sign: only the messages whose whole effect the approval window can say in plain
 * words, by their exact type. Everything else is refused before the person is asked, which covers anything that
 * changes who controls the account (its keys, its EVM delegation or window, its allowance keys, permission for someone
 * else to act, where its rewards go) and anything that wraps other messages (authz, proposals).
 */
const ALLOWED: Record<string, { gas: number; signer?: string }> = {
  '/cosmos.bank.v1beta1.MsgSend': { gas: GAS.bankSend, signer: 'fromAddress' },
  '/ibc.applications.transfer.v1.MsgTransfer': { gas: GAS.ibcTransfer, signer: 'sender' },
  '/qorechain.amm.v1.MsgSwapExactIn': { gas: GAS.ammSwap, signer: 'sender' },
  '/qorechain.amm.v1.MsgSwapExactOut': { gas: GAS.ammSwap, signer: 'sender' },
  '/cosmos.staking.v1beta1.MsgDelegate': { gas: GAS.delegate, signer: 'delegatorAddress' },
  '/cosmos.staking.v1beta1.MsgUndelegate': { gas: GAS.undelegate, signer: 'delegatorAddress' },
  '/cosmos.staking.v1beta1.MsgBeginRedelegate': { gas: GAS.redelegate, signer: 'delegatorAddress' },
  '/cosmos.distribution.v1beta1.MsgWithdrawDelegatorReward': {
    gas: GAS.claimRewards,
    signer: 'delegatorAddress',
  },
  '/qorechain.stakingtier.v1.MsgLockDelegation': { gas: GAS.lockDelegation, signer: 'delegator' },
  '/qorechain.stakingtier.v1.MsgClaimBonus': { gas: GAS.claimBonus, signer: 'holder' },
  '/cosmos.evm.erc20.v1.MsgConvertERC20': { gas: GAS.convertErc20, signer: 'sender' },
  '/qorechain.crossvm.v1.MsgCrossVMCall': { gas: GAS.crossVmCall, signer: 'sender' },
}
const GAS_CEILING = 3_000_000

/** One step of a requested transaction, as the approval window shows it. */
export interface Step {
  /** One plain sentence. */
  line: string
  /** The addresses and limits behind the sentence, in full. */
  detail?: string
  warning?: string
  type: string
}

export type ReadTransaction =
  | { ok: true; msgs: EncodeObject[]; gas: number; steps: Step[]; calls: { to: Hex; data: Hex }[] }
  /** `reason` goes to the app (with the message type, for its developer); `title` and `say` are the window's words. */
  | { ok: false; reason: string; title?: string; say?: string }

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const hexOf = (bytes: Uint8Array) =>
  `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}` as Hex

/**
 * Decode a site's messages with QoreChain's own registry, refuse everything outside the allowed list or written
 * for another account, and say what each step does. `me` is the account that will sign.
 */
export function readTransaction(
  messages: unknown,
  gasLimit: number | string | undefined,
  me: { qor1: string },
): ReadTransaction {
  if (!Array.isArray(messages) || messages.length === 0)
    return { ok: false, reason: 'The site sent no messages to sign.' }
  if (messages.length > 8)
    return { ok: false, reason: 'The site sent more steps than Kannuki signs at once.' }
  const reg = registry()
  const msgs: EncodeObject[] = []
  const steps: Step[] = []
  const calls: { to: Hex; data: Hex }[] = []
  let gas = 0
  for (const m of messages as EncodedMessage[]) {
    const typeUrl = str(m?.typeUrl)
    const type = typeUrl.split('.').pop() || 'message'
    const rule = ALLOWED[typeUrl]
    if (!rule)
      return {
        ok: false,
        reason: `A site can’t ask for this (${type}). For sites, Kannuki signs payments, swaps, staking and contract calls: nothing about your keys.`,
        title: /^\/(qorechain\.(pqc|abstractaccount)|cosmos\.(authz|feegrant))\./.test(typeUrl)
          ? 'A site can’t touch your keys'
          : 'A site can’t ask for this',
        say: 'For a site, Kannuki signs payments, swaps, staking and contract calls. Nothing else.',
      }
    let value: Record<string, unknown>
    try {
      value = reg.decode({ typeUrl, value: messageBytes(m.value) }) as Record<string, unknown>
    } catch {
      return { ok: false, reason: `Kannuki couldn’t read a ${type} message, so it won’t sign it.` }
    }
    if (rule.signer && str(value[rule.signer]) !== me.qor1)
      return { ok: false, reason: 'This transaction is written for a different account.' }
    const msg: EncodeObject = { typeUrl, value }
    let line: string
    try {
      line = describeMsgs([msg])[0] ?? `A ${type} message`
    } catch {
      line = `A ${type} message`
    }
    const step: Step = { line, type }

    // The recipient is shown once, whole, on the line under the sentence.
    if (type === 'MsgSend') {
      step.line = line.replace(/ to \S+$/, '')
      step.detail = `To ${str(value.toAddress)}`
    }
    if (type === 'MsgTransfer') {
      // An IBC memo can carry forwarding instructions that move the money on from where it lands.
      if (str(value.memo))
        return {
          ok: false,
          reason:
            'This transfer to another chain carries forwarding instructions. Kannuki doesn’t sign those for a site.',
          title: 'This transfer forwards the money on',
          say: 'Kannuki doesn’t sign forwarding instructions for a site.',
        }
      step.line = line.replace(/ to \S+ on another chain$/, ' to another chain')
      step.detail = `To ${str(value.receiver)} through ${str(value.sourceChannel)}`
    }
    if (type === 'MsgDelegate' || type === 'MsgUndelegate')
      step.detail = `Validator ${str(value.validatorAddress)}`
    if (type === 'MsgBeginRedelegate')
      step.detail = `From ${str(value.validatorSrcAddress)} to ${str(value.validatorDstAddress)}`
    if (type === 'MsgLockDelegation') step.detail = `Validator ${str(value.validator)}`
    if (type === 'MsgSwapExactIn' || type === 'MsgSwapExactOut') step.detail = `Pool ${String(value.poolId)}`
    if (type === 'MsgConvertERC20') {
      if (str(value.receiver) !== me.qor1)
        return {
          ok: false,
          reason: 'This moves a token to someone else’s account. Kannuki won’t sign that for a site.',
        }
      step.detail = `Token ${str(value.contractAddress)} · amount ${str(value.amount)} (in the token’s smallest unit)`
    }
    if (type === 'MsgCrossVMCall') {
      // Only a plain call into an EVM contract: nothing attached, nothing queued for later.
      const to = str(value.targetContract)
      const payload = value.payload instanceof Uint8Array ? value.payload : new Uint8Array()
      const funds = Array.isArray(value.funds) ? value.funds : []
      if (str(value.targetVm).toLowerCase() !== 'evm' || !isAddress(to))
        return { ok: false, reason: 'Kannuki only sends calls to EVM contracts for a site.' }
      if (funds.length > 0)
        return {
          ok: false,
          reason: 'This contract call has money attached. Kannuki won’t sign that for a site.',
          title: 'A site’s call can’t carry money',
          say: 'Kannuki won’t sign that for a site.',
        }
      if (value.async)
        return {
          ok: false,
          reason: 'This contract call is set to run later. Kannuki won’t sign that for a site.',
        }
      if (payload.length === 0) return { ok: false, reason: 'This contract call is empty.' }
      const call = describeCall(to as Hex, hexOf(payload))
      step.line = call.line
      step.warning = call.warning
      step.detail = `Contract ${to} · ${call.fn}`
      calls.push({ to: to as Hex, data: hexOf(payload) })
    }
    msgs.push(msg)
    steps.push(step)
    gas += rule.gas
  }
  const asked = Number(gasLimit)
  if (Number.isFinite(asked) && asked > gas) gas = Math.min(Math.ceil(asked), GAS_CEILING)
  return { ok: true, msgs, gas, steps, calls }
}

/** A site's note, safe to show: one line, no invisible direction or control characters, 120 characters at most. */
export function cleanMemo(memo: unknown): string | undefined {
  if (typeof memo !== 'string' || !memo) return undefined
  // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping exactly these
  const plain = memo.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
  return plain.replace(/\s+/g, ' ').trim().slice(0, 120) || undefined
}

/** An EVM app's eth_sendTransaction, as Kannuki will carry it out. */
export type EvmIntent =
  | { kind: 'call'; to: Hex; data: Hex; from?: string }
  | { kind: 'transfer'; to: Hex; uqor: bigint }
  | { kind: 'no'; reason: string; title?: string; say?: string }

export function readEvmTransaction(
  params: unknown,
  /** The account and network that would sign. A request that names others is refused, never quietly retargeted. */
  mine?: { evm: string; chainHex: string },
): EvmIntent {
  const tx = (Array.isArray(params) ? params[0] : params) as
    | { to?: string; data?: string; input?: string; value?: string; from?: string; chainId?: string | number }
    | undefined
  if (!tx || typeof tx !== 'object') return { kind: 'no', reason: 'The site sent no transaction.' }
  if (mine && tx.chainId !== undefined) {
    let asked: bigint | null = null
    try {
      asked = BigInt(tx.chainId)
    } catch {
      asked = null
    }
    if (asked === null || asked !== BigInt(mine.chainHex))
      return {
        kind: 'no',
        reason: 'This transaction names another network than the one Kannuki is on.',
        title: 'This request is for another network',
        say: 'The site wrote it for a different network than the one Kannuki is on. Switch network, then ask again.',
      }
  }
  if (mine && tx.from && tx.from.toLowerCase() !== mine.evm.toLowerCase())
    return {
      kind: 'no',
      reason: 'This transaction is written for a different account.',
      title: 'Written for another account',
      say: 'The site named an account other than the one it is connected to.',
    }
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
      title: 'A site can’t publish a contract',
      say: 'That needs an open EVM window, and Kannuki never opens one for a site.',
    }
  if (!isHex(data)) return { kind: 'no', reason: 'The call data isn’t readable.' }
  const hasData = data.length > 2
  if (value > 0n && hasData)
    return {
      kind: 'no',
      reason:
        'This call sends QOR along with it. That needs an open EVM window, which anyone holding your 12 words could use, so Kannuki won’t do it for a site.',
      title: 'A site’s call can’t carry QOR',
      say: 'That needs an open EVM window, which anyone holding your 12 words could use.',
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
  /** The addresses the sentence shortens, in full. */
  detail?: string
  /** Shown as a caution under the sentence. */
  warning?: string
  fn: string
}

const UNLIMITED = 2n ** 255n

/**
 * Say what a contract call does, only when the contract is a token Kannuki knows (the test tokens) and the call is a
 * transfer or an approval. Any other contract could give those names to anything, so it gets the plain warning.
 */
export function describeCall(to: Hex, data: Hex): CallSummary {
  const token = FEST_TOKENS.find((t) => t.address.toLowerCase() === to.toLowerCase())
  const selector = data.slice(0, 10)
  if (token) {
    try {
      const { functionName, args } = decodeFunctionData({ abi: erc20Abi, data })
      const units = (v: bigint) => formatUnits(v, token.decimals)
      if (functionName === 'transfer') {
        const [dest, amount] = args as [Hex, bigint]
        return {
          fn: 'transfer',
          line: `Send ${units(amount)} ${token.symbol} to ${shortAddress(dest)}`,
          detail: `To ${dest}`,
        }
      }
      if (functionName === 'approve') {
        const [spender, amount] = args as [Hex, bigint]
        return amount >= UNLIMITED
          ? {
              fn: 'approve',
              line: `Let ${shortAddress(spender)} spend your ${token.symbol}`,
              detail: `Spender ${spender}`,
              warning: 'No limit: it could take all of this token, now or later.',
            }
          : amount === 0n
            ? {
                fn: 'approve',
                line: `Stop ${shortAddress(spender)} spending your ${token.symbol}`,
                detail: `Spender ${spender}`,
              }
            : {
                fn: 'approve',
                line: `Let ${shortAddress(spender)} spend up to ${units(amount)} ${token.symbol}`,
                detail: `Spender ${spender}`,
              }
      }
      if (functionName === 'transferFrom') {
        const [from, dest, amount] = args as [Hex, Hex, bigint]
        return {
          fn: 'transferFrom',
          line: `Move ${units(amount)} ${token.symbol} from ${shortAddress(from)} to ${shortAddress(dest)}`,
          detail: `From ${from} to ${dest}`,
        }
      }
    } catch {
      // a call on the token that isn't a transfer or an approval
    }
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
/**
 * A "Sign-In with Ethereum" message opens with the site it signs you in to. One site asking for a sign-in to
 * another is how a login gets stolen, so the name is read out for the window to compare with who is asking.
 */
export function signInDomain(text: string | null): string | null {
  const m = text ? /^([^\s/]+) wants you to sign in with your Ethereum account:/.exec(text) : null
  return m ? (m[1] ?? '').toLowerCase() : null
}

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
