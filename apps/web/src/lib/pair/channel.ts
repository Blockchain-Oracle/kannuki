'use client'

/**
 * The encrypted line between the laptop and the paired phone.
 *
 * The pairing code carries a random channel id and a random AES-256 key in its #fragment (never sent to a server),
 * and every message is AES-GCM ciphertext through /api/pair/{channel}. That key alone is NOT what protects the
 * second key on its way to the phone: anyone who photographed the code would hold it. So the two devices first make
 * a key exchange (ECDH P-256, a fresh key pair on each side, the private halves never leave their device):
 *   phone  → laptop   hello     { commit: SHA-256 of the phone's public key }
 *   laptop → phone    hello-ack { laptop's public key, for: that commit }      a fresh laptop key for every hello
 *   phone  → laptop   reveal    { phone's public key }                         the laptop checks it against a commit it answered
 *   both derive the session key from the exchange (HKDF, salted with the code's key) and switch to it.
 * A six-digit number comes from the code's key AND both public keys, and the laptop asks which number the phone
 * shows. The commitment is what makes six digits enough: each side's key is fixed before it learns the other's, so
 * someone who holds the code and sits in the middle can't search for a key that makes the numbers agree (one blind
 * try in a million per hello, and the laptop takes at most MAX_HELLOS per code). Someone who only read the code can't open
 * anything sent after the exchange. The session key is what both sides keep for the life of the pairing.
 */
import type { SignBytesVersion } from '@qorechain/sdk'

export type PairMessage =
  | { t: 'hello'; commit?: string }
  | { t: 'hello-ack'; pub: string; for: string }
  | { t: 'reveal'; pub: string }
  | {
      t: 'offer'
      label: string
      network: string
      accounts: { index: number; name: string; qor1: string }[]
      backupCode: string
    }
  | { t: 'stored'; accounts: number[] }
  | {
      t: 'sign'
      req: string
      index: number
      qor1: string
      chainId: string
      version: SignBytesVersion
      b0: string
      authInfo: string
    }
  | { t: 'sign-raw'; req: string; index: number; qor1: string; bytes: string; what: string }
  | { t: 'signed'; req: string; sig: string }
  | { t: 'declined'; req: string }
  | { t: 'return-request' }
  | { t: 'returned'; backupCode: string }
  /** The laptop sealed the returned key: only now may the phone forget its copy. */
  | { t: 'return-saved' }

export const b64url = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
export const unb64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
export const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export interface Pairing {
  channel: string
  key: string
}

export function newPairing(): Pairing {
  return {
    channel: b64url(crypto.getRandomValues(new Uint8Array(18))),
    key: b64url(crypto.getRandomValues(new Uint8Array(32))),
  }
}

export function pairingLink(origin: string, p: Pairing): string {
  return `${origin}/approve#c=${p.channel}&k=${p.key}`
}

export function readPairingFragment(hash: string): Pairing | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const channel = q.get('c')
  const key = q.get('k')
  return channel && key ? { channel, key } : null
}

/** How many devices (or reloads of the phone's page) one pairing code answers before it has to be made again. */
export const MAX_HELLOS = 5

/** What the phone sends first: a hash that fixes its public key without showing it. */
export async function commitTo(pub: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', unb64url(pub))))
}

/** One side's half of the key exchange: a key pair made for this pairing only. The private half can't be exported. */
export async function newExchange(): Promise<{ keys: CryptoKeyPair; pub: string }> {
  const keys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'])
  return { keys, pub: b64url(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))) }
}

/**
 * The key the two devices share once each has the other's public key: ECDH, then HKDF-SHA-256 salted with the
 * code's key and bound to both public keys. Holding the code's key without one of the private halves gives nothing.
 */
export async function sessionKey(
  codeKey: string,
  mine: CryptoKeyPair,
  theirPub: string,
  laptopPub: string,
  phonePub: string,
): Promise<string> {
  const their = await crypto.subtle.importKey(
    'raw',
    unb64url(theirPub),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: their }, mine.privateKey, 256)
  const ikm = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveBits'])
  const info = new TextEncoder().encode(`kannuki/pair/v2|${laptopPub}|${phonePub}`)
  const out = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: unb64url(codeKey), info },
    ikm,
    256,
  )
  return b64url(new Uint8Array(out))
}

