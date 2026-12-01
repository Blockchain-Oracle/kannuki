import { normalizeHandle, verifyResolution } from '@qorechain/handles'

/**
 * Resolve a QoreX @handle (the registry doesn't allow browsers). The record is verified here against the registry
 * key QoreX pins; the device then pins the answer itself (trust on first use), as the Handles kit requires.
 */
const REGISTRY = 'https://cadkdpvbuztgqexpwoxkikmxya0vtcvd.lambda-url.us-east-1.on.aws'
const REGISTRY_KEY = '91098dc532956f330a92be5b2d8e6e82db7af896fa9f453c3387f8e28ca28bc3'

export async function GET(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get('name') ?? ''
  let handle: string
  try {
    handle = normalizeHandle(raw)
  } catch {
    return Response.json({ error: 'bad-handle' }, { status: 400 })
  }
  const res = await fetch(`${REGISTRY}/resolve/${encodeURIComponent(handle)}`, {
    signal: AbortSignal.timeout(5000),
    cache: 'no-store',
  }).catch(() => null)
  if (!res) return Response.json({ error: 'registry-unreachable' }, { status: 502 })
  const body = (await res.json().catch(() => ({}))) as { record?: Parameters<typeof verifyResolution>[0] }
  if (!body.record) return Response.json({ error: 'not-found' }, { status: 404 })
  const verdict = verifyResolution(body.record, REGISTRY_KEY)
  if (!verdict.ok) return Response.json({ error: 'not-verified' }, { status: 422 })
  return Response.json({ handle, qor1: body.record.qorAddress, ownerPubkeyHex: body.record.ownerPubkeyHex })
}
