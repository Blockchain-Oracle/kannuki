import { createMDX } from 'fumadocs-mdx/next'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The floating dev badge covers the app's own navigation in local screenshots.
  devIndicators: false,
  // Self-hosted on Coolify: a standalone server bundle for the Docker image.
  output: 'standalone',
  // Never write AGENTS.md (agent guidance lives outside the repo).
  agentRules: false,
  typedRoutes: true,
  // Every docs page also reads as Markdown at /docs/<page>.md (listed in /llms.txt).
  async rewrites() {
    return [
      { source: '/docs.md', destination: '/llms.mdx' },
      { source: '/docs/:path*.md', destination: '/llms.mdx/:path*' },
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // The wallet's approve screens must never be framed by another site (clickjacking an approval).
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Passkeys and the QR scanner need these; nothing else does.
          {
            key: 'Permissions-Policy',
            value:
              'camera=(self), microphone=(self), publickey-credentials-get=(self), publickey-credentials-create=(self)',
          },
        ],
      },
    ]
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

// MDX for the docs (content/docs), compiled by fumadocs-mdx.
export default createMDX()(nextConfig)
