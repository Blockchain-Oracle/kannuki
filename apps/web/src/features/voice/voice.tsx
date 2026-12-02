'use client'

/**
 * Talk to Kannuki: a live voice call with the wallet. ElevenLabs hears and speaks; its tools run here and open the
 * same sheets the buttons open, filled in, while the call stays up (it lives outside the sheets). Amounts it says come
 * from get_balances (the chain). It never approves: every action ends in the person's own Face ID.
 */
import { ConversationProvider, useConversation } from '@elevenlabs/react'
import { useQuery } from '@tanstack/react-query'
import { Mic, PhoneOff } from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { balanceSummary, findDenom, matchRecipient } from '@/lib/command/resolve'
import { listContacts } from '@/lib/contacts'
import { extensionSurface, openFullTab } from '@/lib/nav'
import { useBalances, usePrice, useProtection } from '@/lib/queries'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

type CallState = 'connecting' | 'listening' | 'speaking'
export type StartResult = 'started' | 'unavailable' | 'mic-blocked' | 'busy' | 'handed-over'

interface VoiceValue {
  active: boolean
  state: CallState
  caption: string
  notice: string | null
  start: () => Promise<StartResult>
  hangUp: () => void
}

const Ctx = createContext<VoiceValue | null>(null)
/** No answer from ElevenLabs by then: stop and say so instead of a silent call. */
const CONNECT_TIMEOUT_MS = 15_000

export function useVoice(): VoiceValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useVoice outside VoiceProvider')
  return v
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<{ token: string; id: number } | null>(null)
  const [state, setState] = useState<CallState>('connecting')
  const [caption, setCaption] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const hangUpRef = useRef<() => void>(() => undefined)

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(t)
  }, [notice])

  const start = useCallback(async (): Promise<StartResult> => {
    if (session) return 'started'
    // The extension's popup and side panel can't ask for the microphone: carry on in a full tab.
    const surface = extensionSurface()
    if (surface && surface !== 'tab') {
      // The tab opens on Ask with one clear button: Chrome wants a tap in that tab before it opens the microphone.
      openFullTab('/app?sheet=command&talk=1')
      return 'handed-over'
    }
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true })
      for (const t of probe.getTracks()) t.stop()
    } catch {
      return 'mic-blocked'
    }
    const r = (await fetch('/api/voice/session')
      .then((x) => x.json())
      .catch(() => null)) as { engine?: string; token?: string; error?: string } | null
    if (r?.error === 'rate-limited') return 'busy'
    if (r?.engine !== 'elevenlabs' || !r.token) return 'unavailable'
    setState('connecting')
    setCaption('')
    setSession({ token: r.token, id: Date.now() })
    return 'started'
  }, [session])

  const end = useCallback((why?: string) => {
    setSession(null)
    if (why) setNotice(why)
  }, [])

  const value = useMemo<VoiceValue>(
    () => ({ active: Boolean(session), state, caption, notice, start, hangUp: () => hangUpRef.current() }),
    [session, state, caption, notice, start],
  )

  return (
    <Ctx.Provider value={value}>
      {children}
      {session && (
        <ConversationProvider key={session.id}>
          <Call
            token={session.token}
            onState={setState}
            onCaption={setCaption}
            onEnd={end}
            registerHangUp={(fn) => {
              hangUpRef.current = fn
            }}
          />
        </ConversationProvider>
      )}
    </Ctx.Provider>
  )
}

