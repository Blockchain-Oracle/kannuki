'use client'

/**
 * The encrypted line between the laptop and the paired phone. The pairing link carries a random channel id and a
 * random AES-256 key in its #fragment (never sent to a server); every message is AES-GCM ciphertext through
 * /api/pair/{channel}. Both screens show four words from the key, so the person can see it's their own phone.
 */
import type { SignBytesVersion } from '@qorechain/sdk'

export type PairMessage =
  | { t: 'hello' }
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

const WORDS = [
  'amber',
  'anchor',
  'apple',
  'arrow',
  'badge',
  'bamboo',
  'basil',
  'beacon',
  'birch',
  'bison',
  'blossom',
  'breeze',
  'cactus',
  'canyon',
  'cedar',
  'cherry',
  'cobalt',
  'comet',
  'coral',
  'cotton',
  'crystal',
  'dahlia',
  'delta',
  'desert',
  'dolphin',
  'ember',
  'falcon',
  'fern',
  'fig',
  'flint',
  'forest',
  'garnet',
  'ginger',
  'glacier',
  'harbor',
  'hazel',
  'heron',
  'indigo',
  'island',
  'ivory',
  'jasmine',
  'juniper',
  'kiwi',
  'lagoon',
  'lemon',
  'lilac',
  'lotus',
  'maple',
  'meadow',
  'mango',
  'nectar',
  'olive',
  'onyx',
  'orchid',
  'pebble',
  'pepper',
  'pine',
  'quartz',
  'raven',
  'river',
  'saffron',
  'sparrow',
  'tiger',
  'willow',
] as const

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

/** Four words both screens show: the same on both means the same key, so the same pairing. */
export async function pairWords(key: string): Promise<string[]> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', unb64url(key)))
  return [0, 1, 2, 3].map((i) => WORDS[(h[i] ?? 0) % WORDS.length] ?? 'amber')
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
