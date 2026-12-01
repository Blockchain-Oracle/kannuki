import 'server-only'
import { type UnifiedAccount, unifiedAccountFromSeed } from '@qorechain/sdk'
import { serverEnv } from './env'

/**
 * Kannuki's own testnet account (the deployer), which gives new wallets their starter test QOR. Its transactions go
 * one at a time through this queue so two grants never race for the same sequence.
 */
let tail: Promise<unknown> = Promise.resolve()

export function queued<T>(fn: () => Promise<T>): Promise<T> {
  const run = tail.then(fn, fn)
  tail = run.catch(() => undefined)
  return run
}

let account: UnifiedAccount | null = null

export function starterAccount(): UnifiedAccount | null {
  if (account) return account
  const { STARTER_PRIVATE_KEY, STARTER_RECOVERY_CODE } = serverEnv()
  if (!STARTER_PRIVATE_KEY || !STARTER_RECOVERY_CODE) return null
  const seed = Uint8Array.from(Buffer.from(STARTER_PRIVATE_KEY.slice(2), 'hex'))
  account = unifiedAccountFromSeed(seed, { recoveryCode: STARTER_RECOVERY_CODE })
  seed.fill(0)
  return account
}

let relayer: UnifiedAccount | null = null
let relayTail: Promise<unknown> = Promise.resolve()

/** The allowance relayer's account, or null when it isn't configured. */
export function relayerAccount(): UnifiedAccount | null {
  if (relayer) return relayer
  const { RELAYER_PRIVATE_KEY, RELAYER_RECOVERY_CODE } = serverEnv()
  if (!RELAYER_PRIVATE_KEY || !RELAYER_RECOVERY_CODE) return null
  const seed = Uint8Array.from(Buffer.from(RELAYER_PRIVATE_KEY.slice(2), 'hex'))
  relayer = unifiedAccountFromSeed(seed, { recoveryCode: RELAYER_RECOVERY_CODE })
  seed.fill(0)
  return relayer
}

/** The relayer's own one-at-a-time queue (its sequence never races, and per-key nonces arrive in order). */
export function relayQueued<T>(fn: () => Promise<T>): Promise<T> {
  const run = relayTail.then(fn, fn)
  relayTail = run.catch(() => undefined)
  return run
}
