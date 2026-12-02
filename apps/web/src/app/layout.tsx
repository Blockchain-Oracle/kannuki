import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Inter } from 'next/font/google'
import { Providers } from '@/components/providers'
import './globals.css'

const inter = Inter({ variable: '--font-inter', subsets: ['latin'], display: 'swap' })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kannuki.xyz'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: 'Kannuki — the QoreChain wallet a stolen seed phrase can’t empty',
    template: '%s · Kannuki',
  },
  description:
    'Your second key lives behind your Face ID, never in your 12 words. A phished seed phrase can’t move a coin: QoreChain itself refuses it.',
  applicationName: 'Kannuki',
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
