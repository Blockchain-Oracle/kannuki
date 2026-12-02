import { defineBackground } from 'wxt/utils/define-background'
import { NETWORKS } from '@/lib/chain/network'
import {
  type AskMethod,
  ERR,
  EVM_ASK,
  EVM_CHAINS,
  EVM_READS,
  evmChainHex,
  KANNUKI_METHODS,
} from '@/lib/connect/protocol'
import {
  ACCOUNT_KEY,
  CONNECTED_KEY,
  connectedSites,
  liveAccount,
  liveNetwork,
  NETWORK_KEY,
  pendingFrom,
  type SentCall,
  saveCall,
  savePending,
  sentCall,
  setConnected,
} from '../src/connect-store'

/**
 * The service worker. It opens the setup tab on install, and it is the doorman for sites: it knows which site is
 * asking (from Chrome), answers what needs no approval (who is connected, which network, read-only chain calls), and
 * opens the approval window for everything else. Keys and signing live in the extension's pages, never here (a
 * service worker is stopped after 30 seconds idle).
 */
type Answer = { pending: true } | { result: unknown } | { error: { code: number; message: string } }
type NetworkName = 'testnet' | 'mainnet'

const notify = (tabId: number, event: string, data: unknown, origin?: string) =>
  chrome.tabs.sendMessage(tabId, { kind: 'kannuki-event', event, data, origin }).catch(() => {})

async function rpc(network: NetworkName, method: string, params: unknown): Promise<Answer> {
  for (const url of NETWORKS[network].evm) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: Array.isArray(params) ? params : [] }),
      })
      const body = (await res.json()) as { result?: unknown; error?: { code?: number; message?: string } }
      if (body.error)
        return {
          error: { code: body.error.code ?? -32000, message: body.error.message ?? 'QoreChain said no.' },
        }
      return { result: body.result ?? null }
    } catch {
      // try the next endpoint
    }
  }
  return { error: { code: -32603, message: 'QoreChain did not answer.' } }
}

const hex = (n: number) => `0x${n.toString(16)}`

/** The receipt an EVM app waits for, for a call Kannuki sent on the native lane (which has no EVM receipt). */
async function receiptFor(sent: SentCall): Promise<unknown> {
  let c = sent
  // Sent but not yet seen in a block when the app was answered: ask QoreChain what became of it.
  if (c.status === 'unknown') {
    for (const url of NETWORKS[c.network].rest) {
      try {
        const res = await fetch(`${url}/cosmos/tx/v1beta1/txs/${c.nativeHash}`)
        if (!res.ok) continue
        const r = (
          (await res.json()) as { tx_response?: { code?: number; height?: string; gas_used?: string } }
        ).tx_response
        if (r?.height) {
          c = {
            ...c,
            status: r.code ? 'failed' : 'included',
            height: Number(r.height),
            gasUsed: Number(r.gas_used ?? 0),
          }
          await saveCall(c)
        }
        break
      } catch {
        // try the next endpoint
      }
    }
  }
  if (c.status === 'unknown' || c.height === undefined) return null
  const block = await rpc(c.network, 'eth_getBlockByNumber', [hex(c.height), false])
  const blockHash =
    ('result' in block && (block.result as { hash?: string } | null)?.hash) || `0x${'0'.repeat(64)}`
  return {
    transactionHash: c.hash,
    transactionIndex: '0x0',
    blockHash,
    blockNumber: hex(c.height),
    from: c.from,
    to: c.to,
    cumulativeGasUsed: hex(c.gasUsed ?? 0),
    gasUsed: hex(c.gasUsed ?? 0),
    effectiveGasPrice: '0x0',
    contractAddress: null,
    logs: [],
    logsBloom: `0x${'0'.repeat(512)}`,
    status: c.status === 'included' ? '0x1' : '0x0',
    type: '0x0',
  }
}

