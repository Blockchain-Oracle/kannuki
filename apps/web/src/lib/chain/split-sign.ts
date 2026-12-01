/**
 * Hybrid signing split across two devices (phone approval). The SDK's contract (tx/hybrid-tx.ts):
 *  - ML-DSA-87 signs hybridSignBytes(version, chainId, B0, authInfo), where B0 is the TxBody WITHOUT the
 *    PQCHybridSignature extension;
 *  - the extension is then added to the body, and the classical eth_secp256k1 signature covers the FINAL body
 *    (SIGN_MODE_DIRECT: keccak256 of the SignDoc, compact r‖s, low-s).
 * So this device (12 words, key one) builds B0 and authInfo with the SDK's own encoder (signHybridEth over a
 * throwaway ML-DSA key, then the extension stripped), the device holding key two signs the message after showing what
 * B0 says, and this device attaches that signature and signs classically. Key two never comes here.
 */

import { secp256k1 } from '@noble/curves/secp256k1'
import { keccak_256 } from '@noble/hashes/sha3'
import {
  AlgorithmDilithium5,
  buildHybridSignatureExtension,
  type EncodeObject,
  encodeHybridExtension,
  generatePqcKeypair,
  hybridSignBytes,
  type SignBytesVersion,
  signHybridEth,
  type UnifiedAccount,
} from '@qorechain/sdk'
import { SignDoc, TxBody, TxRaw } from 'cosmjs-types/cosmos/tx/v1beta1/tx'
import { feeFor } from './network'
import { registry } from './registry'

export interface PqcSignRequest {
  chainId: string
  version: SignBytesVersion
  /** TxBody without the PQC extension: the device holding key two decodes it to show what it approves. */
  b0: Uint8Array
  authInfo: Uint8Array
}

/** Signs a request with key two somewhere else (the paired phone) and returns the ML-DSA-87 signature. */
export type RemotePqcSigner = (req: PqcSignRequest) => Promise<Uint8Array>

/** An account whose key two lives on another device. */
export type RemoteKeyAccount = UnifiedAccount & { remotePqc: RemotePqcSigner }

export function hasRemoteKey(a: UnifiedAccount): a is RemoteKeyAccount {
  return typeof (a as Partial<RemoteKeyAccount>).remotePqc === 'function'
}

let throwaway: ReturnType<typeof generatePqcKeypair> | null = null

const hexToBytes = (hex: string) =>
  Uint8Array.from(hex.replace(/^0x/, '').match(/../g) ?? [], (h) => Number.parseInt(h, 16))

export async function signSplit(
  account: RemoteKeyAccount,
  p: {
    chainId: string
    version: SignBytesVersion
    accountNumber: bigint
    sequence: bigint
    messages: readonly EncodeObject[]
    gas: number
    memo: string
  },
): Promise<Uint8Array> {
  const reg = registry()
  throwaway ??= generatePqcKeypair()
  // The SDK's own encoding of the body and authInfo (the placeholder signature is discarded).
  const draft = signHybridEth({
    account: { ...account, pqc: throwaway },
    chainId: p.chainId,
    accountNumber: p.accountNumber,
    sequence: p.sequence,
    messages: p.messages,
    fee: feeFor(p.gas),
    memo: p.memo,
    encodeMessage: (m) => reg.encodeAsAny(m),
    signBytesVersion: p.version,
  })
  const body = TxBody.decode(draft.bodyBytes)
  const b0 = TxBody.encode(
    TxBody.fromPartial({ messages: body.messages, memo: body.memo, timeoutHeight: body.timeoutHeight }),
  ).finish()

  const signature = await account.remotePqc({
    chainId: p.chainId,
    version: p.version,
    b0,
    authInfo: draft.authInfoBytes,
  })

  const ext = encodeHybridExtension(
    buildHybridSignatureExtension({ algorithmId: AlgorithmDilithium5, signature }),
  )
  const bodyBytes = TxBody.encode(
    TxBody.fromPartial({
      messages: body.messages,
      memo: body.memo,
      timeoutHeight: body.timeoutHeight,
      extensionOptions: [ext],
    }),
  ).finish()
  const signDoc = SignDoc.encode(
    SignDoc.fromPartial({
      bodyBytes,
      authInfoBytes: draft.authInfoBytes,
      chainId: p.chainId,
      accountNumber: p.accountNumber,
    }),
  ).finish()
  const classical = secp256k1.sign(keccak_256(signDoc), hexToBytes(account.privateKey)).toCompactRawBytes()
  return TxRaw.encode(
    TxRaw.fromPartial({ bodyBytes, authInfoBytes: draft.authInfoBytes, signatures: [classical] }),
  ).finish()
}

/** What the device holding key two signs, rebuilt from the request (it never trusts a precomputed message). */
export function pqcMessage(req: PqcSignRequest): Uint8Array {
  return hybridSignBytes(req.version, req.chainId, req.b0, req.authInfo)
}