function Call({
  token,
  onState,
  onCaption,
  onEnd,
  registerHangUp,
}: {
  token: string
  onState: (s: CallState) => void
  onCaption: (c: string) => void
  onEnd: (why?: string) => void
  registerHangUp: (fn: () => void) => void
}) {
  const { net, account } = useWallet()
  const sheets = useSheets()
  const router = useRouter()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  const contacts = useQuery({ queryKey: ['contacts'], queryFn: listContacts })
  // Tools are fixed when the call starts, so they read the latest data through a ref.
  const live = useRef({
    balances: balances.data ?? [],
    usd: price.data?.qor?.usd,
    protection: protection.data,
    contacts: contacts.data ?? [],
  })
  live.current = {
    balances: balances.data ?? [],
    usd: price.data?.qor?.usd,
    protection: protection.data,
    contacts: contacts.data ?? [],
  }
  const heard = useRef(false)
  const connected = useRef(false)

  const openSend = useCallback(
    (denom: string | undefined, to: string | undefined, amount: string | undefined) => {
      const params: Record<string, string> = {}
      if (denom) params.denom = denom
      if (to) params.to = to
      if (amount) params.amount = amount
      sheets.open('send', params)
    },
    [sheets],
  )

  const conversation = useConversation({
    clientTools: {
      open_send: (p: { token?: string; amount?: string; recipient?: string }) => {
        const { balances: held, contacts: saved } = live.current
        const denom = findDenom(p.token, held)
        const amount = p.amount?.trim() || undefined
        const what = [amount, p.token].filter(Boolean).join(' ') || 'it'
        if (p.token && !denom) return `They don't hold any ${p.token}. Say so; don't open Send.`
        const m = matchRecipient(p.recipient, saved)
        if (m.kind === 'choose')
          return `Several contacts match: ${m.options.map((c) => c.name).join(', ')}. Ask which one, then call open_send again.`
        if (m.kind === 'unknown') {
          openSend(denom, undefined, amount)
          return `There's no contact called ${m.said}. Send is open with ${what}; ask them to paste the address or pick someone.`
        }
        openSend(denom, m.kind === 'none' ? undefined : m.to, amount)
        const who = m.kind === 'contact' ? m.name : m.kind === 'direct' ? 'that address' : null
        const missing = [!denom && 'the token', !amount && 'the amount', !who && 'who to pay'].filter(Boolean)
        return `Send is open${who ? ` to ${who}` : ''}${amount ? ` with ${what}` : ''}.${missing.length ? ` Still to fill: ${missing.join(', ')}.` : ' They check it and approve with their device’s lock.'}`
      },
      open_swap: (p: { from?: string; to?: string; amount?: string }) => {
        if (!net.testnetOnlyFeatures) return 'Swap is testnet only for now; say so.'
        const from =
          findDenom(p.from, live.current.balances) ?? (p.from?.toUpperCase() === 'QOR' ? 'uqor' : undefined)
        const params: Record<string, string> = {}
        if (from) params.from = from
        if (p.to) params.to = p.to
        if (p.amount) params.amount = p.amount
        sheets.open('swap', params)
        return `Swap is open${from ? ` paying with ${p.from}` : ''}. They pick ${p.to ? p.to : 'what to get'}${p.amount ? ` and type ${p.amount}` : ''}, check the quote and approve.`
      },
      open_stake: () => {
        sheets.open('stake', { mode: 'stake' })
        return 'Stake is open: they choose a validator and an amount; locking for 3, 6 or 12 months adds a bonus.'
      },
      open_receive: () => {
        sheets.open('receive')
        return 'Receive is open: their address and QR code are on screen.'
      },
      open_vault: () => {
        sheets.open('vault')
        return net.testnetOnlyFeatures
          ? 'The savings vault is open.'
          : 'The vault is testnet only for now; say so.'
      },
      go_to: ({ place }: { place: string }) => {
        router.push(place === 'home' ? '/app' : (`/app/${place}` as '/app/activity'))
        return `Now on ${place}.`
      },
      get_balances: () => balanceSummary(live.current.balances, live.current.usd),
      get_protection: () =>
        live.current.protection === 'protected'
          ? 'Protected: their second key is registered and proven on chain. Their 12 words alone cannot move anything.'
          : live.current.protection === 'none'
            ? 'Not protected yet: their second key registers with their first transaction once they have funds.'
            : 'Unknown right now.',
    },
    onConnect: () => {
      connected.current = true
      onState('listening')
    },
    onModeChange: ({ mode }) => onState(mode === 'speaking' ? 'speaking' : 'listening'),
    onMessage: ({ message, role }) => {
      if (role !== 'agent') return
      heard.current = true
      onCaption(message.replace(/\[[a-z][a-z ]{0,30}\]\s*/gi, '').trim())
    },
    onDisconnect: () => onEnd(heard.current ? undefined : 'The call couldn’t connect. Try again.'),
    onError: (message) => {
      if (!heard.current) onEnd(`The call couldn’t connect: ${message}`)
    },
  })
  const ref = useRef(conversation)
  ref.current = conversation

  useEffect(() => {
    registerHangUp(() => {
      ref.current.endSession()
      if (!connected.current) onEnd()
    })
  }, [registerHangUp, onEnd])

  // Start once; React's development double mount re-runs this on the same instance.
  const began = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    if (!began.current) {
      began.current = true
      ref.current.startSession({
        conversationToken: token,
        connectionType: 'webrtc',
        dynamicVariables: {
          network: net.id === 'mainnet' ? 'QoreChain Mainnet (real QOR)' : 'QoreChain Testnet',
        },
      })
    }
    const timer = setTimeout(() => {
      if (!connected.current) {
        ref.current.endSession()
        onEnd('Kannuki didn’t pick up. Check your connection and try again.')
      }
    }, CONNECT_TIMEOUT_MS)
    return () => {
      clearTimeout(timer)
      mounted.current = false
      setTimeout(() => {
        if (!mounted.current) ref.current.endSession()
      }, 0)
    }
  }, [token, net.id, onEnd])

  return null
}

