/**
 * Kannuki accounts. One wallet = 12 words + one backup code. Every account N of the wallet uses:
 *   - key one: secp256k1 from the 12 words (m/44'/60'/0'/0/N), the classical key every wallet has;
 *   - key two: ML-DSA-87 from the backup code's 32 random bytes and the account's own address
 *     (shake256("qorechain:pqc:recovery:v1|" + qor1 + "|" ‖ secret)), never from the words.
 * One backup code therefore restores key two for every account in the wallet.
 */
import {
  deriveUnifiedAccount,
  generateMnemonic,
  generatePqcRecoveryCode,
  isValidRecoveryCode,
  normalizeRecoveryCode,
  type UnifiedAccount,
  unifiedAccountFromSeed,
  validateMnemonic,
} from '@qorechain/sdk'

export type { UnifiedAccount }

export interface WalletSecrets {
  /** The 12 words (key one). */
  mnemonic: string
  /** The backup code, `QRC1-…` (key two's 32 random bytes with a checksum). */
  backupCode: string
  /**
   * Only while a lock change is unfinished: the code the not-yet-moved accounts still use. Dropped once every
   * account's new key two is on chain.
   */
  previousBackupCode?: string
}

/** A brand-new wallet: 12 fresh words and an independent backup code. */
export function newWalletSecrets(): WalletSecrets {
  return { mnemonic: generateMnemonic(128), backupCode: generatePqcRecoveryCode() }
}

export function isValidWords(mnemonic: string): boolean {
  return validateMnemonic(mnemonic.trim().toLowerCase().replace(/\s+/g, ' '))
}

export function normaliseWords(mnemonic: string): string {
  return mnemonic.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function isValidBackupCode(code: string): boolean {
  return isValidRecoveryCode(code)
}

export function normaliseBackupCode(code: string): string {
  return normalizeRecoveryCode(code)
}

function hexToBytes(hex: string): Uint8Array {
  const h = hex.startsWith('0x') ? hex.slice(2) : hex
  const out = new Uint8Array(h.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(h.slice(i * 2, i * 2 + 2), 16)
  return out
}

/** Account N with both keys as Kannuki holds them: key two from the backup code. */
export async function protectedAccount(secrets: WalletSecrets, index = 0): Promise<UnifiedAccount> {
  const hd = await deriveUnifiedAccount(normaliseWords(secrets.mnemonic), index)
  const seed = hexToBytes(hd.privateKey)
  try {
    return unifiedAccountFromSeed(seed, { recoveryCode: normaliseBackupCode(secrets.backupCode) })
  } finally {
    seed.fill(0)
  }
}

/**
 * What someone holding only the 12 words gets: key one plus the key two every other wallet derives from the words.
 * Used by "Try to rob me" and "Test your protection" to show the chain refusing it.
 */
export async function seedOnlyAccount(mnemonic: string, index = 0): Promise<UnifiedAccount> {
  return deriveUnifiedAccount(normaliseWords(mnemonic), index)
}

/** Short display form: `qor1abcd…wxyz`. */
/** One rule everywhere: the first 10 and last 6 characters, the ones people check. */
export function shortAddress(address: string, head = 10, tail = 6): string {
  return address.length <= head + tail + 1 ? address : `${address.slice(0, head)}…${address.slice(-tail)}`
}
