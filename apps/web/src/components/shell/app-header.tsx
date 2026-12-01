'use client'

import { ChevronDown, Menu, Search } from 'lucide-react'
import { AddressChip } from '@/components/wallet/address-chip'
import { NetworkChip } from '@/components/wallet/network-chip'
import { ProtectedBadge } from '@/components/wallet/protected-badge'
import type { NetworkId } from '@/lib/chain/network'

/** The wallet header: which account, its address, whether it's protected, which network; search and the menu. */
export function AppHeader({
  accountName,
  qor1,
  evm,
  protectedNow,
  network,
  onAccounts,
  onNetwork,
  onSearch,
  onMenu,
  menuBadge,
}: {
  accountName: string
  qor1: string
  evm: string
  protectedNow: boolean
  network: NetworkId
  onAccounts?: () => void
  onNetwork?: () => void
  onSearch?: () => void
  onMenu?: () => void
  menuBadge?: number
}) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 px-4 pt-3 pb-3 backdrop-blur">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onAccounts}
            className="flex items-center gap-1 text-[17px] font-semibold"
          >
            <span className="truncate">{accountName}</span>
            <ChevronDown className="size-4 text-muted-foreground" />
          </button>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <AddressChip qor1={qor1} evm={evm} />
            <ProtectedBadge protectedNow={protectedNow} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <NetworkChip network={network} onClick={onNetwork} />
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search or ask"
            className="grid size-10 place-items-center rounded-full hover:bg-surface"
          >
            <Search className="size-5" />
          </button>
          <button
            type="button"
            onClick={onMenu}
            aria-label="Menu"
            className="relative grid size-10 place-items-center rounded-full hover:bg-surface"
          >
            <Menu className="size-5" />
            {menuBadge ? (
              <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-error px-1 text-[10px] font-bold text-white">
                {menuBadge}
              </span>
            ) : null}
          </button>
        </div>
      </div>
    </header>
  )
}
