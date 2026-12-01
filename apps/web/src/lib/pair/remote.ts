'use client'

/**
 * This device's side of phone approval: turn "sign with key two" into a request to the paired phone and wait for its
 * answer (the person approves there with Face ID, after the phone shows what the transaction really says).
 */
import type { UnifiedAccount } from '@qorechain/sdk'
import type { PqcSignRequest, RemoteKeyAccount } from '../chain/split-sign'
import { b64, PairChannel, type Pairing, type PairMessage, unb64 } from './channel'

const WAIT_MS = 3 * 60_000

type Waiting = { what: string; cancel: () => void } | null
let waiting: Waiting = null
const listeners = new Set<(w: Waiting) => void>()
function setWaiting(w: Waiting) {
  waiting = w
  for (const l of listeners) l(w)
}

/** For the "Approve on your phone" banner. */
export function subscribePhoneWaiting(fn: (w: Waiting) => void): () => void {
  listeners.add(fn)
  fn(waiting)
  return () => listeners.delete(fn)
}

export class PhoneDeclined extends Error {
  constructor() {
    super('Declined on your phone. Nothing was sent.')
  }
}

function ask(
  pairing: Pairing,
  msg: Extract<PairMessage, { t: 'sign' | 'sign-raw' }>,
  what: string,
): Promise<Uint8Array> {
  const ch = new PairChannel(pairing, 'laptop')
  return new Promise<Uint8Array>((resolve, reject) => {
    let done = false
    const finish = (fn: () => void) => {
      if (done) return
      done = true
      clearTimeout(timer)
      stop()
      setWaiting(null)
      fn()
    }
    const stop = ch.listen((m) => {
      if (m.t === 'signed' && m.req === msg.req) finish(() => resolve(unb64(m.sig)))
      if (m.t === 'declined' && m.req === msg.req) finish(() => reject(new PhoneDeclined()))
    })
    const timer = setTimeout(
      () => finish(() => reject(new Error('Your phone didn’t answer in 3 minutes. Nothing was sent.'))),
      WAIT_MS,
    )
    setWaiting({ what, cancel: () => finish(() => reject(new PhoneDeclined())) })
    ch.send(msg).catch((e: unknown) => finish(() => reject(e)))
  })
}

/** An account whose key-two signatures come from the paired phone. */
export function withPhoneKey(keyOne: UnifiedAccount, pairing: Pairing, index: number): RemoteKeyAccount {
  const remote = (req: PqcSignRequest) =>
    ask(
      pairing,
      {
        t: 'sign',
        req: crypto.randomUUID(),
        index,
        qor1: keyOne.cosmos,
        chainId: req.chainId,
        version: req.version,
        b0: b64(req.b0),
        authInfo: b64(req.authInfo),
      },
      'a transaction',
    )
  return Object.assign(
    { ...keyOne },
    {
      remotePqc: remote,
      remoteRaw: (bytes: Uint8Array, what: string) => remoteRaw(pairing, index, keyOne.cosmos, bytes, what),
    },
  )
}

/** Key two signing a message that isn't a transaction (the savings vault's withdrawal authorisations). */
export function remoteRaw(
  pairing: Pairing,
  index: number,
  qor1: string,
  bytes: Uint8Array,
  what: string,
): Promise<Uint8Array> {
  return ask(pairing, { t: 'sign-raw', req: crypto.randomUUID(), index, qor1, bytes: b64(bytes), what }, what)
}
