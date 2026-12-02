'use client'

/**
 * Ask Kannuki: type what you want ("pay Mama 12 fUSD", "combien j'ai ?") and the reader (server/command.ts) turns it into one intent; the
 * matching sheet opens filled in for you to review and approve with Face ID. The mic starts a live voice call (the
 * same actions, spoken); where voice isn't available it falls back to the browser's dictation. Numbers shown come
 * from the chain, never from the model.
 */
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Coins,
  type LucideIcon,
  Mic,
  MicOff,
  PiggyBank,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { type ReactNode, useRef, useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { SheetHeader } from '@/components/shell/sheet-header'
import { TokenRow } from '@/components/wallet/token-row'
import { useVoice } from '@/features/voice/voice'
import { findDenom, matchRecipient } from '@/lib/command/resolve'
import { listContacts } from '@/lib/contacts'
import { extensionSurface } from '@/lib/nav'
import { useBalances, usePrice } from '@/lib/queries'
import { tokenIdentity } from '@/lib/tokens'
import { Lock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

interface Intent {
  intent: 'send' | 'receive' | 'swap' | 'stake' | 'vault' | 'balance' | 'navigate' | 'help' | 'unknown'
  token?: string | null
  amount?: string | null
  recipient?: string | null
  place?: 'home' | 'earn' | 'activity' | 'security' | null
  reply: string
  choices?: string[] | null
  error?: string
}

interface Answer {
  reply: string
  /** Show the account's balances as token rows (read from the chain). */
  balances?: boolean
  choices?: { label: string; act: () => void; icon?: ReactNode }[]
}

type SpeechRec = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
}
type SpeechCtor = new () => SpeechRec

const EXAMPLES: { text: string; Icon: LucideIcon }[] = [
  { text: 'Pay Mama 2 fUSD', Icon: ArrowUpRight },
  { text: 'How much do I have?', Icon: Coins },
  { text: 'Start saving', Icon: PiggyBank },
  { text: 'Show my address', Icon: ArrowDownLeft },
]

function dictation(): SpeechCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function CommandSheet({ onClose }: { onClose: () => void }) {
  const { net, account } = useWallet()
  const sheets = useSheets()
  const router = useRouter()
  const voice = useVoice()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const contacts = useQuery({ queryKey: ['contacts'], queryFn: listContacts })
  const typing = useQuery({
    queryKey: ['command-available'],
    queryFn: async () =>
      ((await fetch('/api/command').then((r) => r.json())) as { available: boolean }).available,
    staleTime: 60_000,
  })
  const typingOff = typing.data === false
  // In the extension's popup or side panel, talking continues in a full tab.
  const surface = extensionSurface()
  const popup = surface !== null && surface !== 'tab'
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [listening, setListening] = useState(false)
  const [calling, setCalling] = useState(false)
  const recRef = useRef<SpeechRec | null>(null)
  const textRef = useRef('')
  textRef.current = text

  function openSend(denom: string | undefined, to: string | undefined, amount: string | null | undefined) {
    const params: Record<string, string> = {}
    if (denom) params.denom = denom
    if (to) params.to = to
    if (amount) params.amount = amount
    sheets.open('send', params)
  }

  /** The browser's own dictation: fills the box, then asks. */
  function dictate() {
    const Ctor = dictation()
    if (!Ctor) {
      setAnswer({ reply: 'Voice isn’t available in this browser. Type instead.' })
      return
    }
    if (listening) {
      recRef.current?.stop()
      return
    }
    const rec = new Ctor()
    rec.lang = navigator.language || 'en-US'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (e) => setText(Array.from(e.results, (r) => r[0]?.transcript ?? '').join(' '))
    rec.onend = () => {
      setListening(false)
      if (textRef.current.trim()) void ask(textRef.current)
    }
    rec.onerror = () => setListening(false)
    recRef.current = rec
    setListening(true)
    rec.start()
  }

  async function talk() {
    setCalling(true)
    setAnswer(null)
    const r = await voice.start()
    setCalling(false)
    if (r === 'started') return onClose()
    // The extension's popup handed over to a full tab (the popup itself is closing).
    if (r === 'handed-over') return
    if (r === 'mic-blocked')
      return setAnswer({
        reply: 'Your microphone is blocked. Allow it for this site in the browser, then try again.',
      })
    if (r === 'busy')
      return setAnswer({ reply: 'Too many calls from here for now. Type instead, or try again later.' })
    dictate()
  }

  async function ask(said: string) {
    const q = said.trim()
    if (!q) return
    setBusy(true)
    setAnswer(null)
    try {
      const held = balances.data ?? []
      const res = await fetch('/api/command', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: q,
          contacts: (contacts.data ?? []).map((c) => c.name),
          tokens: held.filter((b) => b.main + b.evm > 0n).map((b) => b.symbol),
        }),
      })
      const it = (await res.json().catch(() => ({ error: 'ai-unavailable' }))) as Intent
      if (it.error) {
        setAnswer({
          reply:
            it.error === 'rate-limited' || it.error === 'busy'
              ? 'Too many questions for now; try again in a bit.'
              : 'Typed answers are down right now, so I can’t read that. Talking to me works.',
          choices:
            it.error === 'rate-limited' || it.error === 'busy'
              ? undefined
              : [{ label: 'Talk to Kannuki', act: () => void talk(), icon: <Mic className="size-[18px]" /> }],
        })
        return
      }
      const denom = findDenom(it.token, held)
      switch (it.intent) {
        case 'send': {
          if (it.token && !denom)
            return setAnswer({ reply: `You don’t hold any ${it.token} on this account.` })
          const m = matchRecipient(it.recipient, contacts.data ?? [])
          if (m.kind === 'choose')
            return setAnswer({
              reply: `Which ${it.recipient}?`,
              choices: m.options.map((c) => ({
                label: c.name,
                act: () => openSend(denom, c.address, it.amount),
              })),
            })
          if (m.kind === 'unknown')
            return setAnswer({
              reply: `You don’t have a contact called “${m.said}” yet.`,
              choices: [
                { label: 'Open Send', act: () => openSend(denom, undefined, it.amount) },
                { label: 'Contacts', act: () => sheets.open('contacts') },
              ],
            })
          return openSend(denom, m.kind === 'none' ? undefined : m.to, it.amount)
        }
        case 'receive':
          return sheets.open('receive')
        case 'vault':
          return sheets.open('vault')
        case 'swap': {
          const params: Record<string, string> = {}
          if (denom) params.from = denom
          if (it.recipient) params.to = it.recipient
          if (it.amount) params.amount = it.amount
          return sheets.open('swap', params)
        }
        case 'stake':
          return sheets.open('stake', { mode: 'stake' })
        case 'navigate':
          if (!it.place) break
          return router.push(it.place === 'home' ? '/app' : (`/app/${it.place}` as '/app/activity'))
        case 'balance':
          return setAnswer({ reply: it.reply, balances: true })
      }
      setAnswer({ reply: it.reply })
    } finally {
      setBusy(false)
    }
  }

  const held = (balances.data ?? []).filter((b) => b.main + b.evm > 0n)
  const qorUsd = price.data?.qor?.usd ?? null

  return (
    <>
      <SheetHeader title="Ask Kannuki" onClose={onClose} />
      <div className="flex flex-1 flex-col px-4 pb-8">
        {/* Came here from the extension's popup to talk: one clear tap, because Chrome opens the microphone only
            after a tap in this tab. */}
        {sheets.params.talk === '1' && !answer && (
          <div className="mb-5 rounded-3xl bg-surface p-4">
            <p className="text-[15px]">
              Chrome keeps the microphone out of the extension’s popup, so Kannuki opened here.
            </p>
            <button
              type="button"
              onClick={() => void talk()}
              disabled={calling}
              className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-[17px] font-semibold text-primary-foreground disabled:opacity-60"
            >
              <Mic className="size-5" /> {calling ? 'Starting…' : 'Start talking'}
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void ask(text)
          }}
          className="flex h-12 items-center gap-2.5 rounded-full border bg-surface pr-1.5 pl-3 focus-within:border-link"
        >
          <GateMark className="size-5 shrink-0" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={typingOff ? 'Typing is off for now: tap Talk below' : 'Pay, receive, save, or ask…'}
            disabled={typingOff}
            autoComplete="off"
            aria-label="Ask Kannuki"
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
          />
          {text.trim() ? (
            <button
              type="submit"
              aria-label="Ask"
              disabled={busy}
              className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-60"
            >
              {busy ? (
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <ArrowRight className="size-[18px]" />
              )}
            </button>
          ) : listening ? (
            <button
              type="button"
              onClick={dictate}
              aria-label="Stop listening"
              className="grid size-9 place-items-center rounded-full bg-error-muted text-error"
            >
              <MicOff className="size-[18px]" />
            </button>
          ) : null}
        </form>
        {listening && <p className="mt-2 px-3 text-sm text-muted-foreground">Listening…</p>}
        {answer ? (
          <div className="mt-5">
            <div className="flex items-start gap-3 px-1">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface">
                <GateMark className="size-5" />
              </span>
              <p className="pt-1.5 text-[16px] leading-snug">{answer.reply}</p>
            </div>
            {answer.balances && (
              <div className="mt-3">
                {held.length === 0 ? (
                  <p className="px-3 text-sm text-muted-foreground">Nothing on this account yet.</p>
                ) : (
                  held.map((b) => (
                    <TokenRow
                      key={b.denom}
                      token={tokenIdentity(b.denom, b.symbol)}
                      amount={b.main + b.evm}
                      decimals={b.decimals}
                      priceUsd={b.denom === 'uqor' ? qorUsd : null}
                      changePct={b.denom === 'uqor' ? (price.data?.qor?.changePct ?? null) : null}
                      onClick={() => sheets.open('asset', { denom: b.denom })}
                    />
                  ))
                )}
              </div>
            )}
            {answer.choices && (
              <ul className="mt-3">
                {answer.choices.map((c) => (
                  <li key={c.label}>
                    <button
                      type="button"
                      onClick={c.act}
                      className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-surface"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 font-semibold">
                        {c.icon ?? c.label.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="flex-1 font-semibold">{c.label}</span>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <>
            <p className="mt-6 px-2 text-sm font-medium text-muted-foreground">
              {typingOff ? 'Try saying' : 'Try'}
            </p>
            <ul className="mt-1">
              {EXAMPLES.map(({ text: ex, Icon }) => (
                <li key={ex}>
                  <button
                    type="button"
                    onClick={() => {
                      if (typingOff) return void talk()
                      setText(ex)
                      void ask(ex)
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-surface"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface">
                      <Icon className="size-[18px]" />
                    </span>
                    <span className="flex-1 text-[15px] font-medium">“{ex}”</span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => void talk()}
              disabled={calling}
              className="mt-4 flex items-center gap-3 rounded-2xl border px-3 py-3 text-left hover:bg-surface disabled:opacity-60"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                <Mic className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Talk to Kannuki</span>
                <span className="block text-sm text-muted-foreground">
                  {popup
                    ? 'Opens in a tab: Chrome keeps the microphone out of the popup'
                    : 'English, French, Turkish or Pidgin'}
                </span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          </>
        )}
        <p className="mt-auto pt-8 text-center text-xs text-muted-foreground">
          Kannuki fills screens in. You approve with <Lock />.
        </p>
      </div>
    </>
  )
}
