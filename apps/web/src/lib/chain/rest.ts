/**
 * Calls to QoreChain's public endpoints with a timeout and fallback to the second node. Every chain read and every
 * broadcast in the wallet goes through here, so "the chain can't be reached" is decided in one place.
 */
import type { Network } from './network'

export class ChainUnreachableError extends Error {
  readonly condition = 'chain-unreachable' as const
  constructor(readonly path: string) {
    super(`QoreChain didn't answer (${path})`)
  }
}

export class ChainHttpError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: unknown,
  ) {
    super(`QoreChain answered HTTP ${status} for ${path}`)
  }
}

const DEFAULT_TIMEOUT_MS = 8000

async function tryEach<T>(
  bases: readonly string[],
  path: string,
  init: RequestInit,
  timeoutMs: number,
  parse: (res: Response) => Promise<T>,
): Promise<T> {
  let lastHttp: ChainHttpError | null = null
  for (const base of bases) {
    try {
      const res = await fetch(`${base}${path}`, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      })
      // 4xx is the chain's answer (not found, bad request, refused): the other node would say the same.
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        throw new ChainHttpError(res.status, path, await res.json().catch(() => null))
      }
      if (!res.ok) {
        lastHttp = new ChainHttpError(res.status, path, await res.json().catch(() => null))
        continue
      }
      return await parse(res)
    } catch (error) {
      if (error instanceof ChainHttpError && error.status < 500 && error.status !== 429) throw error
      // network error, timeout, 429 or 5xx: try the next node
    }
  }
  if (lastHttp) throw lastHttp
  throw new ChainUnreachableError(path)
}

/** GET a REST (LCD) path, e.g. `/cosmos/bank/v1beta1/balances/qor1…`. */
export function restGet<T>(net: Network, path: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  return tryEach(net.rest, path, { method: 'GET' }, timeoutMs, (r) => r.json() as Promise<T>)
}

/** GET that answers `null` when the chain says 404 (an account or tx that doesn't exist yet). */
export async function restGetOrNull<T>(
  net: Network,
  path: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T | null> {
  try {
    return await restGet<T>(net, path, timeoutMs)
  } catch (error) {
    if (error instanceof ChainHttpError && error.status === 404) return null
    throw error
  }
}

/** POST JSON to a REST path. */
export function restPost<T>(
  net: Network,
  path: string,
  body: unknown,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  return tryEach(
    net.rest,
    path,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    timeoutMs,
    (r) => r.json() as Promise<T>,
  )
}

/** One EVM JSON-RPC call. */
export async function evmRpc<T>(
  net: Network,
  method: string,
  params: unknown[],
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const body = await tryEach(
    net.evm,
    '',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    },
    timeoutMs,
    (r) => r.json() as Promise<{ result?: T; error?: { code: number; message: string } }>,
  )
  if (body.error) throw new ChainHttpError(400, method, body.error)
  return body.result as T
}
