'use client'

import { Notice } from '@/features/start/ui'
import { useProtection } from '@/lib/queries'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/**
 * QoreChain refuses every transaction from an account whose second key isn't registered yet (registering it is the
 * account's first transaction). Money screens ask this first and say so before the person fills anything in,
 * with the step that fixes it one tap away, instead of letting them reach a refusal at the end.
 */
export function useProtectFirst(): 'none' | 'other' | null {
  const { net, account, lookOnly } = useWallet()
  const p = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  if (lookOnly) return null
  return p.data === 'none' || p.data === 'other' ? p.data : null
}

export function ProtectFirst({ state }: { state: 'none' | 'other' }) {
  const sheets = useSheets()
  return (
    <Notice tone="warning">
      {state === 'none'
        ? 'This account isn’t protected yet, so QoreChain would refuse this. '
        : 'A different second key is registered for this account, so this wallet can’t sign for it. '}
      <button type="button" onClick={() => sheets.open('protect')} className="font-semibold underline">
        {state === 'none' ? 'Protect it first' : 'See what to do'}
      </button>
    </Notice>
  )
}
