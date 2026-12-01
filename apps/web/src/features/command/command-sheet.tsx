'use client'

/**
 * Ask Kannuki: type what you want ("pay Mama 12 fUSD", "combien j'ai ?") and Claude turns it into one intent; the
 * matching sheet opens filled in for you to review and approve with Face ID. The mic starts a live voice call (the
 * same actions, spoken); where voice isn't available it falls back to the browser's dictation. Numbers shown come
 * from the chain, never from the model.
 */
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, AudioLines, Mic, MicOff, Sparkles } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { useVoice } from '@/features/voice/voice'
import { balanceSummary, findDenom, matchRecipient } from '@/lib/command/resolve'
import { listContacts } from '@/lib/contacts'
import { useBalances, usePrice } from '@/lib/queries'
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
  detail?: string
  choices?: { label: string; act: () => void }[]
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

const EXAMPLES = ['Pay Mama 2 fUSD', 'How much do I have?', 'Start saving', 'Show my address']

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
              : 'Typing to Kannuki isn’t available right now. Talk instead, or use the buttons on Home.',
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
        case 'stake':
          onClose()
          return router.push('/app/earn')
        case 'navigate':
          if (!it.place) break
          onClose()
          return router.push(it.place === 'home' ? '/app' : (`/app/${it.place}` as '/app/activity'))
        case 'balance':
          return setAnswer({ reply: it.reply, detail: balanceSummary(held, price.data?.qor?.usd) })
      }
      setAnswer({ reply: it.reply })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SheetHeader title="Ask Kannuki" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void ask(text)
          }}
          className="flex h-14 items-center gap-2 rounded-2xl bg-surface pr-2 pl-4 focus-within:ring-2 focus-within:ring-ring"
        >
          <Sparkles className="size-5 shrink-0 text-link" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Pay Mama 2 fUSD…"
            autoComplete="off"
            aria-label="Ask Kannuki"
            className="min-w-0 flex-1 bg-transparent text-[17px] outline-none"
          />
          {listening ? (
            <button
              type="button"
              onClick={dictate}
              aria-label="Stop listening"
              className="grid size-10 place-items-center rounded-full bg-error-muted text-error"
            >
              <MicOff className="size-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void talk()}
              disabled={calling}
              aria-label="Talk to Kannuki"
              className="grid size-10 place-items-center rounded-full hover:bg-hover disabled:opacity-50"
            >
              {calling ? (
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <Mic className="size-5" />
              )}
            </button>
          )}
          <button
            type="submit"
            aria-label="Ask"
            disabled={!text.trim() || busy}
            className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
          >
            {busy ? (
              <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <ArrowRight className="size-5" />
            )}
          </button>
        </form>
        {listening && <p className="mt-2 text-sm text-muted-foreground">Listening…</p>}

        {answer ? (
          <div className="mt-5 rounded-3xl bg-surface p-5">
            <p className="text-[17px]">{answer.reply}</p>
            {answer.detail && <p className="mt-2 font-semibold tabular">{answer.detail}</p>}
            {answer.choices && (
              <div className="mt-3 flex flex-wrap gap-2">
                {answer.choices.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={c.act}
                    className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="mt-6">
              <p className="text-sm text-muted-foreground">Try</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setText(ex)
                      void ask(ex)
                    }}
                    className="rounded-full bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-2"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void talk()}
              disabled={calling}
              className="mt-6 flex items-center gap-4 rounded-3xl bg-surface p-4 text-left hover:bg-surface-2 disabled:opacity-60"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-link text-white">
                <AudioLines className="size-5" />
              </span>
              <span>
                <span className="block font-semibold">Talk to Kannuki</span>
                <span className="block text-sm text-muted-foreground">
                  Say it in English, French, Turkish or Pidgin. Screens fill in as you speak.
                </span>
              </span>
            </button>
          </>
        )}
        <p className="mt-auto pt-8 text-center text-xs text-muted-foreground">
          Kannuki only fills things in. You always review and approve with Face ID.
        </p>
      </div>
    </>
  )
}
