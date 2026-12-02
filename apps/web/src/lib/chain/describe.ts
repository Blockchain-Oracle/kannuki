/**
 * Plain sentences for a transaction body, decoded from its bytes (the phone shows these before it signs, so it never
 * takes the laptop's word for what a transaction does). Unknown messages show their type, never nothing.
 */
import { AuthInfo, TxBody } from 'cosmjs-types/cosmos/tx/v1beta1/tx'
import { decodeAbiParameters, hexToString } from 'viem'
import { evmToQor1 } from '../recipients'
import { shortAddress } from './account'
import { FEST_TOKENS, QOR, VAULT_FACTORY } from './network'
import { registry } from './registry'

type Coin = { denom: string; amount: string }

function amount(c: Coin | undefined): string {
  if (!c) return '?'
  if (c.denom === QOR.denom)
    return `${(Number(c.amount) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 6 })} QOR`
  const fest = FEST_TOKENS.find((t) => `erc20:${t.address}`.toLowerCase() === c.denom.toLowerCase())
  if (fest)
    return `${(Number(c.amount) / 10 ** fest.decimals).toLocaleString('en-US', { maximumFractionDigits: 8 })} ${fest.symbol}`
  return `${c.amount} ${c.denom.length > 16 ? `${c.denom.slice(0, 14)}…` : c.denom}`
}

/**
 * The fee a transaction pays, read from its own bytes (the phone signs these too, so it shows them). A fee paid by
 * someone else's account, or by a grant, is said so: the phone never signs a fee it didn't show.
 */
export function describeFee(authInfo: Uint8Array): string {
  const fee = AuthInfo.decode(authInfo).fee
  if (!fee) return 'No fee set'
  const coins = fee.amount.length ? fee.amount.map((c) => amount(c)).join(' + ') : 'nothing'
  const other = fee.granter
    ? `, paid from ${shortAddress(fee.granter)}`
    : fee.payer
      ? `, paid by ${shortAddress(fee.payer)}`
      : ''
  return `Network fee ${coins}${other}`
}

/** The same sentences for messages not yet signed (the review's details), from their encoded bytes. */
export function describeMsgs(msgs: { typeUrl: string; value: unknown }[]): string[] {
  const reg = registry()
  const body = TxBody.fromPartial({ messages: msgs.map((m) => reg.encodeAsAny(m)) })
  return describeBody(TxBody.encode(body).finish())
}

export function describeBody(b0: Uint8Array): string[] {
  const body = TxBody.decode(b0)
  const reg = registry()
  return body.messages.map((any) => {
    let v: Record<string, unknown> = {}
    try {
      v = reg.decode(any) as Record<string, unknown>
    } catch {
      return `A ${any.typeUrl.split('.').pop()} message`
    }
    const t = any.typeUrl.split('.').pop() ?? any.typeUrl
    switch (t) {
      case 'MsgSend': {
        const coins = (v.amount as Coin[] | undefined) ?? []
        return `Send ${coins.length ? coins.map(amount).join(' + ') : '?'} to ${shortAddress(String(v.toAddress))}`
      }
      case 'MsgTransfer':
        return `Send ${amount(v.token as Coin)} to ${shortAddress(String(v.receiver))} on another chain`
      case 'MsgSwapExactIn':
        return `Swap ${amount(v.tokenIn as Coin)} for at least ${amount({ denom: String(v.denomOut), amount: String(v.minOut) })}`
      case 'MsgSwapExactOut':
        return `Buy ${amount(v.tokenOut as Coin)}, paying at most ${amount({ denom: String(v.denomIn), amount: String(v.maxIn) })}`
      case 'MsgDelegate':
        return `Stake ${amount(v.amount as Coin)}`
      case 'MsgUndelegate':
        return `Unstake ${amount(v.amount as Coin)} (free in 21 days)`
      case 'MsgBeginRedelegate':
        return `Move ${amount(v.amount as Coin)} to another validator`
      case 'MsgWithdrawDelegatorReward':
        return 'Claim staking rewards'
      case 'MsgLockDelegation':
        return `Lock ${amount({ denom: QOR.denom, amount: String(v.amount) })} for ${v.months} months`
      case 'MsgClaimBonus':
        return 'Claim the staking-tier bonus'
      case 'MsgConvertERC20':
        return 'Move a token from the EVM side to the main side'
      case 'MsgEthereumTx':
      case 'MsgCrossVMCall':
        return 'Call a contract'
      case 'MsgOpenEVMWindow': {
        // Say exactly what the window allows: which contracts, how many transactions, how much, how long.
        const targets = ((v.allowedTargets as string[] | undefined) ?? []).map((t) => t.toLowerCase())
        const scope =
          targets.length === 0
            ? 'any contract'
            : targets.length === 1 && targets[0] === VAULT_FACTORY.toLowerCase()
              ? 'the savings-vault factory only'
              : targets.map((t) => shortAddress(t)).join(', ')
        return `Open an EVM window: ${scope}, ${String(v.maxTxs ?? '?')} transaction(s), up to ${amount({ denom: QOR.denom, amount: String(v.maxValue ?? '0') })}, ${String(v.blocks ?? '?')} blocks`
      }
      case 'MsgRegisterAuthenticator':
        return 'Link a daily-allowance key'
      case 'MsgUpdateSpendingRules':
        return 'Set the daily-allowance limits'
      case 'MsgRevokeAuthenticator':
        return 'Freeze the daily allowance'
      case 'MsgRotatePQCKey':
        return 'Change the second key'
      default:
        return `A ${t} message`
    }
  })
}

