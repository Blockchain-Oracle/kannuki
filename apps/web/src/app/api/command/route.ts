/**
 * The command bar's server side: one typed (or spoken) request in, one intent out (server/command.ts). It never
 * approves anything; the person always reviews and approves on the wallet's own screens.
 */
import { z } from 'zod'
import { commandAvailable, readCommand } from '@/server/command'
import { ipHash, rateLimit } from '@/server/rate-limit'

const Body = z.object({
  text: z.string().trim().min(1).max(300),
  contacts: z.array(z.string().max(40)).max(50).default([]),
  tokens: z.array(z.string().max(12)).max(30).default([]),
})

/** Whether typed answers are on, so the sheet can say so before anyone types. */
export function GET(): Response {
  return Response.json({ available: commandAvailable() })
}

export async function POST(request: Request): Promise<Response> {
  if (!commandAvailable()) return Response.json({ error: 'ai-unavailable' }, { status: 503 })
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'bad-request' }, { status: 400 })
  if (!rateLimit(`cmd:${ipHash(request)}`, 30, 60 * 60 * 1000).ok)
    return Response.json({ error: 'rate-limited' }, { status: 429 })
  const { text, contacts, tokens } = parsed.data
  const result = await readCommand(text, contacts, tokens)
  if (result.ok) return Response.json(result.intent)
  return result.why === 'busy'
    ? Response.json({ error: 'busy' }, { status: 429 })
    : Response.json({ error: 'ai-unavailable' }, { status: 503 })
}
