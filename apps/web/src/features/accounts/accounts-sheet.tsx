'use client'

import { useQuery } from '@tanstack/react-query'
import { Check, Copy, ExternalLink, MoreVertical, Plus } from 'lucide-react'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ProtectedBadge } from '@/components/wallet/protected-badge'
import { Notice } from '@/features/start/ui'
import { protectedAccount, shortAddress } from '@/lib/chain/account'
import { PasskeyError } from '@/lib/keys/passkey'
import { openSecrets, toHex, usedOnChain } from '@/lib/keys/session'
import type { StoredAccount } from '@/lib/keys/store'
import { useProtection } from '@/lib/queries'
import { useWallet } from '@/lib/wallet/wallet-context'

function CopyLine({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <button
        type="button"
        onClick={async () => {
          const ok = await navigator.clipboard
            ?.writeText(value)
            .then(() => true)
            .catch(() => false)
          setCopied(ok)
          setTimeout(() => setCopied(false), 1500)
        }}
        className="inline-flex items-center gap-1.5 font-mono text-xs hover:text-link"
      >
        {shortAddress(value, 10, 8)}
        {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  )
}

function AccountRow({
  a,
  active,
  removable,
  onPick,
  onRename,
  onRemove,
}: {
  a: StoredAccount
  active: boolean
  removable: boolean
  onPick: () => void
  onRename: (name: string) => Promise<void>
  onRemove: () => Promise<void>
}) {
  const { net } = useWallet()
  const p = useProtection(net, a.qor1, a.pqPublicKeyHex)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(a.name)
  const [confirm, setConfirm] = useState(false)
  // Only an account that has never touched QoreChain (either network) can leave the list. One that has is kept, so a
  // lock change always moves it; "couldn't check" counts as used.
  const used = useQuery({
    queryKey: ['account-used', a.qor1],
    queryFn: () => usedOnChain(a.qor1).catch(() => true),
    enabled: open && removable,
    staleTime: 30_000,
  })
  return (
    <div className={`rounded-2xl ${active || open ? 'bg-surface' : ''}`}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onPick}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-hover"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-sm font-semibold">
            {a.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{a.name}</span>
            <span className="block font-mono text-xs text-muted-foreground">{shortAddress(a.qor1)}</span>
          </span>
          <ProtectedBadge protectedNow={p.data === 'protected'} compact />
          {active && <Check className="size-4" />}
        </button>
        <button
          type="button"
          aria-label={`Details for ${a.name}`}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="mr-1 grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-hover hover:text-foreground"
        >
          <MoreVertical className="size-4" />
        </button>
      </div>
      {open && (
        <div className="space-y-3 border-t px-4 pt-3 pb-4">
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              const next = name.trim().slice(0, 24)
              if (next && next !== a.name) await onRename(next)
            }}
          >
            <label className="flex-1">
              <span className="sr-only">Account name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                className="h-10 w-full rounded-xl bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <button
              type="submit"
              disabled={!name.trim() || name.trim() === a.name}
              className="h-10 rounded-full bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-40"
            >
              Rename
            </button>
          </form>
          <CopyLine label="QoreChain" value={a.qor1} />
          <CopyLine label="EVM (same account)" value={a.evm} />
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Second key</span>
            <span className="font-mono text-xs" title="Fingerprint of this account's ML-DSA-87 public key">
              ML-DSA-87 · {a.pqPublicKeyHex.slice(0, 8)}…{a.pqPublicKeyHex.slice(-6)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">On chain</span>
            <a
              href={net.explorerAddress(a.qor1)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-link"
            >
              Explorer <ExternalLink className="size-3.5" />
            </a>
          </div>
          {removable && used.data === true && (
            <p className="text-xs text-muted-foreground">
              This account has been used on QoreChain, so it stays in this list: that way a lock change always
              reaches it.
            </p>
          )}
          {removable &&
            used.data === false &&
            (confirm ? (
              <div className="space-y-2">
                <Notice tone="warning">
                  This only takes {a.name} off this list. It has never been used, and “Add account” brings it
                  back with the same address.
                </Notice>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirm(false)}
                    className="h-10 flex-1 rounded-full border bg-background text-sm font-semibold"
                  >
                    Keep
                  </button>
                  <button
                    type="button"
                    onClick={onRemove}
                    className="h-10 flex-1 rounded-full bg-error text-sm font-semibold text-white"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirm(true)}
                className="text-sm font-semibold text-error"
              >
                Remove from this list
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

/** Accounts in this wallet. New accounts use the same 12 words and the same backup code. */
export function AccountsSheet({ onClose }: { onClose: () => void }) {
  const { wallet, update } = useWallet()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!wallet) return null
  const last = Math.max(...wallet.accounts.map((a) => a.index))

  async function addAccount() {
    if (!wallet) return
    // A new account's key two is derived from the backup code, which this device doesn't hold while it's on the phone.
    if (wallet.phone) {
      setError(
        'Your second key is on your phone. Move it back to this device to add an account, then pair again.',
      )
      return
    }
    setBusy(true)
    setError(null)
    try {
      const secrets = await openSecrets(wallet)
      const index = last + 1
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
          ? 'The prompt was closed.'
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
            // Only the newest account can leave the list, so "Add account" always recreates the same address.
            removable={wallet.accounts.length > 1 && a.index === last}
            onPick={async () => {
              await update({ activeIndex: a.index })
              onClose()
            }}
            onRename={(name) =>
              update({ accounts: wallet.accounts.map((x) => (x.index === a.index ? { ...x, name } : x)) })
            }
            onRemove={async () => {
              const rest = wallet.accounts.filter((x) => x.index !== a.index)
              await update({
                accounts: rest,
                activeIndex: wallet.activeIndex === a.index ? (rest[0]?.index ?? 0) : wallet.activeIndex,
              })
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
