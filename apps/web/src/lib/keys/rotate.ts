/**
 * Change the lock: give every account a new key two (a new backup code), for when the old code or a device may be
 * exposed. Nothing can strand an account:
 *  1. the new code is sealed beside the old one, and every account is marked as still on the old code;
 *  2. the person writes the new code down (the sheet checks it);
 *  3. each registered account sends MsgRotatePQCKey: the payload is signed by BOTH keys over the chain's
 *     rotationSignBytes, and the transaction itself is hybrid-signed with the OLD key (the one the chain holds);
 *  4. an account is flipped to the new code only once the chain shows its new key; the old code is dropped only
 *     when no account needs it. A half-finished change resumes from the Security tab.
 */
import { generatePqcRecoveryCode, pqcSign, rotatePqcKeyMsg, rotationSignBytes } from '@qorechain/sdk'
import { protectedAccount, type WalletSecrets } from '../chain/account'
import { GAS, type Network } from '../chain/network'
import { lockState } from '../chain/protect'
import { accountSequence, signAndSend, type TxOutcome, type TxPhase } from '../chain/tx'
import { openLock, reseal, toHex } from './session'
import { type StoredWallet, saveWallet } from './store'

/** ML-DSA-87, the algorithm id the chain uses for key two. */
const ML_DSA_87 = 1

export interface LockChange {
  wallet: StoredWallet
  secrets: WalletSecrets
  kek: CryptoKey
}

/** Open the lock (one Face ID) and start a change, or resume the unfinished one. */
export async function beginLockChange(wallet: StoredWallet): Promise<LockChange> {
  const { secrets, kek } = await openLock(wallet)
  if (secrets.previousBackupCode) return { wallet, secrets, kek }
  const next: WalletSecrets = {
    mnemonic: secrets.mnemonic,
    backupCode: generatePqcRecoveryCode(),
    previousBackupCode: secrets.backupCode,
  }
  const updated: StoredWallet = {
    ...wallet,
    lock: await reseal(wallet, next, kek),
    accounts: wallet.accounts.map((a) => ({ ...a, onPreviousCode: true })),
  }
  await saveWallet(updated)
  return { wallet: updated, secrets: next, kek }
}

export type MoveResult =
  | { state: 'moved'; hash: string | null; publicKeyHex: string }
  /** Key two was never registered: nothing on chain to change, the new key registers with the first transaction. */
  | { state: 'not-registered'; publicKeyHex: string }
  | { state: 'other-key' }
  | { state: 'refused'; outcome: TxOutcome }

/** Move one account to the new key two on chain. Safe to retry: an account already moved reports "moved". */
export async function moveAccount(
  net: Network,
  change: LockChange,
  index: number,
  onPhase?: (phase: TxPhase, hash?: string) => void,
): Promise<MoveResult> {
  const { mnemonic, backupCode, previousBackupCode } = change.secrets
  if (!previousBackupCode) throw new Error('No lock change in progress')
  const oldAcct = await protectedAccount({ mnemonic, backupCode: previousBackupCode }, index)
  const newAcct = await protectedAccount({ mnemonic, backupCode }, index)
  const publicKeyHex = toHex(newAcct.pqc.publicKey)
  if ((await lockState(net, newAcct)) === 'ours') return { state: 'moved', hash: null, publicKeyHex }
  const now = await lockState(net, oldAcct)
  if (now === 'none') return { state: 'not-registered', publicKeyHex }
  if (now === 'other') return { state: 'other-key' }
  if (!(await accountSequence(net, oldAcct.cosmos))) return { state: 'not-registered', publicKeyHex }

  const payload = new TextEncoder().encode(
    rotationSignBytes(net.chainId, ML_DSA_87, oldAcct.cosmos, oldAcct.pqc.publicKey, newAcct.pqc.publicKey),
  )
  const msg = rotatePqcKeyMsg({
    sender: oldAcct.cosmos,
    oldPublicKey: oldAcct.pqc.publicKey,
    newPublicKey: newAcct.pqc.publicKey,
    oldSignature: pqcSign(oldAcct.pqc.secretKey, payload),
    newSignature: pqcSign(newAcct.pqc.secretKey, payload),
  })
  const outcome = await signAndSend(net, oldAcct, [msg], { gas: GAS.rotateKey, onPhase })
  if (outcome.status === 'included') return { state: 'moved', hash: outcome.hash, publicKeyHex }
  if (outcome.status !== 'refused' && (await lockState(net, newAcct)) === 'ours')
    return { state: 'moved', hash: outcome.status === 'unknown' ? outcome.hash : null, publicKeyHex }
  return { state: 'refused', outcome }
}

/** Record that an account now signs with the new key two. */
export async function markMoved(
  change: LockChange,
  index: number,
  publicKeyHex: string,
): Promise<LockChange> {
  const wallet: StoredWallet = {
    ...change.wallet,
    accounts: change.wallet.accounts.map((a) =>
      a.index === index ? { ...a, onPreviousCode: false, pqPublicKeyHex: publicKeyHex } : a,
    ),
  }
  await saveWallet(wallet)
  return { ...change, wallet }
}

/** Once no account needs the old code, seal the secrets without it. Returns the final wallet, or null if not yet. */
export async function finishLockChange(change: LockChange): Promise<StoredWallet | null> {
  if (change.wallet.accounts.some((a) => a.onPreviousCode)) return null
  const { mnemonic, backupCode } = change.secrets
  const wallet: StoredWallet = {
    ...change.wallet,
    lock: await reseal(change.wallet, { mnemonic, backupCode }, change.kek),
    // The change flow showed the new code and checked its last group before moving any account.
    backupSavedAt: new Date().toISOString(),
  }
  await saveWallet(wallet)
  return wallet
}

/** Whether this wallet has a lock change that hasn't finished (the Security tab offers to continue it). */
export function lockChangeUnfinished(wallet: StoredWallet): boolean {
  return wallet.accounts.some((a) => a.onPreviousCode)
}
