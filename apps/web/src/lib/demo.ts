/** The videos on /demo, in tab order. A video shows once its YouTube id is set; /demo?v=<id> opens its tab. */
export interface DemoVideo {
  id: 'demo' | 'dare'
  tab: string
  blurb: string
  youtube: string | null
  /** Where its story continues on this site. */
  next: { label: string; href: '/rob-me' | '/start' | '/docs/judges' }
  /** The same video posted on X, if it was. */
  x?: string
}

export const DEMO_VIDEOS: DemoVideo[] = [
  {
    id: 'demo',
    tab: 'The demo',
    blurb: 'Robbing our own wallet with its 12 words, then the wallet around it.',
    youtube: 'j79M19SUClM',
    next: { label: 'Two minutes for judges', href: '/docs/judges' },
  },
  {
    id: 'dare',
    tab: 'The $100 dare',
    blurb: 'A mainnet wallet with $100 in QOR and its 12 words in public.',
    youtube: '44dYXojn4Yk',
    next: { label: 'Try to rob it', href: '/rob-me' },
    x: 'https://x.com/Chain_Oracle/status/2128249279080985004',
  },
]
