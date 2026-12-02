'use client'

import { AccountsSheet } from '@/features/accounts/accounts-sheet'
import { AddTokenSheet } from '@/features/asset/add-token-sheet'
import { AssetSheet } from '@/features/asset/asset-sheet'
import { CommandSheet } from '@/features/command/command-sheet'
import { SitesSheet } from '@/features/connect/sites-sheet'
import { StakeSheet } from '@/features/earn/stake-sheet'
import { VaultSheet } from '@/features/earn/vault-sheet'
import { AddFundsSheet } from '@/features/home/add-funds-sheet'
import { QorexSheet } from '@/features/home/qorex-sheet'
import { ContactsSheet, HowSheet, InstallSheet, SupportSheet } from '@/features/menu/info-sheets'
import { MenuSheet } from '@/features/menu/menu-sheet'
import { SettingsSheet } from '@/features/menu/settings-sheet'
import { NetworkSheet } from '@/features/network/network-sheet'
import { NotificationsSheet } from '@/features/notifications/notices'
import { ReceiveSheet } from '@/features/receive/receive-sheet'
import { ScanSheet } from '@/features/scan/scan-sheet'
import { AllowanceSheet } from '@/features/security/allowance-sheet'
import { BackupSheet } from '@/features/security/backup-sheet'
import { LockSheet } from '@/features/security/lock-sheet'
import { PhoneSheet } from '@/features/security/phone-sheet'
import { ProtectSheet } from '@/features/security/protect-sheet'
import { RevealSheet } from '@/features/security/reveal-sheet'
import { SelfTestSheet } from '@/features/security/self-test-sheet'
import { SendSheet } from '@/features/send/send-sheet'
import { SwapSheet } from '@/features/swap/swap-sheet'
import { leaveTo } from '@/lib/nav'
import { MODAL_SHEETS, type SheetName, useSheets } from '@/lib/wallet/sheets'
import { LOOK_KEY, useWallet } from '@/lib/wallet/wallet-context'
import { ResponsiveSheet } from './responsive-sheet'
import { PageContext, SheetHeader } from './sheet-header'

const TITLES: Record<string, string> = {
  receive: 'Receive',
  'add-funds': 'Add funds',
  accounts: 'Accounts',
  network: 'Network',
  asset: 'Asset',
  backup: 'Save your backup',
  protect: 'Protect this account',
  qorex: 'Bring funds from QoreX',
  'self-test': 'Test your protection',
  send: 'Send',
  vault: 'Savings vault',
  menu: 'Menu',
  settings: 'Settings',
  how: 'How it works',
  support: 'Support',
  install: 'Install',
  contacts: 'Contacts',
  command: 'Ask Kannuki',
  lock: 'Change lock',
  reveal: 'Your 12 words',
  allowance: 'Daily allowance',
  swap: 'Swap',
  scan: 'Scan to pay',
  stake: 'Stake',
  phone: 'Phone approval',
  notifications: 'Notifications',
  'add-token': 'Add a token',
  sites: 'Connected sites',
}

/**
 * In "Look around", flows about this wallet's own secrets and ownership explain how to get a wallet instead. Every
 * other flow can be explored up to its review; the signature itself is refused with the reason.
 */
const SIGNING = new Set<SheetName>([
  'backup',
  'reveal',
  'lock',
  'phone',
  'protect',
  'self-test',
  'accounts',
  'qorex',
  'add-funds',
  'allowance',
])

function LookOnly({ close }: { close: () => void }) {
  return (
    <>
      <SheetHeader title="Make your own wallet" onClose={close} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <p className="text-[17px]">
          You’re looking around our public wallet. Its 12 words are published, so nothing here can be signed
          from your browser, and the chain would refuse it anyway.
        </p>
        <p className="mt-3 text-muted-foreground">
          Make your own in one tap, with free test QOR, to do this.
        </p>
        <div className="mt-auto space-y-3 pt-8">
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem(LOOK_KEY)
              leaveTo('/start')
            }}
            className="flex h-14 w-full items-center justify-center rounded-full bg-primary text-[17px] font-semibold text-primary-foreground"
          >
            Make my own wallet
          </button>
          <a
            href="/rob-me"
            className="flex h-14 w-full items-center justify-center rounded-full bg-surface text-[17px] font-semibold"
          >
            Try to rob this one
          </a>
        </div>
      </div>
    </>
  )
}

