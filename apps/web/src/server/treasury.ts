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
