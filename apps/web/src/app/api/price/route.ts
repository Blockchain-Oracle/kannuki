import { qorPrice } from '@/server/price'

/** QOR's market price for the client (see server/price.ts). Test tokens have no market price and are shown as "—". */
export async function GET(): Promise<Response> {
  return Response.json({ qor: await qorPrice() }, { headers: { 'cache-control': 'public, max-age=15' } })
}
