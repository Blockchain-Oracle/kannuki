'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, ExternalLink, Plus, Share, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { BrandMark } from '@/components/brand/brand-mark'
import { GateMark } from '@/components/brand/gate-mark'
import { SheetHeader } from '@/components/shell/sheet-header'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { shortAddress } from '@/lib/chain/account'
import { listContacts, removeContact, saveContact } from '@/lib/contacts'
import { parseRecipient } from '@/lib/recipients'
import { Lock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'

/** How it works: the two keys in one picture and four lines. */
export function HowSheet({ onClose }: { onClose: () => void }) {
  return (
    <>
      <SheetHeader title="How it works" onClose={onClose} />
      <div className="space-y-5 px-5 pb-8">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-3xl bg-surface p-4">
            <p className="text-sm text-muted-foreground">Key one</p>
            <p className="mt-1 font-semibold">Your 12 words</p>
            <p className="mt-2 text-xs text-muted-foreground">
              The classical key every wallet has. The one phishers ask for.
            </p>
          </div>
          <div className="rounded-3xl bg-success-muted p-4">
            <GateMark className="size-6 text-success" barClassName="fill-success" />
            <p className="mt-1 font-semibold">Key two</p>
            <p className="mt-2 text-xs">
              Made at random on your device, locked by your <Lock noun />. Never in your words.
            </p>
          </div>
        </div>
        <ol className="space-y-3 text-[15px]">
          <li>
            1. QoreChain checks two signatures on every transaction: a classical one and a post-quantum
            (ML-DSA-87) one.
          </li>
          <li>
            2. Most wallets make the second key from the 12 words, so whoever phishes the words has both.
          </li>
          <li>
            3. Kannuki makes it from 32 random bytes, sealed behind your passkey, with a paper backup code.
          </li>
          <li>4. With only your 12 words, the chain itself refuses: try it on the public wallet.</li>
        </ol>
      </div>
    </>
  )
}

/** Support: where people get help (public channels only). */
export function SupportSheet({ onClose }: { onClose: () => void }) {
  const links: { label: string; sub: string; href: string; mark: ReactNode }[] = [
    {
      label: 'QoreChain on Telegram',
      sub: 'Ask the community and the team',
      href: 'https://t.me/qorechain',
      mark: <BrandMark name="telegram" className="size-6" />,
    },
    {
      label: 'Kannuki on GitHub',
      sub: 'Source code and issues',
      href: 'https://github.com/Blockchain-Oracle/kannuki',
      mark: <BrandMark name="github" className="size-6" />,
    },
    {
      label: 'QoreChain docs',
      sub: 'How the chain itself works',
      href: 'https://docs.qorechain.io',
      mark: <NetworkLogo size={24} />,
    },
  ]
  return (
    <>
      <SheetHeader title="Support" onClose={onClose} />
      <div className="px-3 pb-8">
        {links.map((l) => (
          <a
            key={l.href}
            href={l.href}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3.5 rounded-2xl px-3 py-3 hover:bg-hover"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface">{l.mark}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{l.label}</span>
              <span className="block text-sm text-muted-foreground">{l.sub}</span>
            </span>
            <ExternalLink className="size-4 text-muted-foreground" />
          </a>
        ))}
      </div>
    </>
  )
}

/** Install: keeps the wallet's storage safe from eviction and opens it like an app. */
export function InstallSheet({ onClose }: { onClose: () => void }) {
  return (
    <>
      <SheetHeader title="Install on this device" onClose={onClose} />
      <div className="space-y-4 px-5 pb-8 text-[15px]">
        <p>
          Installed, Kannuki opens like an app and your browser keeps its storage, so your lock isn’t cleared
          after a week away.
        </p>
        <div className="rounded-3xl bg-surface p-4">
          <p className="font-semibold">iPhone (Safari)</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            Tap <Share className="size-4" /> Share, then “Add to Home Screen”.
          </p>
        </div>
        <div className="rounded-3xl bg-surface p-4">
          <p className="font-semibold">Android</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Kannuki has an Android app: the same wallet, full screen, with its own icon.
          </p>
          <a
            href="/docs/android"
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            <BrandMark name="android" className="size-4" /> Get the Android app
          </a>
        </div>
        <div className="rounded-3xl bg-surface p-4">
          <p className="font-semibold">Desktop (Chrome)</p>
          <p className="mt-1 text-sm text-muted-foreground">Open the browser menu, then “Install app”.</p>
        </div>
      </div>
    </>
  )
}

/** Contacts on this device. */
export function ContactsSheet({ onClose, address: scanned }: { onClose: () => void; address?: string }) {
  const qc = useQueryClient()
  const sheets = useSheets()
  const q = useQuery({ queryKey: ['contacts'], queryFn: listContacts })
  const [adding, setAdding] = useState(Boolean(scanned))
  const [name, setName] = useState('')
  const [address, setAddress] = useState(scanned ?? '')
  const parsed = parseRecipient(address)
  const target =
    parsed.ok === true
      ? parsed.recipient.kind === 'ibc'
        ? parsed.recipient.address
        : parsed.recipient.qor1
      : null
  const problem =
    address.trim() && parsed.ok === false
      ? parsed.reason
      : parsed.ok === 'handle'
        ? 'Save the @handle’s address instead.'
        : null
  return (
    <>
      <SheetHeader title="Contacts" onClose={onClose} />
      <div className="px-3 pb-8">
        {q.data && q.data.length === 0 && !adding && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            No contacts yet. Add one here, or tap “Save as contact” after a send.
          </p>
        )}
        {q.data?.map((c) => (
          <div key={c.address} className="flex items-center gap-1 rounded-2xl hover:bg-surface">
            <button
              type="button"
              onClick={() => sheets.open('send', { to: c.address })}
              className="flex flex-1 items-center gap-3 px-3 py-3 text-left"
              aria-label={`Send to ${c.name}`}
            >
              <span className="grid size-10 place-items-center rounded-full bg-surface-2 font-semibold">
                {c.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1">
                <span className="block font-semibold">{c.name}</span>
                <span className="block font-mono text-xs text-muted-foreground">
                  {shortAddress(c.address)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-link">
                Send <ArrowUpRight className="size-4" />
              </span>
            </button>
            <button
              type="button"
              aria-label={`Remove ${c.name}`}
              onClick={async () => {
                await removeContact(c.address)
                await qc.invalidateQueries({ queryKey: ['contacts'] })
              }}
              className="mr-2 grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-hover"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        {adding ? (
          <form
            className="mt-3 space-y-3 rounded-2xl bg-surface p-4"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!target || !name.trim()) return
              await saveContact({ name: name.trim().slice(0, 40), address: target })
              await qc.invalidateQueries({ queryKey: ['contacts'] })
              setName('')
              setAddress('')
              setAdding(false)
            }}
          >
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mama"
                aria-label="Contact name"
                autoComplete="off"
                className="mt-1 h-11 w-full rounded-xl bg-background px-3 outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">Address</span>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="qor1… or 0x…"
                aria-label="Contact address"
                aria-invalid={Boolean(problem)}
                spellCheck={false}
                autoComplete="off"
                className={`mt-1 h-11 w-full rounded-xl bg-background pr-16 pl-3 font-mono text-sm outline-none focus:ring-2 ${problem ? 'ring-2 ring-error' : 'focus:ring-ring'}`}
              />
            </label>
            {!address && (
              <div className="-mt-12 mr-2 ml-auto flex w-fit gap-1">
                <button
                  type="button"
                  onClick={async () =>
                    setAddress((await navigator.clipboard.readText().catch(() => '')).trim())
                  }
                  className="h-8 rounded-full bg-surface-2 px-3 text-xs font-semibold"
                >
                  Paste
                </button>
                <button
                  type="button"
                  onClick={() => sheets.open('scan', { for: 'contact' })}
                  className="h-8 rounded-full bg-surface-2 px-3 text-xs font-semibold"
                >
                  Scan
                </button>
              </div>
            )}
            {problem && <p className="text-sm text-error">{problem} Paste a qor1… or 0x… address.</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="h-11 flex-1 rounded-full border bg-background font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!target || !name.trim()}
                className="h-11 flex-1 rounded-full bg-primary font-semibold text-primary-foreground disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="mt-2 flex w-full items-center gap-3 rounded-2xl px-3 py-3 font-semibold text-link hover:bg-surface"
          >
            <span className="grid size-10 place-items-center rounded-full bg-surface-2">
              <Plus className="size-5" />
            </span>
            Add a contact
          </button>
        )}
      </div>
    </>
  )
}
