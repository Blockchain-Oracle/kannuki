'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type ReactNode, useEffect, useRef } from 'react'
import { useNotices } from '@/features/notifications/notices'
import { VoicePill, VoiceProvider } from '@/features/voice/voice'
import { leaveTo } from '@/lib/nav'
import { useProtection } from '@/lib/queries'
import { useIsDesktop } from '@/lib/use-desktop'
import { MODAL_SHEETS, SheetProvider, useSheets } from '@/lib/wallet/sheets'
import { LOOK_KEY, useWallet } from '@/lib/wallet/wallet-context'
import { AppHeader } from './app-header'
import { BottomTabs } from './bottom-tabs'
import { LockGate } from './lock-gate'
import { PhoneBanner } from './phone-banner'
import { DESKTOP_MODAL, SheetModal, SheetPage, SheetPanel } from './sheet-host'
import { Sidebar } from './sidebar'
import { TopBar } from './top-bar'

function Frame({ children }: { children: ReactNode }) {
  const { account, network, net, lookOnly } = useWallet()
  const sheets = useSheets()
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  const notices = useNotices()
  const desktop = useIsDesktop()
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

  const page = !desktop && sheets.name !== null && !MODAL_SHEETS.has(sheets.name)
  const flowOpen = sheets.name !== null && !(desktop ? DESKTOP_MODAL : MODAL_SHEETS).has(sheets.name)
  // A flow opens at the top of the page; closing it returns to where you were on the place underneath.
  const savedScroll = useRef(0)
  useEffect(() => {
    if (page) window.scrollTo(0, 0)
    else window.scrollTo(0, savedScroll.current)
  }, [page])
  useEffect(() => {
    if (!flowOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) sheets.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flowOpen, sheets.close])
  useEffect(() => {
    if (page) return
    const onScroll = () => {
      savedScroll.current = window.scrollY
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [page])
  if (!account) return null
  const lookBanner = lookOnly && (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-link/15 px-4 py-2.5 text-sm lg:px-6">
      <span>
        <span className="font-semibold">Our public wallet.</span> Its 12 words are published; look around.
      </span>
      <span className="flex gap-2">
        <Link href="/rob-me" className="rounded-full bg-background px-3 py-1.5 font-semibold">
          Try to rob it
        </Link>
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem(LOOK_KEY)
            leaveTo('/start')
          }}
          className="rounded-full bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
        >
          Make my own
        </button>
      </span>
    </div>
  )
  if (desktop) {
    // Desktop: indigo frame, sidebar, a main card with its top bar, and flows in a panel on the right.
    const panel = sheets.name !== null && !DESKTOP_MODAL.has(sheets.name)
    return (
      <div className="flex h-dvh gap-4 bg-frame bg-[image:var(--frame-glow)] p-4">
        <Sidebar qor1={account.qor1} protectedNow={protection.data === 'protected'} unseen={notices.unseen} />
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] bg-background">
          {lookBanner}
          <TopBar
            accountName={account.name}
            qor1={account.qor1}
            protectedNow={protection.data === 'protected'}
            network={network}
            onAccounts={() => sheets.open('accounts')}
            onNetwork={() => sheets.open('network')}
            onAsk={() => sheets.open('command')}
          />
          <main className="min-h-0 flex-1 overflow-y-auto" inert={panel}>
            <div className="mx-auto w-full max-w-[1180px]">{children}</div>
          </main>
          <SheetPanel />
          <VoicePill desktop beside={panel} />
        </div>
        <PhoneBanner />
        <SheetModal desktop />
      </div>
    )
  }
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
      {lookBanner}
      {page ? (
        // A flow, as the reference pushes it: its own header (back, centred title, close), no tabs underneath.
        <main className="flex flex-1 flex-col">
          <SheetPage />
        </main>
      ) : (
        <>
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
            menuBadge={notices.unseen || undefined}
          />
          <main className="flex-1">{children}</main>
        </>
      )}
      <VoicePill />
      <PhoneBanner />
      {!page && <BottomTabs />}
      <SheetModal />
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
    <LockGate>
      <SheetProvider>
        <VoiceProvider>
          <Frame>{children}</Frame>
        </VoiceProvider>
      </SheetProvider>
    </LockGate>
  )
}
