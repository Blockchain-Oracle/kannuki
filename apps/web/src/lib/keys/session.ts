/**
 * Open the lock for one action. The secrets are unsealed in memory, the account is derived, the action runs, and the
 * references are dropped. (JavaScript can't zero a string; the bytes we control are zeroed in seal.ts and passkey.ts.)
 */
import { newWalletSecrets, protectedAccount, type UnifiedAccount, type WalletSecrets } from '../chain/account'
import type { NetworkId } from '../chain/network'
import { assertLock, createLock } from './passkey'
import { kekFromPrf, type LockMeta, newBrowserKek, newSalt, seal, unseal } from './seal'
import { type StoredWallet, saveWallet } from './store'

export function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function openSecrets(wallet: StoredWallet): Promise<WalletSecrets> {
  const lock = wallet.lock
  if (lock.kind === 'passkey') {
    if (!lock.credentialId || !lock.salt) throw new Error('damaged lock')
    const prf = await assertLock(lock.credentialId)
    return unseal(lock, await kekFromPrf(prf, lock.salt))
  }
  if (!wallet.browserKey) throw new Error('damaged lock')
  return unseal(lock, wallet.browserKey)
}

/** Run `fn` with account `index` holding both keys, opened by one Face ID prompt (or none, for a browser lock). */
export async function withAccount<T>(
  wallet: StoredWallet,
  index: number,
  fn: (account: UnifiedAccount) => Promise<T>,
): Promise<T> {
  let secrets: WalletSecrets | null = await openSecrets(wallet)
  try {
    return await fn(await protectedAccount(secrets, index))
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
