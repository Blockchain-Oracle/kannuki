'use client'

import { Check, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice } from '@/features/start/ui'
import { deleteWallet } from '@/lib/keys/store'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Settings: appearance, and removing this wallet from this browser (two steps; the chain keeps the money). */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { theme, setTheme } = useTheme()
  const { wallet, setWallet } = useWallet()
  const router = useRouter()
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <SheetHeader title="Settings" onClose={onClose} />
      <div className="space-y-6 px-5 pb-8">
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Theme</h3>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(['system', 'dark', 'light'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`flex h-12 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold capitalize ${theme === t ? 'bg-primary text-primary-foreground' : 'bg-surface'}`}
              >
                {theme === t && <Check className="size-4" />} {t}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            This browser
          </h3>
          {!confirm ? (
            <button
              type="button"
              onClick={() => setConfirm(true)}
              className="mt-2 flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left text-error"
            >
              <Trash2 className="size-5" />
              <span className="font-semibold">Remove this wallet from this browser</span>
            </button>
          ) : (
            <div className="mt-2 space-y-3">
              <Notice tone="error">
                {wallet?.backupSavedAt
                  ? 'Your money stays on QoreChain. You’ll need your 12 words and backup code to open it again.'
                  : 'You haven’t saved your backup. Without your 12 words and backup code this wallet can’t be opened again.'}
              </Notice>
              <button
                type="button"
                onClick={async () => {
                  await deleteWallet()
                  setWallet(null)
                  onClose()
                  router.replace('/start')
                }}
                className="h-12 w-full rounded-full bg-error font-semibold text-white"
              >
                Remove it
              </button>
              <button
                type="button"
                onClick={() => setConfirm(false)}
                className="h-12 w-full rounded-full bg-surface font-semibold"
              >
                Keep it
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