/**
 * The six-digit number both screens show. It comes from the code's key and BOTH devices' public keys: the same
 * number on both screens means the laptop made its exchange with this phone and no other. (Six digits is what
 * Bluetooth pairing compares; with the commitment above, someone in the middle gets one blind try in a million per
 * hello.) A number, not words: this wallet's "words" are the 12 that restore it, and nothing else should look like them.
 */
export async function pairCode(codeKey: string, laptopPub: string, phonePub: string): Promise<string> {
  const h = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${codeKey}|${laptopPub}|${phonePub}`)),
  )
  const n = (((h[0] ?? 0) << 24) | ((h[1] ?? 0) << 16) | ((h[2] ?? 0) << 8) | (h[3] ?? 0)) >>> 0
  return String(n % 1_000_000).padStart(6, '0')
}

/** The real number among two made-up ones, in a random order: the laptop asks which one the phone shows. */
export function codeChoices(real: string): string[] {
  const made = () => {
    const r = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
    return String(r % 1_000_000).padStart(6, '0')
  }
  const all = [real]
  while (all.length < 3) {
    const d = made()
    if (!all.includes(d)) all.push(d)
  }
  // Fisher–Yates with the browser's own randomness.
  for (let i = all.length - 1; i > 0; i--) {
    const j = (crypto.getRandomValues(new Uint8Array(1))[0] ?? 0) % (i + 1)
    const a = all[i]
    const b = all[j]
    if (a !== undefined && b !== undefined) {
      all[i] = b
      all[j] = a
    }
  }
  return all
}

export class PairChannel {
  private keyPromise: Promise<CryptoKey>
  private source: EventSource | null = null
  private lastId = 0

  constructor(
    private readonly pairing: Pairing,
    private readonly me: 'laptop' | 'phone',
  ) {
    this.keyPromise = crypto.subtle.importKey('raw', unb64url(pairing.key), 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ])
  }

  /**
   * After the key exchange: everything from here on is sealed with the session key, and what the code's key can
   * open is no longer accepted (an offer under the code's key would be one anybody with the code could have sent).
   */
  rekey(key: string) {
    this.keyPromise = crypto.subtle.importKey('raw', unb64url(key), 'AES-GCM', false, ['encrypt', 'decrypt'])
  }

  async send(msg: PairMessage): Promise<void> {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        await this.keyPromise,
        new TextEncoder().encode(JSON.stringify(msg)),
      ),
    )
    const res = await fetch(`/api/pair/${this.pairing.channel}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ from: this.me, data: `${b64(iv)}.${b64(ct)}` }),
    })
    if (!res.ok) throw new Error('The phone line is busy. Try again in a moment.')
  }

  /** Messages from the other device, decrypted. Messages that don't decrypt (wrong key) are ignored. */
  listen(onMessage: (msg: PairMessage) => void, onState?: (open: boolean) => void): () => void {
    this.source?.close()
    const src = new EventSource(`/api/pair/${this.pairing.channel}?since=${this.lastId}`)
    this.source = src
    src.onopen = () => onState?.(true)
    src.onerror = () => onState?.(false)
    src.addEventListener('msg', async (ev) => {
      const e = ev as MessageEvent<string>
      this.lastId = Math.max(this.lastId, Number(e.lastEventId) || 0)
      const { from, data } = JSON.parse(e.data) as { from: string; data: string }
      if (from === this.me) return
      const [iv, ct] = data.split('.')
      try {
        const plain = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: unb64(iv ?? '') },
          await this.keyPromise,
          unb64(ct ?? ''),
        )
        onMessage(JSON.parse(new TextDecoder().decode(plain)) as PairMessage)
      } catch {
        // Not for us.
      }
    })
    return () => src.close()
  }
}
