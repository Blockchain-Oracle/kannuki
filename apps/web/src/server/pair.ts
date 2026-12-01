import 'server-only'

/**
 * The phone-approval relay: a mailbox per pairing. It stores and forwards opaque ciphertext (the AES key lives only
 * in the pairing link's #fragment, which never reaches a server) and pushes new messages to listeners (SSE). Messages
 * live 15 minutes; a mailbox is made on first use, so a server restart only drops messages still in flight.
 */
export interface PairEvent {
  id: number
  from: 'laptop' | 'phone'
  data: string
  at: number
}

interface Mailbox {
  next: number
  events: PairEvent[]
  listeners: Set<(e: PairEvent) => void>
}

const TTL_MS = 15 * 60_000
const MAX_EVENTS = 200
/** Mailboxes alive at once; beyond this, new channels wait until idle ones are swept. */
export const MAX_BOXES = 5_000
const boxes = new Map<string, Mailbox>()

/** Drop mailboxes nobody listens to and that hold nothing fresh (Codex S15 review: no unbounded growth). */
function sweep() {
  const cutoff = Date.now() - TTL_MS
  for (const [k, b] of boxes) {
    b.events = b.events.filter((e) => e.at >= cutoff)
    if (b.listeners.size === 0 && b.events.length === 0) boxes.delete(k)
  }
}
setInterval(sweep, 60_000).unref?.()

/** Is there room for this channel (an existing one always has room)? */
export function hasRoom(channel: string): boolean {
  if (boxes.has(channel) || boxes.size < MAX_BOXES) return true
  sweep()
  return boxes.size < MAX_BOXES
}

function box(channel: string): Mailbox {
  let b = boxes.get(channel)
  if (!b) {
    b = { next: 1, events: [], listeners: new Set() }
    boxes.set(channel, b)
  }
  const cutoff = Date.now() - TTL_MS
  b.events = b.events.filter((e) => e.at >= cutoff).slice(-MAX_EVENTS)
  return b
}

export const validChannel = (c: string) => /^[A-Za-z0-9_-]{16,64}$/.test(c)

export function post(channel: string, from: PairEvent['from'], data: string): PairEvent {
  const b = box(channel)
  const e = { id: b.next++, from, data, at: Date.now() }
  b.events.push(e)
  for (const l of b.listeners) l(e)
  return e
}

export function since(channel: string, after: number): PairEvent[] {
  return boxes.get(channel)?.events.filter((e) => e.id > after) ?? []
}

export function listen(channel: string, fn: (e: PairEvent) => void): () => void {
  const b = box(channel)
  b.listeners.add(fn)
  return () => b.listeners.delete(fn)
}
