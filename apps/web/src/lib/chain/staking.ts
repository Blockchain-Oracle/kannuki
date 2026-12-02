/**
 * Staking QOR with QoreChain's validators, and staking tiers (x/stakingtier): lock part of a delegation for 3, 6 or
 * 12 months (at least 10 QOR) for a bonus the chain pays from its tier pool. Every number shown comes from the chain:
 * the base APR and the tiers' effective APR from /qorechain/stakingtier/v1/apr, locks from /locks/{holder}.
 * Unbonding takes 21 days (staking params). Delegate + lock go in one transaction (one approval): the lock applies to
 * the delegation the first message just made.
 */
import type { EncodeObject } from '@qorechain/sdk'
import { msg } from '@qorechain/sdk'
import { claimRewards, delegate, lockDelegation, redelegate, undelegate, unlockEarly } from './msgs'
import { GAS, type Network, QOR } from './network'
import { restGet, restGetOrNull } from './rest'

export interface Validator {
  address: string
  moniker: string
  /** Fraction, e.g. 0.1. */
  commission: number
  tokens: bigint
  /** Share of bonded stake, 0..1. */
  power: number
  website: string | null
  /** Set when the validator is out of the active set: jailed, or no longer bonded. Its stake can still leave. */
  inactive?: 'jailed' | 'not active'
}

export interface Position {
  validator: string
  staked: bigint
  rewards: bigint
}

export interface Unbonding {
  validator: string
  amount: bigint
  completes: Date
}

export interface TierApr {
  baseBps: number
  tiers: { months: 3 | 6 | 12; bonusBps: number; effectiveAprBps: number }[]
  minLock: bigint
  earlyPenaltyBps: number
  enabled: boolean
}

export interface TierLock {
  id: bigint
  validator: string
  amount: bigint
  months: number
  bonusBps: number
  ends: Date
  accrued: bigint
  released: boolean
}

export async function validators(net: Network): Promise<Validator[]> {
  const body = await restGet<{
    validators: {
      operator_address: string
      tokens: string
      jailed: boolean
      description: { moniker: string; website?: string }
      commission: { commission_rates: { rate: string } }
    }[]
  }>(net, '/cosmos/staking/v1beta1/validators?status=BOND_STATUS_BONDED&pagination.limit=100')
  const live = body.validators.filter((v) => !v.jailed)
  const total = live.reduce((s, v) => s + BigInt(v.tokens), 0n) || 1n
  return live
    .map((v) => ({
      address: v.operator_address,
      moniker: v.description.moniker || v.operator_address.slice(0, 16),
      commission: Number(v.commission.commission_rates.rate),
      tokens: BigInt(v.tokens),
      power: Number((BigInt(v.tokens) * 10_000n) / total) / 10_000,
      website: v.description.website || null,
    }))
    .sort((a, b) => (b.tokens > a.tokens ? 1 : -1))
}

/**
 * One validator by its address, whatever its state. A position stays manageable when its validator is jailed or
 * drops out of the active set: that is exactly when the person needs to unstake or move.
 */
export async function validatorByAddress(net: Network, address: string): Promise<Validator | null> {
  const body = await restGetOrNull<{
    validator: {
      operator_address: string
      tokens: string
      jailed: boolean
      status: string
      description: { moniker: string; website?: string }
      commission: { commission_rates: { rate: string } }
    }
  }>(net, `/cosmos/staking/v1beta1/validators/${address}`)
  const v = body?.validator
  if (!v) return null
  return {
    address: v.operator_address,
    moniker: v.description.moniker || v.operator_address.slice(0, 16),
    commission: Number(v.commission.commission_rates.rate),
    tokens: BigInt(v.tokens),
    power: 0,
    website: v.description.website || null,
    inactive: v.jailed ? 'jailed' : v.status !== 'BOND_STATUS_BONDED' ? 'not active' : undefined,
  }
}

export async function positions(
  net: Network,
  address: string,
): Promise<{ positions: Position[]; unbonding: Unbonding[] }> {
  const [del, rew, unb] = await Promise.all([
    restGet<{
      delegation_responses: { delegation: { validator_address: string }; balance: { amount: string } }[]
    }>(net, `/cosmos/staking/v1beta1/delegations/${address}`).catch(() => ({ delegation_responses: [] })),
    restGet<{ rewards: { validator_address: string; reward: { denom: string; amount: string }[] }[] }>(
      net,
      `/cosmos/distribution/v1beta1/delegators/${address}/rewards`,
    ).catch(() => ({ rewards: [] })),
    restGet<{
      unbonding_responses: {
        validator_address: string
        entries: { balance: string; completion_time: string }[]
      }[]
    }>(net, `/cosmos/staking/v1beta1/delegators/${address}/unbonding_delegations`).catch(() => ({
      unbonding_responses: [],
    })),
  ])
  const rewardOf = (v: string) => {
    const r = rew.rewards.find((x) => x.validator_address === v)?.reward.find((c) => c.denom === QOR.denom)
    return r ? BigInt(r.amount.split('.')[0] ?? '0') : 0n
  }
  return {
    positions: del.delegation_responses
      .map((d) => ({
        validator: d.delegation.validator_address,
        staked: BigInt(d.balance.amount),
        rewards: rewardOf(d.delegation.validator_address),
      }))
      .filter((p) => p.staked > 0n),
    unbonding: unb.unbonding_responses.flatMap((u) =>
      u.entries.map((e) => ({
        validator: u.validator_address,
        amount: BigInt(e.balance),
        completes: new Date(e.completion_time),
      })),
    ),
  }
}

