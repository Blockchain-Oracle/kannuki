/**
 * Seal the wallet's secrets (12 words + backup code) under a key nobody can read: one derived from the passkey's PRF
 * bytes (HKDF-SHA256 → AES-GCM-256, non-extractable), or, on a browser without PRF, a non-extractable AES key kept
 * in IndexedDB ("Locked to this browser"). The lock's own metadata is the AAD, so an edited record won't open.
 */
import type { WalletSecrets } from '../chain/account'
import { buffer, fromBase64, randomBytes, toBase64, utf8, zero } from './bytes'

export type LockKind = 'passkey' | 'browser'

export interface LockMeta {
  v: 1
  kind: LockKind
  /** Passkey credential id (passkey locks). */
  credentialId?: string
  /** HKDF salt, base64 (passkey locks). */
  salt?: string
  info: 'kannuki/seal/v1'
}

export interface SealedSecrets extends LockMeta {
  iv: string
  sealed: string
}

function aad(meta: LockMeta): ArrayBuffer {
  const ordered = {
    credentialId: meta.credentialId ?? null,
    info: meta.info,
    kind: meta.kind,
    salt: meta.salt ?? null,
    v: meta.v,
  }
  return buffer(utf8(JSON.stringify(ordered)))
}

/** The sealing key from a passkey's PRF bytes. The PRF bytes are zeroed here. */
export async function kekFromPrf(prf: Uint8Array, salt: string): Promise<CryptoKey> {
  try {
    const base = await crypto.subtle.importKey('raw', buffer(prf), 'HKDF', false, ['deriveKey'])
    return await crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: buffer(fromBase64(salt)),
        info: buffer(utf8('kannuki/seal/v1')),
      },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
  } finally {
    zero(prf)
  }
}

/** A sealing key that never leaves this browser (no passkey PRF available). */
export function newBrowserKek(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export function newSalt(): string {
  return toBase64(randomBytes(16))
}

export async function seal(secrets: WalletSecrets, kek: CryptoKey, meta: LockMeta): Promise<SealedSecrets> {
  const iv = randomBytes(12)
  const plain = utf8(
    JSON.stringify({
      m: secrets.mnemonic,
      b: secrets.backupCode,
      ...(secrets.previousBackupCode ? { p: secrets.previousBackupCode } : {}),
    }),
  )
  try {
    const out = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: buffer(iv), additionalData: aad(meta) },
      kek,
      buffer(plain),
    )
    return { ...meta, iv: toBase64(iv), sealed: toBase64(new Uint8Array(out)) }
  } finally {
    zero(plain)
  }
}

export class SealError extends Error {
  constructor(readonly kind: 'wrong-lock' | 'damaged') {
    super(kind)
  }
}

export async function unseal(record: SealedSecrets, kek: CryptoKey): Promise<WalletSecrets> {
  const { iv, sealed, ...meta } = record
  let plain: Uint8Array
  try {
    plain = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: buffer(fromBase64(iv)), additionalData: aad(meta) },
        kek,
        buffer(fromBase64(sealed)),
      ),
    )
  } catch {
    throw new SealError('wrong-lock')
  }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as { m?: string; b?: string; p?: string }
    if (!parsed.m || !parsed.b) throw new SealError('damaged')
    return { mnemonic: parsed.m, backupCode: parsed.b, ...(parsed.p ? { previousBackupCode: parsed.p } : {}) }
  } finally {
    zero(plain)
  }
}
