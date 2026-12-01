import { and, eq, gte } from 'drizzle-orm'
import { z } from 'zod'
import { db, hasDatabase } from '@/server/db/client'
import { robAttempts, robComments } from '@/server/db/schema'
import { ipHash, rateLimit } from '@/server/rate-limit'

const Body = z.object({
  attemptId: z.number().int().positive(),
  body: z.string().trim().min(1).max(280),
  /** Honeypot: people never see this field; bots fill it. */
  website: z.string().max(0).optional(),
})

/** A comment after an attempt: plain text, no names, one attempt of yours from the last hour required. */
export async function POST(request: Request): Promise<Response> {
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success || !hasDatabase()) return Response.json({ error: 'bad-comment' }, { status: 400 })
  const ip = ipHash(request)
  if (!rateLimit(`rob-comment:${ip}`, 5, 60 * 60 * 1000).ok)
    return Response.json({ error: 'rate-limited' }, { status: 429 })
  const database = await db()
  const mine = await database
    .select({ id: robAttempts.id })
    .from(robAttempts)
    .where(
      and(
        eq(robAttempts.id, parsed.data.attemptId),
        eq(robAttempts.ipHash, ip),
        gte(robAttempts.createdAt, new Date(Date.now() - 3600_000)),
      ),
    )
    .limit(1)
  if (!mine[0]) return Response.json({ error: 'try-first' }, { status: 403 })
  // Plain text only: control characters become spaces.
  const body = [...parsed.data.body]
    .map((ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? ' ' : ch))
    .join('')
  await database.insert(robComments).values({ attemptId: parsed.data.attemptId, body, ipHash: ip })
  return Response.json({ ok: true })
}