async function handle(
  msg: { id: number; doc?: string; method: string; params: unknown },
  sender: chrome.runtime.MessageSender,
): Promise<Answer> {
  const origin = sender.origin ?? (sender.url ? new URL(sender.url).origin : '')
  const tabId = sender.tab?.id
  if (!origin || tabId === undefined) return { error: ERR.unsupported }
  const doc = msg.doc
  if (typeof doc !== 'string' || !doc) return { error: ERR.unsupported }
  const method = msg.method
  const params = msg.params
  const first = (Array.isArray(params) ? params[0] : params) as Record<string, unknown> | null | undefined
  const [sites, network, open] = await Promise.all([connectedSites(), liveNetwork(), liveAccount()])
  // What the site was told when it connected, on the network the wallet is on now. A site is connected to one
  // account: while the wallet has another one open, the site counts as not connected until the person connects it.
  // With no record of which account is open (no wallet, or its data was deleted) nobody is connected: fail closed.
  // The window that signs checks the binding again itself, against the wallet, at the moment of signing.
  const told = sites[origin]
  const site =
    told && open && open.qor1 === told.qor1
      ? { ...told, name: open.name, pqcPublicKey: open.pqcPublicKey || told.pqcPublicKey, network }
      : null

  // Answers that need nobody.
  if (method === 'kannuki_accounts') return { result: site }
  if (method === 'kannuki_disconnect' || method === 'wallet_revokePermissions') {
    await setConnected(origin, null)
    void notify(tabId, 'accountsChanged', [])
    return { result: method === 'kannuki_disconnect' ? true : null }
  }
  if (method === 'eth_chainId') return { result: evmChainHex(network) }
  if (method === 'net_version') return { result: String(NETWORKS[network].evmChainId) }
  if (method === 'eth_accounts') return { result: site ? [site.evm] : [] }
  if (method === 'wallet_getPermissions')
    return { result: site ? [{ parentCapability: 'eth_accounts' }] : [] }
  if ((EVM_READS as readonly string[]).includes(method)) {
    if (method === 'eth_getTransactionReceipt' || method === 'eth_getTransactionByHash') {
      const ours = await sentCall(String(Array.isArray(params) ? params[0] : ''))
      if (ours) {
        if (method === 'eth_getTransactionReceipt') return { result: await receiptFor(ours) }
        return {
          result: {
            hash: ours.hash,
            from: ours.from,
            to: ours.to,
            blockNumber: ours.height === undefined ? null : hex(ours.height),
            input: '0x',
            value: '0x0',
            nonce: '0x0',
            gas: hex(ours.gasUsed ?? 0),
            gasPrice: '0x0',
            transactionIndex: ours.height === undefined ? null : '0x0',
            type: '0x0',
          },
        }
      }
    }
    return rpc(network, method, params)
  }

  const asks =
    (KANNUKI_METHODS as readonly string[]).includes(method) || (EVM_ASK as readonly string[]).includes(method)
  if (!asks) return { error: ERR.unsupported }

  // Asks that are already settled.
  if (method === 'eth_requestAccounts' && site) return { result: [site.evm] }
  if (method === 'wallet_switchEthereumChain' || method === 'wallet_addEthereumChain') {
    const target = EVM_CHAINS[String(first?.chainId ?? '').toLowerCase() as keyof typeof EVM_CHAINS]
    if (!target) return { error: ERR.unknownChain }
    if (target === network) return { result: null }
  }
  if (method === 'kannuki_switchNetwork') {
    if (first?.network !== 'testnet' && first?.network !== 'mainnet') return { error: ERR.badParams }
    if (first.network === network) return { result: { network } }
  }
  const connecting = method === 'kannuki_connect' || method === 'eth_requestAccounts'
  if (!connecting && !site) return { error: ERR.unauthorized }

  // One site can have a few requests waiting, not a pile of windows.
  if ((await pendingFrom(origin)) >= 3)
    return {
      error: {
        code: -32002,
        message: 'Kannuki already has requests from this site waiting. Answer those first.',
      },
    }
  // Everything else is the person's call, in the extension's own window.
  const id = crypto.randomUUID()
  await savePending({
    id,
    pageId: msg.id,
    tabId,
    origin,
    doc,
    favicon: sender.tab?.favIconUrl,
    method: method as AskMethod,
    params,
    at: Date.now(),
  })
  await chrome.windows.create({
    url: chrome.runtime.getURL(`/approve.html#/approve?id=${id}`),
    type: 'popup',
    width: 420,
    height: 740,
  })
  return { pending: true }
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('/app.html#/start') })
  })
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.kind !== 'kannuki-request') return
    handle(msg, sender).then(sendResponse, () => sendResponse({ error: ERR.unsupported }))
    return true
  })
  // A site was disconnected (from the wallet's own list, or with the wallet's data), or connected to another account
  // from one of its pages: every open page of that site hears it, not only the one that asked.
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[CONNECTED_KEY]
    if (area !== 'local' || !change) return
    type Told = { qor1?: string; evm?: string }
    const now = (change.newValue ?? {}) as Record<string, Told>
    const before = (change.oldValue ?? {}) as Record<string, Told>
    const gone = Object.keys(before).filter((o) => !(o in now))
    const moved = Object.keys(now).filter((o) => before[o]?.qor1 !== now[o]?.qor1)
    if (!gone.length && !moved.length) return
    Promise.all([chrome.tabs.query({}), liveAccount()]).then(([tabs, open]) => {
      for (const t of tabs) {
        if (t.id === undefined) continue
        for (const origin of gone) void notify(t.id, 'accountsChanged', [], origin)
        for (const origin of moved)
          void notify(
            t.id,
            'accountsChanged',
            open && open.qor1 === now[origin]?.qor1 ? [now[origin]?.evm] : [],
            origin,
          )
      }
    })
  })
  // Another account was opened in the wallet: a site connected to it hears its address, every other connected site
  // hears that it has no account now (it gets one when the person connects this account to it).
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[ACCOUNT_KEY]
    if (area !== 'local' || !change) return
    // No account open any more (the wallet's data was deleted) counts as a change too: every site loses its account.
    const now = (change.newValue as { qor1?: string } | undefined)?.qor1 ?? null
    if (now === ((change.oldValue as { qor1?: string } | undefined)?.qor1 ?? null)) return
    Promise.all([connectedSites(), chrome.tabs.query({})]).then(([sites, tabs]) => {
      for (const [origin, told] of Object.entries(sites))
        for (const t of tabs)
          if (t.id !== undefined)
            void notify(t.id, 'accountsChanged', told.qor1 === now ? [told.evm] : [], origin)
    })
  })
  // The wallet moved to the other network: tell every page, as an EVM wallet does.
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[NETWORK_KEY]
    if (area !== 'local' || !change || change.newValue === change.oldValue) return
    const chainId = evmChainHex(change.newValue === 'mainnet' ? 'mainnet' : 'testnet')
    chrome.tabs.query({}).then((tabs) => {
      for (const t of tabs) if (t.id !== undefined) void notify(t.id, 'chainChanged', chainId)
    })
  })
})
