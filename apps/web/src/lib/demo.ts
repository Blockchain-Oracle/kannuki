/** The videos on /demo, in tab order. A video shows once its YouTube id is set; /demo?v=<id> opens its tab. */
export interface DemoVideo {
  id: 'demo' | 'dare'
  tab: string
  blurb: string
  youtube: string | null
  /** Where its story continues on this site. */
  next: { label: string; href: '/rob-me' | '/start' | '/docs/judges' }
  /** The same video posted elsewhere. */
  posts: { site: 'youtube' | 'x'; label: string; href: string }[]
}

export const DEMO_VIDEOS: DemoVideo[] = [
  {
    id: 'demo',
    tab: 'The demo',
    blurb:
      'Robbing our own wallet with its 12 words, refused by QoreChain three times, then how the lock works, a real send on QoreChain\'s explorer, the Chrome extension and the rest of the wallet.',
    youtube: 'j79M19SUClM',
    next: { label: 'Check it in two minutes', href: '/docs/judges' },
    posts: [{ site: 'youtube', label: 'YouTube', href: 'https://youtu.be/j79M19SUClM' }],
  },
  {
    id: 'dare',
    tab: 'The $100 dare',
    blurb:
      'A mainnet wallet with $100 in QOR and its 12 words posted in public. Break it, you keep it. Open until Sat 5 Dec, 19:50 UTC.',
    youtube: '44dYXojn4Yk',
    next: { label: 'Try to rob it', href: '/rob-me' },
    posts: [
      { site: 'youtube', label: 'YouTube', href: 'https://youtu.be/44dYXojn4Yk' },
      { site: 'x', label: 'The post on X', href: 'https://x.com/Chain_Oracle/status/2128249279080985004' },
    ],
  },
]
