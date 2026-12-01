'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type ReactNode, useEffect } from 'react'
import { Logo } from '@/components/brand/gate-mark'
import { VoicePill, VoiceProvider } from '@/features/voice/voice'
import { useProtection } from '@/lib/queries'
import { SheetProvider, useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'
import { AppHeader } from './app-header'
import { BottomTabs } from './bottom-tabs'
import { SheetHost } from './sheet-host'

function Frame({ children }: { children: ReactNode }) {
  const { account, network, net, wallet } = useWallet()
  const sheets = useSheets()
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  // ⌘K / Ctrl+K or "/" opens Ask Kannuki from anywhere in the wallet (not while typing in a field).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        sheets.open('command')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheets.open])
  if (!account) return null
  return (
    // An open panel (440 px, right) reserves its own space: the column re-centres in what's left and keeps a gutter,
    // so the expanded layout (logo, inset header, centred cards) holds while a panel is open.
    <div className={`transition-[padding] duration-200 lg:px-6 ${sheets.name ? 'lg:pr-[464px]' : ''}`}>
      <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col lg:max-w-[820px]">
        {/* Wide screens: the brand on top and a wide column, as the reference's expanded view (not its narrow panel). */}
        <Link href="/app" aria-label="Kannuki home" className="hidden justify-center pt-8 pb-5 lg:flex">
          <Logo size="lg" />
        </Link>
        <AppHeader
          accountName={account.name}
          qor1={account.qor1}
          evm={account.evm}
          protectedNow={protection.data === 'protected'}
          network={network}
          onAccounts={() => sheets.open('accounts')}
          onNetwork={() => sheets.open('network')}
          onMenu={() => sheets.open('menu')}
          onAsk={() => sheets.open('command')}
          menuBadge={wallet && !wallet.backupSavedAt ? 1 : undefined}
        />
        <main className="flex-1">{children}</main>
        <VoicePill />
        <BottomTabs />
        <SheetHost />
      </div>
    </div>
  )
}

/** The wallet's frame: header, the place, bottom tabs and the sheet host. No wallet in this browser → Start. */
export function WalletShell({ children }: { children: ReactNode }) {
  const { status } = useWallet()
  const router = useRouter()
  useEffect(() => {
    if (status === 'none') router.replace('/start')
  }, [status, router])
  if (status !== 'ready') {
    return (
      <div className="mx-auto w-full max-w-[480px] space-y-4 p-4" aria-busy="true">
        <div className="h-14 animate-pulse rounded-2xl bg-surface" />
        <div className="h-16 w-48 animate-pulse rounded-xl bg-surface" />
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      </div>
    )
  }
  return (
    <SheetProvider>
      <VoiceProvider>
        <Frame>{children}</Frame>
      </VoiceProvider>
    </SheetProvider>
  )
}
