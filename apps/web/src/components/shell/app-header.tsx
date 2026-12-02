'use client'

import { ChevronDown, ExternalLink, Menu, PanelRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { AddressChip } from '@/components/wallet/address-chip'
import { NetworkChip } from '@/components/wallet/network-chip'
import { ProtectedBadge } from '@/components/wallet/protected-badge'
import type { NetworkId } from '@/lib/chain/network'
import { useT } from '@/lib/i18n'
import {
  type ExtensionSurface,
  extensionSurface,
  openFullTab,
  openSidePanel,
  primeExtension,
} from '@/lib/nav'

/** The wallet header: which account, its address, whether it's protected, which network; search and the menu. */
export function AppHeader({
  accountName,
  qor1,
  evm,
  protectedNow,
  network,
  onAccounts,
  onNetwork,
  onAsk,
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
  /** Ask Kannuki (type or talk): the header's search slot, marked as ours. */
  onAsk?: () => void
  onMenu?: () => void
  menuBadge?: number
}) {
  const t = useT()
  // In the extension's popup and side panel: move this wallet to the side panel or a full tab.
  const [surface, setSurface] = useState<ExtensionSurface | null>(null)
  useEffect(() => {
    setSurface(extensionSurface())
    primeExtension()
  }, [])
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 px-4 pt-3 pb-3 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onAccounts}
            className="flex items-center gap-1 text-[17px] font-semibold"
          >
            <span className="truncate">{accountName}</span>
            <ChevronDown className="size-4 text-muted-foreground" />
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <NetworkChip network={network} onClick={onNetwork} />
          <button
            type="button"
            onClick={onAsk}
            aria-label="Ask Kannuki"
            title="Ask Kannuki (⌘K)"
            className="flex h-9 items-center gap-1.5 rounded-full border bg-surface pr-3 pl-2.5 hover:bg-surface-2 lg:mx-1 lg:gap-2 lg:pr-2 lg:pl-3"
          >
            <GateMark className="size-5" />
            <span className="text-sm font-medium lg:hidden">{t('header.askShort')}</span>
            <span className="hidden text-sm font-medium lg:inline">{t('header.ask')}</span>
            <kbd className="hidden rounded-md bg-background px-1.5 py-0.5 font-sans text-[11px] text-muted-foreground lg:inline">
              ⌘K
            </kbd>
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
      <div className="mt-1.5 flex items-center gap-1.5">
        <AddressChip qor1={qor1} evm={evm} short={surface !== null && surface !== 'tab'} />
        <ProtectedBadge protectedNow={protectedNow} />
        {surface && surface !== 'tab' && (
          <span className="ml-auto flex shrink-0 items-center">
            {surface === 'popup' && (
              <button
                type="button"
                onClick={() => openSidePanel()}
                aria-label="Open in the side panel"
                title="Keep Kannuki open beside the page"
                className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-surface hover:text-foreground"
              >
                <PanelRight className="size-[18px]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => openFullTab()}
              aria-label="Open in a full tab"
              title="Open Kannuki in a full tab"
              className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-surface hover:text-foreground"
            >
              <ExternalLink className="size-[18px]" />
            </button>
          </span>
        )}
      </div>
    </header>
  )
}
