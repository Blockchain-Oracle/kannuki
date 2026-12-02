/**
 * Signing a site's message with both keys, and checking such a signature. Kept apart from protocol.ts so that the
 * extension's service worker, which only routes requests, never loads the cryptography.
 */
import { secp256k1 } from '@noble/curves/secp256k1'
import { sha256 } from '@noble/hashes/sha2'
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils'
import { pqcSign, pqcVerify, type UnifiedAccount } from '@qorechain/sdk'
import { messageToSign, type SignedMessage } from './protocol'

/** Sign with both keys (runs inside the extension, after the person approves). */
export function signMessageWith(account: UnifiedAccount, origin: string, message: string): SignedMessage {
  const signed = messageToSign(origin, message)
  const bytes = utf8ToBytes(signed)
  const classical = secp256k1.sign(sha256(bytes), hexToBytes(account.privateKey.replace(/^0x/, '')))
  return {
    signed,
    signature: classical.toCompactHex(),
    pqcSignature: bytesToHex(pqcSign(account.pqc.secretKey, bytes)),
    publicKey: account.publicKey,
    pqcPublicKey: bytesToHex(account.pqc.publicKey),
  }
}

/** Check both signatures (runs anywhere: a site, a server, a test). */
export function verifySignedMessage(s: SignedMessage): { classical: boolean; postQuantum: boolean } {
  const bytes = utf8ToBytes(s.signed)
  let classical = false
  let postQuantum = false
  try {
    classical = secp256k1.verify(
      hexToBytes(s.signature),
      sha256(bytes),
      hexToBytes(s.publicKey.replace(/^0x/, '')),
    )
  } catch {
    classical = false
  }
  try {
    postQuantum = pqcVerify(hexToBytes(s.pqcPublicKey), bytes, hexToBytes(s.pqcSignature))
  } catch {
    postQuantum = false
  }
  return { classical, postQuantum }
}
