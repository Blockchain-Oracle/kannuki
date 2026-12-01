import { connection } from 'next/server'

import { NETWORKS } from '@/lib/chain/network'

/** Readiness: 200 when the app runs. The chain's latest testnet height is reported but never fails the check. */
export async function GET(): Promise<Response> {
  await connection()
  let testnetHeight: string | null = null
  try {
    const res = await fetch(`${NETWORKS.testnet.rest[0]}/cosmos/base/tendermint/v1beta1/blocks/latest`, {
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    })
    if (res.ok) {
      const body = (await res.json()) as { block?: { header?: { height?: string } } }
      testnetHeight = body.block?.header?.height ?? null
    }
  } catch {
    testnetHeight = null
  }
  return Response.json({ ok: true, testnetHeight })
}
