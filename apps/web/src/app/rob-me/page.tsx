import type { Metadata } from 'next'
import { cache } from 'react'
import { RobMe, type Tab } from '@/features/robme/robme'
import { qorPrice } from '@/server/price'
import { robState } from '@/server/robme'

/** Read on every request: the dare starts, ends and is guarded from the database and the chain, never from a deploy. */
export const dynamic = 'force-dynamic'

const state = cache(() => robState(true))

export async function generateMetadata(): Promise<Metadata> {
  const [s, price] = await Promise.all([state(), qorPrice()])
  const m = s.mainnet
  let description =
    'A QoreChain wallet whose 12 words are public. Take the money if you can: QoreChain itself refuses the words alone.'
  if (m.phase === 'live' && m.balanceUqor) {
    const usd = price ? (Number(m.balanceUqor) / 1e6) * price.usd : null
    const end = new Date(m.endsAt).toUTCString().replace(':00 GMT', ' UTC')
    description = `Here are my 12 words. ${usd ? `$${Math.round(usd)} of QOR` : 'Real QOR'} on QoreChain mainnet, until ${end}. Take it if you can.`
  }
  return {
    title: 'Try to rob me',
    description,
    openGraph: { title: 'Try to rob me', description, url: '/rob-me' },
    twitter: { card: 'summary_large_image', title: 'Try to rob me', description },
  }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ net?: string }> }) {
  const [s, price, sp] = await Promise.all([state(), qorPrice(), searchParams])
  const tab: Tab =
    sp.net === 'testnet' || sp.net === 'mainnet' ? sp.net : s.mainnet.phase === 'soon' ? 'testnet' : 'mainnet'
  return <RobMe initial={s} initialTab={tab} initialUsd={price?.usd ?? null} />
}
