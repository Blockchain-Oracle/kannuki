import { defineContentScript } from 'wxt/utils/define-content-script'

/**
 * Runs in the page's own world and gives it Kannuki, three ways:
 *  - `window.kannuki.request(...)`: connect, sign in, pay, sign any QoreChain transaction, switch network;
 *  - `window.kannuki.native`: the same transaction call in the shape QoreChain's own wallet uses;
 *  - an Ethereum provider (EIP-1193), announced through EIP-6963 as "Kannuki", so an app's own Connect Wallet list
 *    shows it. It never takes over `window.ethereum`.
 * It holds nothing and decides nothing: every request crosses to the extension, and the person approves it there.
 * This script reads nothing from the page.
 */
export default defineContentScript({
  matches: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const w = window as unknown as { kannuki?: unknown }
    if (w.kannuki) return
    let next = 1
    const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>()
    const listeners = new Map<string, Set<(...a: unknown[]) => void>>()
    const emit = (event: string, data: unknown) => {
      for (const fn of listeners.get(event) ?? []) {
        try {
          fn(data)
        } catch {
          // a listener's own error is the page's business
        }
      }
    }

    window.addEventListener('message', (e) => {
      if (e.source !== window || e.origin !== window.location.origin) return
      const m = e.data as {
        target?: string
        id?: number
        result?: unknown
        error?: { code: number; message: string }
        event?: string
        data?: unknown
      }
      if (m?.target === 'kannuki-page-event' && typeof m.event === 'string') return emit(m.event, m.data)
      if (m?.target !== 'kannuki-page' || typeof m.id !== 'number') return
      const p = waiting.get(m.id)
      if (!p) return
      waiting.delete(m.id)
      if (m.error) p.reject(Object.assign(new Error(m.error.message), { code: m.error.code }))
      else p.resolve(m.result)
    })

    // Bytes don't survive the trip to the extension as they are, so a message's bytes travel as base64.
    const toBase64 = (v: unknown): unknown => {
      if (!(v instanceof Uint8Array) && !Array.isArray(v)) return v
      let s = ''
      for (const b of Array.from(v as ArrayLike<number>)) s += String.fromCharCode(b)
      return btoa(s)
    }
    const pack = (params: unknown): unknown => {
      const p = params as { messages?: { typeUrl?: unknown; value?: unknown }[] } | null
      if (p && typeof p === 'object' && Array.isArray(p.messages))
        return { ...p, messages: p.messages.map((m) => ({ typeUrl: m?.typeUrl, value: toBase64(m?.value) })) }
      return params ?? null
    }
    const fail = (message: string, code: number) => Object.assign(new Error(message), { code })

    const request = (args: { method: string; params?: unknown }): Promise<unknown> =>
      new Promise((resolve, reject) => {
        if (!args || typeof args.method !== 'string') {
          reject(fail('request({ method, params }) is required.', -32602))
          return
        }
        const id = next++
        waiting.set(id, { resolve, reject })
        window.postMessage(
          { target: 'kannuki-bridge', id, method: args.method, params: pack(args.params) },
          window.location.origin,
        )
      })

    type Account = { name: string; qor1: string; evm: string; pqcPublicKey: string; network: string }
    const NETWORK_OF: Record<string, string> = { 'qorechain-diana': 'testnet', 'qorechain-vladi': 'mainnet' }

    const native = Object.freeze({
      isKannuki: true,
      capabilities: Object.freeze(['enable', 'getKey', 'signAndBroadcast']),
      async enable(chainId: string) {
        const want = NETWORK_OF[chainId]
        if (!want) throw fail('Kannuki only works on QoreChain.', 4902)
        const account = ((await request({ method: 'kannuki_accounts' })) ??
          (await request({ method: 'kannuki_connect' }))) as Account
        if (account.network !== want)
          await request({ method: 'kannuki_switchNetwork', params: { network: want } })
      },
      async getKey(_chainId?: string) {
        const a = (await request({ method: 'kannuki_accounts' })) as Account | null
        if (!a) throw fail('This site is not connected to Kannuki. Call enable() first.', 4100)
        return { name: a.name, bech32Address: a.qor1, evmAddress: a.evm, pqcPublicKey: a.pqcPublicKey }
      },
      async signAndBroadcast(req: {
        chainId?: string
        messages: unknown
        memo?: string
        gasLimit?: number | string
      }) {
        // Written for one network: never sign it on the other.
        if (req?.chainId !== undefined) {
          const want = NETWORK_OF[req.chainId]
          if (!want) throw fail('Kannuki only works on QoreChain.', 4902)
          const a = (await request({ method: 'kannuki_accounts' })) as Account | null
          if (a && a.network !== want) throw fail(`Kannuki is on ${a.network}. Switch network first.`, 4901)
        }
        const r = (await request({
          method: 'kannuki_signAndBroadcast',
          params: { messages: req?.messages, memo: req?.memo, gasLimit: req?.gasLimit },
        })) as { status: string; hash?: string; height?: number; reason?: string }
        if (r.status === 'refused') throw fail(r.reason ?? 'QoreChain refused the transaction.', -32003)
        return {
          txHash: r.hash ?? '',
          code: r.status === 'failed' ? 1 : 0,
          height: r.height,
          status: r.status,
        }
      },
    })

    const ethereum = {
      isKannuki: true,
      request,
      on(event: string, fn: (...a: unknown[]) => void) {
        if (!listeners.has(event)) listeners.set(event, new Set())
        listeners.get(event)?.add(fn)
        return ethereum
      },
      removeListener(event: string, fn: (...a: unknown[]) => void) {
        listeners.get(event)?.delete(fn)
        return ethereum
      },
      addListener(event: string, fn: (...a: unknown[]) => void) {
        return ethereum.on(event, fn)
      },
      off(event: string, fn: (...a: unknown[]) => void) {
        return ethereum.removeListener(event, fn)
      },
    }
    Object.freeze(ethereum)

    w.kannuki = Object.freeze({ isKannuki: true, version: '2', request, native, ethereum })
    window.dispatchEvent(new Event('kannuki#initialized'))

    // EIP-6963: answer "which wallets are here?" so an app's own wallet list shows Kannuki.
    const ICON = `data:image/svg+xml,${encodeURIComponent(
      "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='#0e1016'/><g transform='translate(4 4)'><rect x='4.5' y='3' width='3' height='18' rx='1.2' fill='#fff'/><rect x='16.5' y='3' width='3' height='18' rx='1.2' fill='#fff'/><rect x='2' y='9.5' width='20' height='4' rx='1.4' fill='#b9f302'/></g></svg>",
    )}`
    const detail = Object.freeze({
      info: Object.freeze({ uuid: crypto.randomUUID(), name: 'Kannuki', icon: ICON, rdns: 'xyz.kannuki' }),
      provider: ethereum,
    })
    const announce = () => window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }))
    window.addEventListener('eip6963:requestProvider', announce)
    announce()
  },
})