/**
 * Every address a transaction sends money or authority to, WHOLE, read from its own bytes. The phone shows these
 * under the sentences: it is the screen the person trusts when the laptop might not be theirs, and a shortened
 * address can be imitated (same first and last characters, different middle).
 */
export function describeTargets(b0: Uint8Array): { what: string; address: string }[] {
  const reg = registry()
  const out: { what: string; address: string }[] = []
  for (const any of TxBody.decode(b0).messages) {
    let v: Record<string, unknown> = {}
    try {
      v = reg.decode(any) as Record<string, unknown>
    } catch {
      continue
    }
    const add = (what: string, a: unknown) => {
      if (typeof a === 'string' && a) out.push({ what, address: a })
    }
    switch (any.typeUrl.split('.').pop()) {
      case 'MsgSend':
        add('To', v.toAddress)
        break
      case 'MsgTransfer':
        add('To', v.receiver)
        break
      case 'MsgDelegate':
      case 'MsgUndelegate':
        add('Validator', v.validatorAddress)
        break
      case 'MsgBeginRedelegate':
        add('To validator', v.validatorDstAddress)
        break
      case 'MsgCrossVMCall':
        add('Contract', v.targetContract)
        break
      case 'MsgOpenEVMWindow':
        for (const t of (v.allowedTargets as string[] | undefined) ?? []) add('Window for', t)
        break
    }
  }
  return out
}

/**
 * The savings vault's signed request (SavingsVault.message: abi.encode(DOMAIN, chainid, vault, action, a, b, nonce,
 * deadline)), decoded on the phone so it never signs on the laptop's word. Anything else is refused.
 */
export function describeVaultMessage(bytes: Uint8Array, ownQor1: string[]): string[] | null {
  try {
    const [domain, chainId, vault, action, a, b, , deadline] = decodeAbiParameters(
      [
        { type: 'bytes32' },
        { type: 'uint256' },
        { type: 'address' },
        { type: 'uint8' },
        { type: 'uint256' },
        { type: 'uint256' },
        { type: 'uint256' },
        { type: 'uint256' },
      ],
      `0x${[...bytes].map((x) => x.toString(16).padStart(2, '0')).join('')}`,
    )
    if (hexToString(domain, { size: 32 }) !== 'Kannuki:vault:v1') return null
    const until = new Date(Number(deadline) * 1000).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })
    const where = `vault ${shortAddress(vault)} · chain ${chainId}`
    if (action === 0) {
      const to = `0x${a.toString(16).padStart(40, '0')}`
      const own = ownQor1.includes(evmToQor1(to))
      const qor = Number(b / 1_000_000_000_000n) / 1e6
      return [
        `Withdraw ${qor.toLocaleString('en-US', { maximumFractionDigits: 6 })} QOR from your savings vault`,
        // Someone else's address is shown whole: this line is where a theft would show.
        own ? `To your own account: ${shortAddress(to)}` : `To someone else: ${to}`,
        `${where} · valid until ${until}`,
      ]
    }
    if (action === 1) return [`Cancel queued vault withdrawal #${a}`, `${where} · valid until ${until}`]
    if (action === 2) {
      const qor = Number(a / 1_000_000_000_000n) / 1e6
      return [
        `Set the vault’s instant daily limit to ${qor.toLocaleString('en-US', { maximumFractionDigits: 6 })} QOR`,
        `${where} · valid until ${until}`,
      ]
    }
    return null
  } catch {
    return null
  }
}
