/**
 * Protect an account: make sure the chain holds *this* account's key two. Never registers blindly (Codex
 * pre-mortem): the chain's record is checked first, and a key that isn't ours is reported, not overwritten.
 */
import type { UnifiedAccount } from '@qorechain/sdk'
import { registerKeyTwo } from './msgs'
import { GAS, type Network } from './network'
import { keyTwoStatus } from './reads'
import { hasRemoteKey } from './split-sign'
import { accountSequence, signAndSend, type TxOutcome } from './tx'

export type ProtectResult =
  | { state: 'protected'; hash: string | null }
  | { state: 'needs-funds' }
  | { state: 'other-key' }
  | { state: 'on-phone' }
  | { state: 'refused'; outcome: TxOutcome }

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Does the chain's key two for this account equal ours? */
export async function lockState(net: Network, account: UnifiedAccount): Promise<'ours' | 'none' | 'other'> {
  const status = await keyTwoStatus(net, account.cosmos)
  if (!status.registered) return 'none'
  return status.publicKeyHex === hex(account.pqc.publicKey) && status.possessionProven ? 'ours' : 'other'
}

export async function ensureProtected(
  net: Network,
  account: UnifiedAccount,
  onPhase?: Parameters<typeof signAndSend>[3]['onPhase'],
  /** Gas limit for the registration (297k used on testnet; the default keeps headroom). */
  gas: number = GAS.registerKey,
): Promise<ProtectResult> {
  // With key two on a paired phone, this device only has the words: registering from here would register a key the
  // words make (Codex S15 review). Registration needs key two itself, so it happens before pairing or after moving back.
  if (hasRemoteKey(account)) return { state: 'on-phone' }
  const state = await lockState(net, account)
  if (state === 'ours') return { state: 'protected', hash: null }
  if (state === 'other') return { state: 'other-key' }
  if (!(await accountSequence(net, account.cosmos))) return { state: 'needs-funds' }
  const outcome = await signAndSend(net, account, [registerKeyTwo(net, account)], {
    gas,
    mode: 'classical',
    onPhase,
  })
  if (outcome.status === 'included') return { state: 'protected', hash: outcome.hash }
  // A double Protect (another tab got there first) shows up as "already registered": re-read the record.
  if (outcome.status !== 'unknown' && (await lockState(net, account)) === 'ours')
    return { state: 'protected', hash: null }
  return { state: 'refused', outcome }
}
