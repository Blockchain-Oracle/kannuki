/**
 * Plain sentences for a transaction body, decoded from its bytes (the phone shows these before it signs, so it never
 * takes the laptop's word for what a transaction does). Unknown messages show their type, never nothing.
 */
import { TxBody } from 'cosmjs-types/cosmos/tx/v1beta1/tx'
import { shortAddress } from './account'
import { FEST_TOKENS, QOR } from './network'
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
      case 'MsgSend':
        return `Send ${amount((v.amount as Coin[])?.[0])} to ${shortAddress(String(v.toAddress))}`
      case 'MsgTransfer':
        return `Send ${amount(v.token as Coin)} to ${shortAddress(String(v.receiver))} on another chain`
      case 'MsgSwapExactIn':
        return `Swap ${amount(v.tokenIn as Coin)} (at least ${v.minOut} of the other token)`
      case 'MsgSwapExactOut':
        return `Buy ${amount(v.tokenOut as Coin)}, paying at most ${v.maxIn}`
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
      case 'MsgOpenEVMWindow':
        return 'Open a one-time EVM window (savings vault)'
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