export async function tierApr(net: Network): Promise<TierApr | null> {
  const [apr, params] = await Promise.all([
    restGetOrNull<{
      base_apr_bps: string
      tiers: { months: number; bonus_bps: number; effective_apr_bps: string }[]
    }>(net, '/qorechain/stakingtier/v1/apr'),
    restGetOrNull<{ min_lock_amount: string; early_unlock_penalty_bps: number; enabled: boolean }>(
      net,
      '/qorechain/stakingtier/v1/params',
    ),
  ])
  if (!apr || !params) return null
  return {
    baseBps: Number(apr.base_apr_bps),
    tiers: apr.tiers
      .filter((t) => t.months === 3 || t.months === 6 || t.months === 12)
      .map((t) => ({
        months: t.months as 3 | 6 | 12,
        bonusBps: t.bonus_bps,
        effectiveAprBps: Number(t.effective_apr_bps),
      })),
    minLock: BigInt(params.min_lock_amount),
    earlyPenaltyBps: params.early_unlock_penalty_bps,
    enabled: params.enabled,
  }
}

export async function tierLocks(
  net: Network,
  address: string,
): Promise<{ locks: TierLock[]; claimable: bigint }> {
  const body = await restGetOrNull<{
    locks: {
      id: string
      validator: string
      locked_amount: string
      months: number
      tier_bonus_bps: number
      end_time: string
      accrued_bonus: string
      released: boolean
    }[]
    claimable: string
  }>(net, `/qorechain/stakingtier/v1/locks/${address}`)
  if (!body) return { locks: [], claimable: 0n }
  return {
    locks: body.locks.map((l) => ({
      id: BigInt(l.id),
      validator: l.validator,
      amount: BigInt(l.locked_amount),
      months: l.months,
      bonusBps: l.tier_bonus_bps,
      ends: new Date(Number(l.end_time) * 1000),
      accrued: BigInt((l.accrued_bonus || '0').split('.')[0] ?? '0'),
      released: l.released,
    })),
    claimable: BigInt((body.claimable || '0').split('.')[0] ?? '0'),
  }
}

const coin = (amount: bigint) => ({ denom: QOR.denom, amount: amount.toString() })

/** Stake, and optionally lock the new stake for a tier, in one transaction. */
export function stakeMsgs(delegator: string, validator: string, amount: bigint, lockMonths: 0 | 3 | 6 | 12) {
  const msgs: EncodeObject[] = [delegate(delegator, validator, coin(amount))]
  let gas: number = GAS.delegate
  if (lockMonths) {
    msgs.push(lockDelegation(delegator, validator, amount.toString(), lockMonths))
    gas += GAS.lockDelegation
  }
  return { msgs, gas }
}

/** End one tier lock early (the chain takes its penalty), so the stake under it can be unstaked or moved. */
export function unlockEarlyMsgs(delegator: string, lockId: bigint) {
  return { msgs: [unlockEarly(delegator, lockId.toString())], gas: GAS.lockDelegation }
}

export function unstakeMsgs(delegator: string, validator: string, amount: bigint) {
  return { msgs: [undelegate(delegator, validator, coin(amount))], gas: GAS.undelegate }
}

export function moveMsgs(delegator: string, from: string, to: string, amount: bigint) {
  return { msgs: [redelegate(delegator, from, to, coin(amount))], gas: GAS.redelegate }
}

/** Claim every validator's rewards (and the tier bonus, if any) in one transaction. */
export function claimAllMsgs(delegator: string, fromValidators: string[], tierBonus: boolean) {
  const msgs: EncodeObject[] = fromValidators.map((v) => claimRewards(delegator, v))
  let gas = fromValidators.length * GAS.claimRewards
  if (tierBonus) {
    msgs.push(msg.stakingtier.claimBonus({ holder: delegator }))
    gas += GAS.claimBonus
  }
  return { msgs, gas }
}
