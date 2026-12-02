'use client'

/**
 * Reveal the 12 words. Face ID first; the words exist in the page only while shown, and are dropped when hidden or
 * when the page closes. Copy clears the clipboard after a minute, but only if it still holds the words (never wipes
 * something newer). The words alone can't move a protected account, but they're half of a restore, so the page says
 * where they belong.
 */
import { Copy, Eye, EyeOff, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { PasskeyError } from '@/lib/keys/passkey'
import { openSecrets } from '@/lib/keys/session'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'

const CLEAR_AFTER_MS = 60_000

export function RevealSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { wallet } = useWallet()
  const [words, setWords] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // Dropped when the page goes away, whichever way it closes.
  useEffect(() => () => setWords(null), [])

  async function reveal() {
    if (!wallet) return
    setBusy(true)
    setError(null)
    try {
      const s = await openSecrets(wallet)
      setWords(s.mnemonic.split(' '))
    } catch (e) {
      setError(
        e instanceof PasskeyError && e.kind === 'cancelled'
          ? 'The prompt was closed.'
          : 'The lock didn’t open.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!words) return
    const text = words.join(' ')
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(async () => {
      setCopied(false)
      try {
        if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('')
      } catch {
        // Reading the clipboard needs focus and permission; without it, leave the clipboard alone rather than guess.
      }
    }, CLEAR_AFTER_MS)
  }

  return (
    <>
      <SheetHeader title="Your 12 words" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <div className="flex items-start gap-3 rounded-2xl bg-warning-muted p-4 text-sm text-warning">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" />
          <span>
            Never type these into a website or send them to anyone. Kannuki never asks for them. Alone they
            can’t move this account: the chain also wants your second key.
          </span>
        </div>
        {words ? (
          <ol className="mt-5 grid grid-cols-3 gap-2">
            {words.map((w, i) => (
              <li // biome-ignore lint/suspicious/noArrayIndexKey: the 12 words are a fixed, ordered list (a word can repeat)
                key={`${i}-${w}`}
                className="rounded-xl bg-surface px-3 py-2.5 text-[15px]"
              >
                <span className="mr-1.5 text-muted-foreground tabular">{i + 1}</span>
                {w}
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-5 grid grid-cols-3 gap-2" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: placeholders
              <div key={i} className="h-[42px] rounded-xl bg-surface" />
            ))}
          </div>
        )}
        <div className="mt-auto space-y-3 pt-8">
          {error && <Notice tone="error">{error}</Notice>}
          {words ? (
            <>
              <PrimaryButton onClick={copy}>
                <Copy className="size-4" /> {copied ? 'Copied: clears in a minute' : 'Copy'}
              </PrimaryButton>
              <button
                type="button"
                onClick={() => setWords(null)}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-surface text-[17px] font-semibold hover:bg-surface-2"
              >
                <EyeOff className="size-5" /> Hide
              </button>
            </>
          ) : (
            <PrimaryButton busy={busy} onClick={reveal}>
              <Eye className="size-4" /> {withLock('Show')}
            </PrimaryButton>
          )}
        </div>
      </div>
    </>
  )
}
