import 'server-only'
import { createHash } from 'node:crypto'
import { serverEnv } from './env'

/** A fixed-window counter per key, in memory (one web container sees every request). */
type Windows = Map<string, { start: number; count: number; windowMs: number }>
const g = globalThis as unknown as { __kannukiRate?: Windows }
if (!g.__kannukiRate) g.__kannukiRate = new Map()
const windows: Windows = g.__kannukiRate

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfterSeconds: number } {
  const now = Date.now()
  const current = windows.get(key)
  if (!current || now - current.start >= windowMs) {
    windows.set(key, { start: now, count: 1, windowMs })
    if (windows.size > 10_000)
      for (const [k, w] of windows) if (now - w.start >= w.windowMs) windows.delete(k)
    return { ok: true }
  }
  if (current.count >= limit)
    return { ok: false, retryAfterSeconds: Math.ceil((current.start + windowMs - now) / 1000) }
  current.count += 1
  return { ok: true }
}

/**
 * The visitor's address as Coolify's proxy sees it (IPv6 counted per /64). The LAST entry of X-Forwarded-For is the
 * one the proxy in front of this container appended from the connection itself; a visitor can type earlier entries
 * and, behind some proxies, X-Real-IP, so that header is only the fallback.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()
  const real = request.headers.get('x-real-ip')?.trim()
  const ip = forwarded || real || 'unknown'
  if (!ip.includes(':')) return ip
  return `${ip.split(':').slice(0, 4).join(':')}::/64`
}

/** IPs never reach the database in the clear. */
export function ipHash(request: Request): string {
  return createHash('sha256')
    .update(`${serverEnv().IP_HASH_SALT}|${clientIp(request)}`)
    .digest('hex')
    .slice(0, 32)
}
