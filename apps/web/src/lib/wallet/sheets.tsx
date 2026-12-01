'use client'

/** One sheet at a time, opened by name from anywhere in the wallet (tiles, rows, cards, the command bar). */
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react'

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

interface SheetState {
  name: SheetName | null
  params: Record<string, string>
  open: (name: SheetName, params?: Record<string, string>) => void
  close: () => void
}

const Ctx = createContext<SheetState | null>(null)

export function SheetProvider({ children }: { children: ReactNode }) {
  const [name, setName] = useState<SheetName | null>(null)
  const [params, setParams] = useState<Record<string, string>>({})
  const open = useCallback((n: SheetName, p: Record<string, string> = {}) => {
    setParams(p)
    setName(n)
  }, [])
  const close = useCallback(() => setName(null), [])
  const value = useMemo(() => ({ name, params, open, close }), [name, params, open, close])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSheets(): SheetState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSheets outside SheetProvider')
  return v
}
