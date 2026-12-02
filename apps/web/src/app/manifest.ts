import type { MetadataRoute } from 'next'

/**
 * The web app manifest: lets a phone install Kannuki from the browser, and is what the Android app (a Trusted Web
 * Activity that opens kannuki.xyz/app in the phone's own browser engine, so the wallet and its passkeys are the same)
 * is generated from.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kannuki',
    short_name: 'Kannuki',
    description: 'The QoreChain wallet a stolen seed phrase can’t empty.',
    id: '/app',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0b0b0d',
    theme_color: '#0b0b0d',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
