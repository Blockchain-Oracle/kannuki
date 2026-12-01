import { DocsLayout } from 'fumadocs-ui/layouts/notebook'
import { RootProvider } from 'fumadocs-ui/provider/next'
import { ArrowUpRight } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { source } from '@/lib/docs/source'

/** The docs: Fumadocs' Notebook layout in Kannuki's colours (the app's theme provider stays in charge). */
export default function DocsShell({ children }: { children: ReactNode }) {
  return (
    <RootProvider theme={{ enabled: false }}>
      <DocsLayout
        tree={source.getPageTree()}
        githubUrl="https://github.com/Blockchain-Oracle/kannuki"
        nav={{
          mode: 'top',
          url: '/docs',
          title: (
            <span className="inline-flex items-center gap-2 font-semibold">
              <GateMark className="size-5" /> Kannuki
              <span className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                Docs
              </span>
            </span>
          ),
        }}
        links={[
          { text: 'Try to rob me', url: '/rob-me', on: 'menu' },
          {
            type: 'custom',
            on: 'nav',
            children: (
              <Link
                href="/app"
                className="inline-flex h-9 items-center gap-1 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
              >
                Open wallet <ArrowUpRight className="size-4" />
              </Link>
            ),
          },
        ]}
      >
        {children}
      </DocsLayout>
    </RootProvider>
  )
}