function Content({
  name,
  params,
  close,
}: {
  name: SheetName
  params: Record<string, string>
  close: () => void
}) {
  const { lookOnly } = useWallet()
  if (lookOnly && SIGNING.has(name)) return <LookOnly close={close} />
  switch (name) {
    case 'receive':
      return <ReceiveSheet onClose={close} />
    case 'add-funds':
      return <AddFundsSheet onClose={close} />
    case 'accounts':
      return <AccountsSheet onClose={close} />
    case 'network':
      return <NetworkSheet onClose={close} />
    case 'asset':
      return <AssetSheet denom={params.denom ?? 'uqor'} onClose={close} />
    case 'backup':
      return <BackupSheet onClose={close} />
    case 'protect':
      return <ProtectSheet onClose={close} />
    case 'qorex':
      return <QorexSheet onClose={close} />
    case 'self-test':
      return <SelfTestSheet onClose={close} />
    case 'send':
      return (
        <SendSheet
          denom={params.denom}
          to={params.to}
          amount={params.amount}
          network={params.net}
          onClose={close}
        />
      )
    case 'vault':
      return <VaultSheet onClose={close} />
    case 'menu':
      return <MenuSheet onClose={close} />
    case 'settings':
      return <SettingsSheet onClose={close} />
    case 'how':
      return <HowSheet onClose={close} />
    case 'support':
      return <SupportSheet onClose={close} />
    case 'install':
      return <InstallSheet onClose={close} />
    case 'sites':
      return <SitesSheet onClose={close} />
    case 'contacts':
      return <ContactsSheet address={params.address} onClose={close} />
    case 'command':
      return <CommandSheet onClose={close} />
    case 'lock':
      return <LockSheet onClose={close} />
    case 'reveal':
      return <RevealSheet onClose={close} />
    case 'allowance':
      return <AllowanceSheet onClose={close} />
    case 'swap':
      return <SwapSheet from={params.from} to={params.to} amount={params.amount} onClose={close} />
    case 'scan':
      return <ScanSheet forContact={params.for === 'contact'} onClose={close} />
    case 'notifications':
      return <NotificationsSheet onClose={close} />
    case 'add-token':
      return <AddTokenSheet onClose={close} />
    case 'phone':
      return <PhoneSheet onClose={close} />
    case 'stake':
      return (
        <StakeSheet
          mode={params.mode as 'stake' | 'unstake' | 'move' | 'manage' | undefined}
          validator={params.validator}
          onClose={close}
        />
      )
  }
}

/** The open flow as a page in the wallet's column (the reference pushes a page with its own header). */
export function SheetPage() {
  const { name, params, close } = useSheets()
  if (!name || MODAL_SHEETS.has(name)) return null
  return (
    <section aria-label={TITLES[name]} className="flex flex-1 flex-col">
      <PageContext.Provider value={true}>
        <Content key={name} name={name} params={params} close={close} />
      </PageContext.Provider>
    </section>
  )
}

/** On desktop only the network choice is a small modal; everything else opens in the right panel. */
export const DESKTOP_MODAL = new Set<SheetName>(['network'])

/**
 * Desktop: the open flow in a panel pinned to the right edge of the main card, over a scrim; the page stays visible
 * behind it. The scrim, the cross and Escape close it.
 */
export function SheetPanel() {
  const { name, params, close } = useSheets()
  if (!name || DESKTOP_MODAL.has(name)) return null
  return (
    <>
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="absolute inset-0 z-20 cursor-default bg-overlay"
      />
      <aside
        aria-label={TITLES[name]}
        className="absolute inset-y-0 right-0 z-30 flex w-[440px] max-w-full flex-col overflow-y-auto rounded-l-[28px] border-l bg-background shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-right-8 motion-safe:duration-200"
      >
        <Content key={name} name={name} params={params} close={close} />
      </aside>
    </>
  )
}

/** Quick choices as a small modal: network, add funds and the menu on a phone; only the network on desktop. */
export function SheetModal({ desktop = false }: { desktop?: boolean }) {
  const { name, params, close } = useSheets()
  const modal = name !== null && (desktop ? DESKTOP_MODAL.has(name) : MODAL_SHEETS.has(name))
  return (
    <ResponsiveSheet open={modal} onOpenChange={(o) => !o && close()} title={name ? TITLES[name] : 'Sheet'}>
      {modal && name && <Content name={name} params={params} close={close} />}
    </ResponsiveSheet>
  )
}
