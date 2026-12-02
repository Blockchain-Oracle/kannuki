/**
 * The lock on key two: a passkey (Face ID, Touch ID, fingerprint, Windows Hello) whose PRF extension gives 32 bytes
 * that only that passkey can produce. Those bytes never leave this file except as a sealing key (seal.ts).
 *
 * The PRF result is read on `create()` when the platform gives it, otherwise from an immediate `get()` (some
 * platforms only evaluate PRF on assertion). Passkeys are bound to the site's hostname (kannuki.xyz).
 */
import { passkeyRpId } from '@/lib/nav'
import { toBase64Url, utf8 } from './bytes'

/** The public PRF input. Changing it changes every lock: never change it. */
export const PRF_INPUT = 'kannuki.xyz/lock/v1'

export type PasskeyErrorKind = 'unsupported' | 'no-prf' | 'cancelled' | 'already-registered' | 'failed'

export class PasskeyError extends Error {
  constructor(
    readonly kind: PasskeyErrorKind,
    detail?: string,
  ) {
    super(detail ?? kind)
  }
}

type Lib = typeof import('@simplewebauthn/browser')
// Lazy: WebAuthn code loads with the screen that prompts, not the shell.
const lib = (): Promise<Lib> => import('@simplewebauthn/browser')

export async function passkeysAvailable(): Promise<boolean> {
  const { browserSupportsWebAuthn } = await lib()
  return browserSupportsWebAuthn()
}

function toPasskeyError(e: unknown, WebAuthnError: Lib['WebAuthnError']): PasskeyError {
  if (e instanceof PasskeyError) return e
  if (e instanceof WebAuthnError) {
    const cause = e.cause as { name?: string } | undefined
    switch (e.code) {
      case 'ERROR_CEREMONY_ABORTED':
        return new PasskeyError('cancelled')
      case 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY':
        return cause?.name === 'NotAllowedError'
          ? new PasskeyError('cancelled')
          : new PasskeyError('failed', e.message)
      case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
        return new PasskeyError('already-registered')
      case 'ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT':
      case 'ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT':
        return new PasskeyError('unsupported')
      default:
        return new PasskeyError('failed', e.message)
    }
  }
  const message = e instanceof Error ? e.message : String(e)
  if (/not supported/i.test(message)) return new PasskeyError('unsupported')
  if (/not allowed|not completed|cancel/i.test(message)) return new PasskeyError('cancelled')
  return new PasskeyError('failed', message)
}

type PrfOutputs = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer | ArrayBufferView } } }

function prfBytes(results: unknown): Uint8Array | null {
  const first = (results as PrfOutputs | undefined)?.prf?.results?.first
  if (!first) return null
  return ArrayBuffer.isView(first)
    ? new Uint8Array(first.buffer.slice(first.byteOffset, first.byteOffset + first.byteLength))
    : new Uint8Array(first.slice(0))
}

function challenge(): string {
  const c = new Uint8Array(32)
  crypto.getRandomValues(c)
  return toBase64Url(c)
}

/** The PRF input as the library's JSON options carry it (it spreads them into the native call). */
function prfExtension() {
  return { prf: { eval: { first: utf8(PRF_INPUT) } } }
}

/**
 * Get the PRF bytes from an existing lock. The challenge is random and verified by nobody: the sealed secret is the
 * verifier (a different passkey gives different bytes and the seal refuses to open).
 */
export async function assertLock(credentialId: string): Promise<Uint8Array> {
  const { startAuthentication, WebAuthnError } = await lib()
  try {
    const r = await startAuthentication({
      optionsJSON: {
        challenge: challenge(),
        rpId: passkeyRpId(),
        allowCredentials: [{ id: credentialId, type: 'public-key' }],
        userVerification: 'required',
        timeout: 120_000,
        extensions: prfExtension(),
      } as unknown as Parameters<Lib['startAuthentication']>[0]['optionsJSON'],
    })
    const prf = prfBytes(r.clientExtensionResults)
    if (!prf) throw new PasskeyError('no-prf')
    return prf
  } catch (e) {
    throw toPasskeyError(e, WebAuthnError)
  }
}

/** Make a new lock: a passkey on this device (or a phone/security key the browser offers) with PRF. */
export async function createLock(label: string): Promise<{ credentialId: string; prf: Uint8Array }> {
  const { startRegistration, WebAuthnError } = await lib()
  const userId = new Uint8Array(16)
  crypto.getRandomValues(userId)
  let credentialId: string
  let prf: Uint8Array | null
  try {
    const r = await startRegistration({
      optionsJSON: {
        challenge: challenge(),
        rp: { id: passkeyRpId(), name: 'Kannuki' },
        user: { id: toBase64Url(userId), name: label, displayName: label },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        attestation: 'none',
        timeout: 120_000,
        extensions: prfExtension(),
      } as unknown as Parameters<Lib['startRegistration']>[0]['optionsJSON'],
    })
    credentialId = r.id
    const ext = r.clientExtensionResults as PrfOutputs
    if (ext.prf?.enabled === false) throw new PasskeyError('no-prf')
    prf = prfBytes(ext)
  } catch (e) {
    throw toPasskeyError(e, WebAuthnError)
  }
  // Some platforms only evaluate PRF on assertion: ask once more right away.
  return { credentialId, prf: prf ?? (await assertLock(credentialId)) }
}
