'use client'

/**
 * One flow at a time, opened by name from anywhere (tiles, rows, cards, the command bar, the voice agent). The open
 * flow lives in the URL (`?sheet=receive&denom=…`), so the browser's back button closes it and a link can open one.
 * Next.js 16 syncs native pushState/replaceState with its router, so no router call is needed.
 */
import { usePathname } from 'next/navigation'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

export type SheetName =
  | 'receive'
  | 'add-funds'
  | 'accounts'
  | 'network'
  | 'asset'
  | 'backup'
  | 'protect'
  | 'qorex'
  | 'self-test'
  | 'send'
  | 'vault'
  | 'menu'
  | 'settings'
  | 'how'
  | 'support'
  | 'install'
  | 'contacts'
  | 'command'
  | 'lock'
  | 'reveal'
  | 'allowance'
  | 'swap'
  | 'scan'
  | 'stake'
  | 'phone'
  | 'notifications'
  | 'add-token'

const NAMES = new Set<string>([
  'receive',
  'add-funds',
  'accounts',
  'network',
  'asset',
  'backup',
  'protect',
  'qorex',
  'self-test',
  'send',
  'vault',
  'menu',
  'settings',
  'how',
  'support',
  'install',
  'contacts',
  'command',
  'lock',
  'reveal',
  'allowance',
  'swap',
  'scan',
  'stake',
  'phone',
  'notifications',
  'add-token',
])

/** Quick choices open as a small modal over the page; every other flow opens as a page in the wallet's column. */
export const MODAL_SHEETS = new Set<SheetName>(['network', 'add-funds', 'menu'])

interface SheetState {
  name: SheetName | null
  params: Record<string, string>
  open: (name: SheetName, params?: Record<string, string>) => void
  close: () => void
}

const Ctx = createContext<SheetState | null>(null)

function fromLocation(): { name: SheetName | null; params: Record<string, string> } {
  const q = new URLSearchParams(window.location.search)
  const sheet = q.get('sheet')
  if (!sheet || !NAMES.has(sheet)) return { name: null, params: {} }
  q.delete('sheet')
  return { name: sheet as SheetName, params: Object.fromEntries(q) }
}

export function SheetProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ name: SheetName | null; params: Record<string, string> }>({
    name: null,
    params: {},
  })
  /** Whether this session pushed the entry the open flow sits on (then closing goes back; otherwise it replaces). */
  const pushed = useRef(false)
  const pathname = usePathname()

  // A move to another place (a tab, router.push from a flow) carries no ?sheet, so the flow closes with it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read the URL whenever the place changes
  useEffect(() => {
    setState(fromLocation())
  }, [pathname])

  useEffect(() => {
    const onPop = () => {
      pushed.current = false
      setState(fromLocation())
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const open = useCallback((n: SheetName, p: Record<string, string> = {}) => {
    const url = `${window.location.pathname}?${new URLSearchParams({ sheet: n, ...p })}`
    const already = new URLSearchParams(window.location.search).has('sheet')
    if (already) window.history.replaceState(null, '', url)
    else {
      window.history.pushState(null, '', url)
      pushed.current = true
    }
    setState({ name: n, params: p })
  }, [])

  const close = useCallback(() => {
    if (!new URLSearchParams(window.location.search).has('sheet')) return setState({ name: null, params: {} })
    if (pushed.current) {
      pushed.current = false
      window.history.back()
    } else window.history.replaceState(null, '', window.location.pathname)
    setState({ name: null, params: {} })
  }, [])

  const value = useMemo(() => ({ name: state.name, params: state.params, open, close }), [state, open, close])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSheets(): SheetState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSheets outside SheetProvider')
  return v
}
