/**
 * Open the lock for one action. The secrets are unsealed in memory, the account is derived, the action runs, and the
 * references are dropped. (JavaScript can't zero a string; the bytes we control are zeroed in seal.ts and passkey.ts.)
 */
import {
  newWalletSecrets,
  protectedAccount,
  seedOnlyAccount,
  type UnifiedAccount,
  type WalletSecrets,
} from '../chain/account'
import type { NetworkId } from '../chain/network'
import { withPhoneKey } from '../pair/remote'
import { assertLock, createLock } from './passkey'
import { kekFromPrf, type LockMeta, newBrowserKek, newSalt, seal, unseal } from './seal'
import { KEY_TWO_ON_PHONE, type StoredAccount, type StoredWallet, saveWallet } from './store'

export function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Open the lock (one Face ID, or none for a browser lock) and keep the sealing key, to re-seal changed secrets. */
export async function openLock(wallet: StoredWallet): Promise<{ secrets: WalletSecrets; kek: CryptoKey }> {
  const lock = wallet.lock
  if (lock.kind === 'passkey') {
    if (!lock.credentialId || !lock.salt) throw new Error('damaged lock')
    const prf = await assertLock(lock.credentialId)
    const kek = await kekFromPrf(prf, lock.salt)
    return { secrets: await unseal(lock, kek), kek }
  }
  if (!wallet.browserKey) throw new Error('damaged lock')
  return { secrets: await unseal(lock, wallet.browserKey), kek: wallet.browserKey }
}

export async function openSecrets(wallet: StoredWallet): Promise<WalletSecrets> {
  return (await openLock(wallet)).secrets
}

/** The secrets one account signs with: the previous backup code until a lock change has moved it. */
export function secretsFor(secrets: WalletSecrets, account: StoredAccount | undefined): WalletSecrets {
  if (account?.onPreviousCode && secrets.previousBackupCode)
    return { mnemonic: secrets.mnemonic, backupCode: secrets.previousBackupCode }
  return secrets
}

/** Seal changed secrets under the same lock (same passkey or browser key), keeping the lock's metadata. */
export async function reseal(
  wallet: StoredWallet,
  secrets: WalletSecrets,
  kek: CryptoKey,
): Promise<StoredWallet['lock']> {
  const { iv: _iv, sealed: _sealed, ...meta } = wallet.lock
  return seal(secrets, kek, meta)
}

/** Run `fn` with account `index` holding both keys, opened by one Face ID prompt (or none, for a browser lock). */
export async function withAccount<T>(
  wallet: StoredWallet,
  index: number,
  fn: (account: UnifiedAccount) => Promise<T>,
): Promise<T> {
  let secrets: WalletSecrets | null = await openSecrets(wallet)
  try {
    const stored = wallet.accounts.find((a) => a.index === index)
    if (wallet.phone && secrets.backupCode === KEY_TWO_ON_PHONE) {
      // Key one here, key two on the phone: every signature the action asks for goes through the phone.
      const keyOne = await seedOnlyAccount(secrets.mnemonic, index)
      return await fn(withPhoneKey(keyOne, wallet.phone, index))
    }
    return await fn(await protectedAccount(secretsFor(secrets, stored), index))
  } finally {
    secrets = null
  }
}

export interface NewWallet {
  wallet: StoredWallet
  secrets: WalletSecrets
  account: UnifiedAccount
}

/**
 * Make a wallet: fresh secrets (or restored ones), a lock, the first account. The caller keeps `secrets` in memory
 * only for the rest of setup (registering key two right after starter funds land), so setup takes one prompt.
 */
export async function createWallet(opts: {
  lock: 'passkey' | 'browser'
  network: NetworkId
  label?: string
  /** Secrets made earlier (step-by-step setup) or typed in (restore). */
  secrets?: WalletSecrets
  /** The 12 words and backup code were shown and checked (or typed in). */
  backupSaved?: boolean
}): Promise<NewWallet> {
  const secrets = opts.secrets ?? newWalletSecrets()
  let meta: LockMeta
  let kek: CryptoKey
  let browserKey: CryptoKey | undefined
  if (opts.lock === 'passkey') {
    const { credentialId, prf } = await createLock(opts.label ?? 'Kannuki wallet')
    const salt = newSalt()
    meta = { v: 1, kind: 'passkey', credentialId, salt, info: 'kannuki/seal/v1' }
    kek = await kekFromPrf(prf, salt)
  } else {
    browserKey = await newBrowserKek()
    meta = { v: 1, kind: 'browser', info: 'kannuki/seal/v1' }
    kek = browserKey
  }
  const account = await protectedAccount(secrets, 0)
  const wallet: StoredWallet = {
    v: 1,
    createdAt: new Date().toISOString(),
    lock: await seal(secrets, kek, meta),
    browserKey,
    accounts: [
      {
        index: 0,
        name: 'Account 1',
        qor1: account.cosmos,
        evm: account.evm,
        pqPublicKeyHex: toHex(account.pqc.publicKey),
      },
    ],
    activeIndex: 0,
    network: opts.network,
    backupSavedAt: opts.backupSaved ? new Date().toISOString() : undefined,
  }
  await saveWallet(wallet)
  return { wallet, secrets, account }
}
