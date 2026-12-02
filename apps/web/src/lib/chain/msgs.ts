/**
 * Message builders for every money action. Each returns cosmjs EncodeObjects for `signAndSend`, and the matching
 * gas comes from network.ts GAS.
 */
import {
  buildRegisterPqcKeyMsg,
  closeEvmWindowMsg,
  type EncodeObject,
  ibcTimeoutTimestamp,
  msg,
  openEvmWindowMsg,
  signProofOfPossession,
  type UnifiedAccount,
} from '@qorechain/sdk'
import type { Network } from './network'
import { MSG_CONVERT_ERC20, type MsgConvertERC20 } from './registry'

export interface Coin {
  denom: string
  amount: string
}

/** Register key two with proof of possession: the account's first transaction (classical signature only). */
export function registerKeyTwo(net: Network, account: UnifiedAccount): EncodeObject {
  const proofOfPossession = signProofOfPossession({
    chainId: net.chainId,
    account: account.cosmos,
    keypair: account.pqc,
  })
  return buildRegisterPqcKeyMsg(account.cosmos, { pqcKeypair: account.pqc, proofOfPossession })
}

export function bankSend(from: string, to: string, amount: Coin[]): EncodeObject {
  // The chain refuses a send whose coins aren't in denom order ("invalid coins"): `erc20:…` sorts before `uqor`.
  // Sorted here, once, so no caller can get it wrong (the starter grant did, the day its treasury first held fUSD).
  const sorted = [...amount].sort((a, b) => (a.denom < b.denom ? -1 : a.denom > b.denom ? 1 : 0))
  return msg.bank.send({ fromAddress: from, toAddress: to, amount: sorted })
}

/** Send to another Cosmos chain over IBC (timeout 10 minutes, in nanoseconds as the module wants). */
export function ibcTransfer(from: string, channel: string, receiver: string, token: Coin): EncodeObject {
  return msg.ibc.transfer({
    sourcePort: 'transfer',
    sourceChannel: channel,
    token,
    sender: from,
    receiver,
    timeoutTimestamp: ibcTimeoutTimestamp(600),
  })
}

/** Call an EVM contract as the account's own 0x address, from the native lane (no EVM window needed). */
export function evmCall(from: string, contract: string, calldata: Uint8Array): EncodeObject {
  return msg.crossvm.crossVmCall({
    sender: from,
    // The chain ignores this field but 0.14.0's empty default was refused for EVM targets.
    sourceVm: 'cosmwasm',
    targetVm: 'evm',
    targetContract: contract,
    payload: calldata,
    funds: [],
    async: false,
  })
}

export function ammSwapExactIn(
  sender: string,
  poolId: bigint,
  tokenIn: Coin,
  denomOut: string,
  minOut: string,
): EncodeObject {
  return msg.amm.swapExactIn({ sender, poolId: poolId.toString(), tokenIn, denomOut, minOut })
}

export function ammSwapExactOut(
  sender: string,
  poolId: bigint,
  denomIn: string,
  tokenOut: Coin,
  maxIn: string,
): EncodeObject {
  return msg.amm.swapExactOut({ sender, poolId: poolId.toString(), denomIn, tokenOut, maxIn })
}

export function delegate(delegator: string, validator: string, amount: Coin): EncodeObject {
  return msg.staking.delegate({ delegatorAddress: delegator, validatorAddress: validator, amount })
}

export function undelegate(delegator: string, validator: string, amount: Coin): EncodeObject {
  return msg.staking.undelegate({ delegatorAddress: delegator, validatorAddress: validator, amount })
}

export function redelegate(delegator: string, from: string, to: string, amount: Coin): EncodeObject {
  return msg.staking.redelegate({
    delegatorAddress: delegator,
    validatorSrcAddress: from,
    validatorDstAddress: to,
    amount,
  })
}

export function claimRewards(delegator: string, validator: string): EncodeObject {
  return msg.distribution.withdrawDelegatorReward({
    delegatorAddress: delegator,
    validatorAddress: validator,
  })
}

/** Lock a delegation for a staking-tier bonus (3, 6 or 12 months; at least 10 QOR). */
export function lockDelegation(
  delegator: string,
  validator: string,
  amount: string,
  months: 3 | 6 | 12,
): EncodeObject {
  return msg.stakingtier.lockDelegation({ delegator, validator, amount, months })
}

/** End a staking-tier lock before its date: the chain burns its penalty from the stake and the unpaid bonus is lost. */
export function unlockEarly(delegator: string, lockId: string): EncodeObject {
  return msg.stakingtier.unlockEarly({ delegator, lockId })
}

/** Move an ERC-20 balance from the EVM side to the main side of the same account. */
export function convertErc20(account: UnifiedAccount, contract: string, amount: string): EncodeObject {
  const value: MsgConvertERC20 = {
    contractAddress: contract,
    amount,
    receiver: account.cosmos,
    sender: account.cosmos,
  }
  return { typeUrl: MSG_CONVERT_ERC20, value }
}

/** A one-transaction EVM window scoped to `target` (used only to create a vault). Value in uqor. */
export function openScopedWindow(
  sender: string,
  target: string,
  blocks: bigint,
  maxValueUqor: bigint,
): EncodeObject {
  return openEvmWindowMsg({
    sender,
    blocks,
    maxTxs: BigInt(1),
    maxValue: maxValueUqor,
    allowedTargets: [target],
  })
}

export function closeWindow(sender: string): EncodeObject {
  return closeEvmWindowMsg(sender)
}
