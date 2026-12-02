import { ExternalLink, Pin, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { Providers } from '@/components/providers'
import { WalletShell } from '@/components/shell/wallet-shell'
import { Activity } from '@/features/activity/activity'
import { Earn } from '@/features/earn/earn'
import { Home } from '@/features/home/home'
import { Security } from '@/features/security/security'
import { StartFlow } from '@/features/start/start-flow'
import { useWallet } from '@/lib/wallet/wallet-context'
import { usePathname, useSearchParams } from '../shims/next-navigation'
import { ApproveRequest } from './approve'
import { forgetWallet, mirrorAccount, mirrorNetwork } from './connect-store'
import { openInTab, type Surface, surface } from './routes'

/** Making a wallet creates a passkey, and Chrome only does that reliably in a real tab. */
function SetUpInTab() {
  useEffect(() => {
    openInTab('/start')
  }, [])
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <GateMark className="size-12" />
      <h1 className="font-display text-[26px] leading-tight">Set up Kannuki in a tab</h1>
      <p className="text-muted-foreground">
        Making your wallet needs a full tab for Face ID. It takes about ten seconds.
      </p>
      <button
        type="button"
        onClick={() => openInTab('/start')}
        className="mt-2 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
      >
        Open the setup tab <ExternalLink className="size-4" />
      </button>
    </div>
  )
}

const PIN_KEY = 'kannuki:pin-hint'

/** Shown once in the tab after setup: how to keep the wallet one click away. */
function PinHint() {
  const [show, setShow] = useState(false)
  useEffect(() => setShow(localStorage.getItem(PIN_KEY) !== 'done'), [])
  if (!show) return null
  return (
    <div className="fixed right-5 bottom-5 z-[90] flex w-[min(440px,calc(100vw-2rem))] items-center gap-3 rounded-3xl bg-foreground py-3 pr-3 pl-5 text-sm text-background shadow-2xl">
      <Pin className="size-4 shrink-0" />
      <span className="flex-1">Pin Kannuki: the puzzle piece in the toolbar, then the pin.</span>
      <button
        type="button"
        aria-label="Hide this tip"
        onClick={() => {
          localStorage.setItem(PIN_KEY, 'done')
          setShow(false)
        }}
        className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-background/15"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}

function Place({ on }: { on: Surface }) {
  const path = usePathname()
  const sheet = useSearchParams().get('sheet')
  // The camera can only ask for permission in a real tab, so scanning moves there.
  useEffect(() => {
    if (on !== 'tab' && sheet === 'scan') openInTab('/app?sheet=scan')
  }, [on, sheet])
  if (path.startsWith('/start')) return on === 'tab' ? <StartFlow /> : <SetUpInTab />
  const page =
    path === '/app/earn' ? (
      <Earn />
    ) : path === '/app/activity' ? (
      <Activity />
    ) : path === '/app/security' ? (
      <Security />
    ) : (
      <Home />
    )
  return (
    <>
      <WalletShell>{page}</WalletShell>
      {on === 'tab' && <PinHint />}
    </>
  )
}

/** Keeps the wallet's network where the service worker can read it, so sites get the live answer. */
function NetworkMirror() {
  const { network, status, account, lookOnly } = useWallet()
  useEffect(() => {
    if (status === 'ready') void mirrorNetwork(network)
  }, [network, status])
  const name = account?.name
  const qor1 = account?.qor1
  const evm = account?.evm
  const pqcPublicKey = account?.pqPublicKeyHex ?? ''
  useEffect(() => {
    if (status === 'ready' && !lookOnly && name && qor1 && evm)
      void mirrorAccount({ name, qor1, evm, pqcPublicKey })
    // Wallet data deleted: its sites go with it, and their open pages are told.
    if (status === 'none') void forgetWallet()
  }, [status, lookOnly, name, qor1, evm, pqcPublicKey])
  return null
}

export function App() {
  const on = surface()
  // A site's request opens its own small window: only the question, nothing else of the wallet.
  if (on === 'approve') {
    return (
      <Providers>
        <NetworkMirror />
        <ApproveRequest />
      </Providers>
    )
  }
  return (
    <Providers>
      <NetworkMirror />
      <div className="flex min-h-0 flex-1 flex-col">
        <Place on={on} />
      </div>
    </Providers>
  )
}
