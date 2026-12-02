import { CARD, CARD_ALT, renderShareCard } from './share-card'

export const alt = CARD_ALT
export const size = CARD
export const contentType = 'image/png'
export const dynamic = 'force-dynamic'

export default function Image() {
  return renderShareCard()
}
