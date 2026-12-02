'use client'

/**
 * Connected sites (in the extension): every site that was allowed to see this wallet's address, with a way to cut
 * each one off. A site can also disconnect itself; this is the person's own switch.
 */
import { ExternalLink, Globe, PlugZap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import type { ConnectedAccount } from '@/lib/connect/protocol'
import { SITE } from '@/lib/nav'

const KEY = 'kannuki:connected'

interface Storage {
  get(key: string): Promise<Record<string, unknown>>
  set(items: Record<string, unknown>): Promise<void>
}
/** The extension's own storage; `null` on the website, where there are no connections to show. */
const store = (): Storage | null =>
  (globalThis as unknown as { chrome?: { storage?: { local?: Storage } } }).chrome?.storage?.local ?? null

export function SitesSheet({ onClose }: { onClose: () => void }) {
  const [sites, setSites] = useState<Record<string, ConnectedAccount> | null>(null)

  useEffect(() => {
    const s = store()
    if (!s) return setSites({})
    s.get(KEY).then((all) => setSites((all[KEY] as Record<string, ConnectedAccount> | undefined) ?? {}))
  }, [])

  async function disconnect(origin: string) {
    const next = { ...(sites ?? {}) }
    delete next[origin]
    setSites(next)
    // The service worker sees this change and tells that site's open pages.
    await store()?.set({ [KEY]: next })
  }

  const origins = Object.keys(sites ?? {})
  return (
    <>
      <SheetHeader title="Connected sites" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {sites === null ? (
          <div className="h-[72px] animate-pulse rounded-2xl bg-surface" aria-busy="true" />
        ) : origins.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-surface">
              <PlugZap className="size-7" />
            </span>
            <p className="mt-5 text-[19px] font-semibold">No site is connected</p>
            <p className="mt-1 max-w-[280px] text-[15px] text-muted-foreground">
              When an app asks to use Kannuki and you say yes, it shows up here.
            </p>
            <a
              href={`${SITE}/connect`}
              target="_blank"
              rel="noreferrer"
              className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
            >
              Try it with our example <ExternalLink className="size-4" />
            </a>
          </div>
        ) : (
          <>
            <p className="text-[15px] text-muted-foreground">
              These sites can see your address and ask you to sign. None of them can sign anything itself.
            </p>
            <ul className="mt-4 space-y-2">
              {origins.map((origin) => (
                <li key={origin} className="flex items-center gap-3 rounded-2xl bg-surface p-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-background">
                    <Globe className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{origin.replace(/^https?:\/\//, '')}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      Sees {sites?.[origin]?.name ?? 'your account'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => disconnect(origin)}
                    className="h-9 shrink-0 rounded-full bg-background px-3.5 text-[13px] font-semibold transition-colors hover:bg-error-muted hover:text-error"
                  >
                    Disconnect
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  )
}