/**
 * The call pill: one small bar, never part of the page's flow. On a phone it floats top centre (above the
 * full-height drawer). On the laptop layout it sits inside the main card, bottom left, and when a panel is open on
 * the right it stays narrower than the space beside it, so it never covers the panel's buttons.
 */
export function VoicePill({ desktop, beside }: { desktop?: boolean; beside?: boolean }) {
  const v = useVoice()
  if (!v.active && !v.notice) return null
  const place = desktop
    ? `absolute bottom-5 left-5 z-[25] ${beside ? 'max-w-[min(440px,calc(100%-480px))]' : 'max-w-[min(440px,calc(100%-40px))]'}`
    : 'fixed inset-x-0 top-[max(6px,env(safe-area-inset-top))] z-[60] mx-auto max-w-[min(440px,calc(100vw-24px))]'
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${place} flex w-fit items-center gap-3 rounded-full border bg-surface py-1.5 pr-1.5 pl-4 shadow-lg`}
    >
      {v.active ? (
        <>
          <span className="relative flex size-2.5 shrink-0">
            <span
              className={`absolute inline-flex size-full rounded-full ${v.state === 'speaking' ? 'animate-ping bg-link' : v.state === 'listening' ? 'animate-pulse bg-success' : 'bg-muted-foreground'}`}
            />
            <span
              className={`relative inline-flex size-2.5 rounded-full ${v.state === 'speaking' ? 'bg-link' : v.state === 'listening' ? 'bg-success' : 'bg-muted-foreground'}`}
            />
          </span>
          <span className="min-w-0 truncate text-sm">
            <span className="font-semibold">
              {v.state === 'connecting' ? 'Connecting…' : v.state === 'speaking' ? 'Kannuki' : 'Listening'}
            </span>
            {v.caption && v.state !== 'connecting' && (
              <span className="text-muted-foreground"> · {v.caption}</span>
            )}
          </span>
          <button
            type="button"
            onClick={v.hangUp}
            aria-label="End call"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-error text-white"
          >
            <PhoneOff className="size-4" />
          </button>
        </>
      ) : (
        <span className="flex items-center gap-2 py-1.5 pr-3 text-sm">
          <Mic className="size-4 text-muted-foreground" /> {v.notice}
        </span>
      )}
    </div>
  )
}
