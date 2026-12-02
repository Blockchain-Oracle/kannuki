import { CARD, CARD_ALT, renderShareCard } from './share-card'

/** Its own file so X's card on /rob-me is the dare, not the site-wide picture the layout names. */
export const alt = CARD_ALT
export const size = CARD
export const contentType = 'image/png'
export const dynamic = 'force-dynamic'

export default function Image() {
  return renderShareCard()
}
