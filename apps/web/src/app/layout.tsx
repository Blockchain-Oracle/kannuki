import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Inter } from 'next/font/google'
import { Providers } from '@/components/providers'
import './globals.css'

const inter = Inter({ variable: '--font-inter', subsets: ['latin'], display: 'swap' })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kannuki.xyz'

const TITLE = 'Kannuki — the QoreChain wallet a stolen seed phrase can’t empty'
const DESCRIPTION =
  'A post-quantum second key, locked behind your Face ID and never in your 12 words. QoreChain itself refuses the words alone.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: TITLE,
    template: '%s · Kannuki',
  },
  description: DESCRIPTION,
  applicationName: 'Kannuki',
  // The card a pasted link shows (Discord, Telegram, X): the landing hero, captured from production.
  openGraph: {
    type: 'website',
    siteName: 'Kannuki',
    title: TITLE,
    description: DESCRIPTION,
    url: SITE,
    images: [{ url: '/og.jpg', width: 1200, height: 675, alt: TITLE }],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/og.jpg'] },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f5f6' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0b0d' },
  ],
  viewportFit: 'cover',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${geistMono.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
