'use client'

/** Desktop top bar: Ask Kannuki as the search field, the network, and the account switcher. */
import { ChevronDown, Search } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { GateMark } from '@/components/brand/gate-mark'
import { NetworkChip } from '@/components/wallet/network-chip'
import { ProtectedBadge } from '@/components/wallet/protected-badge'
import { shortAddress } from '@/lib/chain/account'
import type { NetworkId } from '@/lib/chain/network'
import { useT } from '@/lib/i18n'

export function TopBar({
  accountName,
  qor1,
  protectedNow,
  network,
  onAccounts,
  onNetwork,
  onAsk,
}: {
  accountName: string
  qor1: string
  protectedNow: boolean
  network: NetworkId
  onAccounts: () => void
  onNetwork: () => void
  onAsk: () => void
}) {
  const t = useT()
  // On Home the protection card says it in full; the chip is for every other place.
  const path = usePathname()
  return (
    <header className="flex h-[72px] shrink-0 items-center gap-3 border-b px-6">
      <button
        type="button"
        onClick={onAsk}
        title="Ask Kannuki (⌘K)"
        className="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-full border bg-surface px-4 text-left text-muted-foreground transition-colors hover:bg-surface-2 xl:max-w-[460px]"
      >
        <Search className="size-4 shrink-0" />
        <span className="flex-1 truncate text-sm">{t('header.ask')}: “send 5 QOR to Mama”</span>
        <GateMark className="size-4 shrink-0" />
        <kbd className="shrink-0 rounded-md bg-background px-1.5 py-0.5 font-sans text-[11px]">⌘K</kbd>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {path !== '/app' && <ProtectedBadge protectedNow={protectedNow} />}
        <NetworkChip network={network} onClick={onNetwork} />
        <button
          type="button"
          onClick={onAccounts}
          className="flex h-11 items-center gap-2.5 rounded-full border bg-surface pr-3 pl-1.5 transition-colors hover:bg-surface-2"
        >
          <span className="grid size-8 place-items-center rounded-full bg-foreground text-sm font-bold text-background">
            {accountName.slice(0, 1).toUpperCase()}
          </span>
          <span className="text-left leading-tight">
            <span className="block text-sm font-semibold">{accountName}</span>
            <span className="block font-mono text-[11px] text-muted-foreground">
              {shortAddress(qor1, 6, 4)}
            </span>
          </span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </button>
      </div>
    </header>
  )
}
