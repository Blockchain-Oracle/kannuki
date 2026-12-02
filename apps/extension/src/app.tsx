import { ExternalLink, PanelRight, Pin, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { GateMark, Logo } from '@/components/brand/gate-mark'
import { Providers } from '@/components/providers'
import { WalletShell } from '@/components/shell/wallet-shell'
import { Activity } from '@/features/activity/activity'
import { Earn } from '@/features/earn/earn'
import { Home } from '@/features/home/home'
import { Security } from '@/features/security/security'
import { StartFlow } from '@/features/start/start-flow'
import { usePathname, useSearchParams } from '../shims/next-navigation'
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

/** The popup and side panel's own strip: move this wallet to the side panel or a full tab. */
function SurfaceBar({ on }: { on: Surface }) {
  const path = usePathname()
  const flowOpen = useSearchParams().has('sheet')
  // A flow takes the whole window; the strip belongs to the wallet's places.
  if (on === 'tab' || flowOpen || path.startsWith('/start')) return null
  return (
    <div className="flex h-9 shrink-0 items-center justify-between border-b bg-background px-3 text-xs text-muted-foreground">
      <Logo className="[&>span]:text-[13px] [&>svg]:size-4" />
      <span className="flex items-center gap-1">
        {on === 'popup' && (
          <button
            type="button"
            title="Keep Kannuki open beside the page"
            onClick={async () => {
              const win = await chrome.windows.getCurrent()
              if (win.id !== undefined) await chrome.sidePanel.open({ windowId: win.id })
              window.close()
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-medium hover:bg-surface hover:text-foreground"
          >
            <PanelRight className="size-3.5" /> Side panel
          </button>
        )}
        <button
          type="button"
          title="Open Kannuki in a full tab"
          onClick={() => openInTab(path)}
          className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-medium hover:bg-surface hover:text-foreground"
        >
          <ExternalLink className="size-3.5" /> Full tab
        </button>
      </span>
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
    <div className="fixed bottom-5 left-1/2 z-[90] flex w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-3xl bg-foreground py-3 pr-3 pl-5 text-sm text-background shadow-2xl">
      <Pin className="size-4 shrink-0" />
      <span className="flex-1">
        Pin Kannuki: click the puzzle piece in Chrome’s toolbar, then the pin beside Kannuki. After that it
        opens from the toolbar.
      </span>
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

export function App() {
  const on = surface()
  return (
    <Providers>
      <SurfaceBar on={on} />
      <div className="flex min-h-0 flex-1 flex-col">
        <Place on={on} />
      </div>
    </Providers>
  )
}
