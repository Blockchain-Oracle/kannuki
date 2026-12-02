import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

/**
 * Kannuki as a Chrome extension. The screens are the web app's own (apps/web/src, imported through `@`); this
 * package adds only the extension's pages, a router for them and the manifest.
 *
 * `key` is the public half of the extension's key. It pins the extension's ID (iolbidpiiedlnbfamknagghaoclogjmk)
 * for everyone who loads it, so the wallet's storage and passkey claims are the same on every machine.
 */
const PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAoP8VYe1HQOiehywV2ra6Ha70w/bur+Pz39vrS/UqBfO46tYtWU+DOMII2+wtfFpssNmCXRZ49m4Y7aI7ySIiakRQalPN7G+O+Qc38vLniNP6gbKt0yCICmgfrRTfl+CUDi8veKeVIXqXx2KcwXJnuU8beYbxNI5TUNBruQ4/DpXxWQu4ZPenZmWpe5oKt26d+9rkVZueIKoD+TgaBTRewVtZN9yXEWKYc35/cOB72RXkXGp2oyljvRXu06m0Ph+5/WE8mzmDrbEyPqm4wrjfKs95Yh6Ssfb1VsyKhtDih4uj/PmMvhxBrtalArVR8+IbTV3ATUwrOVWwakCC3kiJwwIDAQAB'

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  imports: false,
  alias: {
    'next/link': resolve('shims/next-link.tsx'),
    'next/navigation': resolve('shims/next-navigation.ts'),
  },
  hooks: {
    // WXT points `@` at its own source folder after reading user aliases, so set it once the config is resolved.
    'config:resolved': (wxt) => {
      wxt.config.alias['@'] = resolve('../web/src')
    },
  },
  vite: () => ({
    plugins: [tailwindcss()],
    resolve: { dedupe: ['react', 'react-dom'] },
  }),
  manifest: {
    name: 'Kannuki',
    description: 'The QoreChain wallet a stolen seed phrase can’t empty.',
    key: PUBLIC_KEY,
    // storage: which sites are connected, and a site's request while it waits for an answer.
    permissions: ['unlimitedStorage', 'sidePanel', 'storage'],
    // kannuki.xyz: the wallet's small server routes, and the passkey's home (one passkey for site and extension).
    host_permissions: ['https://kannuki.xyz/*'],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    action: { default_title: 'Kannuki' },
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
  },
})
