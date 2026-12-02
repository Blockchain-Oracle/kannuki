'use client'

import { Check, Monitor, Moon, Sun, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import { useState } from 'react'
import { markUnlocked } from '@/components/shell/lock-gate'
import { SheetHeader } from '@/components/shell/sheet-header'
import { CurrencyFlag, LanguageFlag } from '@/components/wallet/flag'
import { Notice } from '@/features/start/ui'
import { useT } from '@/lib/i18n'
import { deleteWallet } from '@/lib/keys/store'
import { CURRENCIES, LANGUAGES, usePrefs } from '@/lib/prefs'
import { lockName } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'

function Toggle({
  label,
  sub,
  on,
  onChange,
}: {
  label: string
  sub?: string
  on: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center gap-4 rounded-2xl bg-surface p-4 text-left"
    >
      <span className="flex-1">
        <span className="block font-semibold">{label}</span>
        {sub && <span className="block text-sm text-muted-foreground">{sub}</span>}
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors ${on ? 'border-transparent bg-foreground' : 'border-muted-foreground/40 bg-muted-foreground/30'}`}
      >
        <span
          className={`absolute top-[3px] size-5 rounded-full bg-background shadow transition-transform ${on ? 'translate-x-[22px]' : 'translate-x-[3px]'}`}
        />
      </span>
    </button>
  )
}

/** Settings: appearance, and removing this wallet from this browser (two steps; the chain keeps the money). */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { theme, setTheme } = useTheme()
  const { wallet, setWallet } = useWallet()
  const router = useRouter()
  const [confirm, setConfirm] = useState(false)
  const [prefs, setPrefs] = usePrefs()
  const t = useT()
  return (
    <>
      <SheetHeader title={t('settings.title')} onClose={onClose} />
      <div className="space-y-6 px-5 pb-8">
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('settings.theme')}
          </h3>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(['system', 'dark', 'light'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold capitalize ${theme === t ? 'bg-foreground text-background' : 'bg-surface'}`}
              >
                {t === 'system' ? (
                  <Monitor className="size-4" />
                ) : t === 'dark' ? (
                  <Moon className="size-4" />
                ) : (
                  <Sun className="size-4" />
                )}
                {t}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('settings.language')}
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setPrefs({ language: l.code })}
                aria-pressed={prefs.language === l.code}
                className={`flex h-12 items-center gap-2.5 rounded-xl px-3.5 text-sm font-semibold ${prefs.language === l.code ? 'bg-foreground text-background' : 'bg-surface'}`}
              >
                <LanguageFlag code={l.code} />
                <span className="flex-1 text-left">{l.name}</span>
                {prefs.language === l.code && <Check className="size-4" />}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Ask Kannuki answers in whatever language you type or speak.
          </p>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('settings.currency')}
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {CURRENCIES.map((c) => (
              <button
                key={c.code}
                type="button"
                aria-pressed={prefs.currency === c.code}
                onClick={() => setPrefs({ currency: c.code })}
                className={`flex h-14 items-center gap-2.5 rounded-xl px-3.5 text-left text-sm font-semibold ${prefs.currency === c.code ? 'bg-foreground text-background' : 'bg-surface'}`}
              >
                <CurrencyFlag code={c.code} size={26} />
                <span className="min-w-0 flex-1">
                  <span className="block leading-tight">{c.code}</span>
                  <span className="block text-[11px] leading-tight font-normal opacity-70">{c.name}</span>
                </span>
                {prefs.currency === c.code && <Check className="size-4" />}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Converted at today’s exchange rate; QoreChain itself counts in QOR.
          </p>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('settings.slippage')}
          </h3>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[50, 100, 200].map((bps) => (
              <button
                key={bps}
                type="button"
                onClick={() => setPrefs({ slippageBps: bps })}
                className={`flex h-12 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ${prefs.slippageBps === bps ? 'bg-foreground text-background' : 'bg-surface'}`}
              >
                {prefs.slippageBps === bps && <Check className="size-4" />}
                {bps / 100}%
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Opening Kannuki
          </h3>
          <div className="mt-2">
            <Toggle
              label={
                wallet?.lock.kind === 'browser' ? 'Lock the wallet on open' : `Ask for ${lockName()} to open`
              }
              sub="Keeps balances off a shared screen."
              on={prefs.lockOnOpen}
              onChange={(v) => {
                // Turning it on here counts as open for this visit: it asks from the next one.
                if (v && wallet) markUnlocked(wallet)
                setPrefs({ lockOnOpen: v })
              }}
            />
          </div>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Assets</h3>
          <div className="mt-2 space-y-2">
            <Toggle
              label="Show tokens with no balance"
              on={prefs.showEmptyTokens}
              onChange={(v) => setPrefs({ showEmptyTokens: v })}
            />
            <Toggle
              label="Show test tokens"
              sub="fUSD, fETH and fBTC from the Developer Fest"
              on={prefs.showTestTokens}
              onChange={(v) => setPrefs({ showTestTokens: v })}
            />
          </div>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Transactions
          </h3>
          <div className="mt-2">
            <Toggle
              label="Open details on every review"
              sub="Sequence, gas, both signatures and every message, as the chain gets them"
              on={prefs.showDetails}
              onChange={(v) => setPrefs({ showDetails: v })}
            />
          </div>
        </section>
        <section>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t('settings.browser')}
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
