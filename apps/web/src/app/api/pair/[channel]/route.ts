/**
 * One pairing's mailbox. GET streams its messages (server-sent events, replaying anything after Last-Event-ID or
 * ?since); POST adds a message. Everything in it is ciphertext only the two paired devices can read.
 */

import { hasRoom, listen, MAX_MESSAGE, post, since, validChannel } from '@/server/pair'
import { ipHash, rateLimit } from '@/server/rate-limit'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ channel: string }> },
): Promise<Response> {
  const { channel } = await params
  if (!validChannel(channel)) return new Response('bad channel', { status: 400 })
  if (!rateLimit(`pair-listen:${ipHash(request)}`, 600, 60 * 60 * 1000).ok || !hasRoom(channel))
    return new Response('busy', { status: 429 })
  const url = new URL(request.url)
  const after = Number(request.headers.get('last-event-id') ?? url.searchParams.get('since') ?? 0) || 0
  const enc = new TextEncoder()
  let stop: () => void = () => {}
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (e: { id: number; from: string; data: string }) =>
        controller.enqueue(
          enc.encode(`id: ${e.id}\nevent: msg\ndata: ${JSON.stringify({ from: e.from, data: e.data })}\n\n`),
        )
      for (const e of since(channel, after)) send(e)
      const off = listen(channel, send)
      const ping = setInterval(() => controller.enqueue(enc.encode(': ping\n\n')), 20_000)
      stop = () => {
        off()
        clearInterval(ping)
      }
      request.signal.addEventListener('abort', () => {
        stop()
        try {
          controller.close()
        } catch {
          // already closed
        }
      })
    },
    cancel() {
      stop()
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ channel: string }> },
): Promise<Response> {
  const { channel } = await params
  if (!validChannel(channel)) return Response.json({ error: 'bad channel' }, { status: 400 })
  if (!rateLimit(`pair:${ipHash(request)}`, 600, 60 * 60 * 1000).ok)
    return Response.json({ error: 'rate-limited' }, { status: 429 })
  const body = (await request.json().catch(() => null)) as { from?: string; data?: string } | null
  if (
    !body ||
    (body.from !== 'laptop' && body.from !== 'phone') ||
    typeof body.data !== 'string' ||
    body.data.length > MAX_MESSAGE
  )
    return Response.json({ error: 'bad message' }, { status: 400 })
  if (!hasRoom(channel)) return Response.json({ error: 'busy' }, { status: 429 })
  const e = post(channel, body.from, body.data)
  if (!e) return Response.json({ error: 'busy' }, { status: 429 })
  return Response.json({ id: e.id })
}
