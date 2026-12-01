'use client'

import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ProtectedBadge } from '@/components/wallet/protected-badge'
import { Notice } from '@/features/start/ui'
import { protectedAccount, shortAddress } from '@/lib/chain/account'
import { PasskeyError } from '@/lib/keys/passkey'
import { openSecrets, toHex } from '@/lib/keys/session'
import type { StoredAccount } from '@/lib/keys/store'
import { useProtection } from '@/lib/queries'
import { useWallet } from '@/lib/wallet/wallet-context'

function AccountRow({ a, active, onPick }: { a: StoredAccount; active: boolean; onPick: () => void }) {
  const { net } = useWallet()
  const p = useProtection(net, a.qor1, a.pqPublicKeyHex)
  return (
    <button
      type="button"
      onClick={onPick}
      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors ${active ? 'bg-surface' : 'hover:bg-hover'}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-sm font-semibold">
        {a.index + 1}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{a.name}</span>
        <span className="block font-mono text-xs text-muted-foreground">{shortAddress(a.qor1, 10, 6)}</span>
      </span>
      <ProtectedBadge protectedNow={p.data === 'protected'} compact />
      {active && <Check className="size-4" />}
    </button>
  )
}

/** Accounts in this wallet. New accounts use the same 12 words and the same backup code. */
export function AccountsSheet({ onClose }: { onClose: () => void }) {
  const { wallet, update } = useWallet()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!wallet) return null

  async function addAccount() {
    if (!wallet) return
    setBusy(true)
    setError(null)
    try {
      const secrets = await openSecrets(wallet)
      const index = Math.max(...wallet.accounts.map((a) => a.index)) + 1
      const acct = await protectedAccount(secrets, index)
      await update({
        accounts: [
          ...wallet.accounts,
          {
            index,
            name: `Account ${index + 1}`,
            qor1: acct.cosmos,
            evm: acct.evm,
            pqPublicKeyHex: toHex(acct.pqc.publicKey),
          },
        ],
        activeIndex: index,
      })
      onClose()
    } catch (e) {
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'Face ID was closed.'
          : 'Couldn’t add an account.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SheetHeader title="Accounts" onClose={onClose} />
      <div className="space-y-1 px-3 pb-8">
        {wallet.accounts.map((a) => (
          <AccountRow
            key={a.index}
            a={a}
            active={a.index === wallet.activeIndex}
            onPick={async () => {
              await update({ activeIndex: a.index })
              onClose()
            }}
          />
        ))}
        <button
          type="button"
          onClick={addAccount}
          disabled={busy}
          className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left font-semibold text-link hover:bg-hover disabled:opacity-50"
        >
          <span className="grid size-10 place-items-center rounded-xl bg-link-muted">
            <Plus className="size-5" />
          </span>
          Add account
        </button>
        <p className="px-3 pt-1 text-xs text-muted-foreground">
          New accounts use the same 12 words and the same backup code.
        </p>
        {error && (
          <div className="px-3 pt-3">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
      </div>
    </>
  )
}
