'use client'

/**
 * An app like any other, using Kannuki's extension. It finds the wallets in this browser the standard way
 * (EIP-6963), connects, then asks for each kind of thing an app can ask for: a sign-in with both keys, a payment, any
 * QoreChain transaction, a contract call through an ordinary EVM library, an EVM sign-in. The code beside each
 * button is the code that runs. Everything shown comes back from the extension or from QoreChain.
 */
import { ArrowLeftRight, Check, Copy, ExternalLink, Loader2, LogOut, Play, X } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Hex } from 'viem'
import { BrandMark } from '@/components/brand/brand-mark'
import { Code } from '@/components/code'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { FEST_TOKENS, NETWORKS, QOR } from '@/lib/chain/network'
import type {
  ConnectedAccount,
  KannukiProvider,
  SendResult,
  SignedMessage,
  TransactionResult,
} from '@/lib/connect/protocol'

/** The public rob-me wallet: a real address to pay a cent of test QOR to, in both its forms. */
const PAY_TO = 'qor1w57dgyvjgmf20frvfa4653wklfhyx6lq65g926'
/** The same account's 0x form, lower-case (an address written in lower case needs no checksum). */
const PAY_TO_EVM = '0x753cd4119246d2a7a46c4f6baa45d6fa6e436be0' as Hex
const fUSD = FEST_TOKENS[0]
const FUSD_DENOM = `erc20:${fUSD.address}`

interface Announced {
  info: { uuid: string; name: string; icon: string; rdns: string }
  provider: KannukiProvider['ethereum']
}

const kannuki = (): KannukiProvider | null =>
  (window as unknown as { kannuki?: KannukiProvider }).kannuki ?? null

/** An address, shortened for a row: the first and last few characters. */
const shortAddress = (a: string, head = 10, tail = 6) =>
  a.length > head + tail + 1 ? `${a.slice(0, head)}…${a.slice(-tail)}` : a
const qor = (wei: bigint) =>
  (Number(wei / 10n ** 12n) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 4 })

// Loaded on demand: the page itself stays light, and each request pulls in only what it needs.
const chainReads = () => import('@/lib/chain/reads')
const evmLibrary = () => import('viem')

const CARD = 'rounded-[32px] bg-background p-6 sm:p-8 dark:ring-1 dark:ring-white/10'
const RUN =
  'inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-40'

type Outcome =
  | { tone: 'good'; title: string; lines?: { ok: boolean | null; text: string }[]; hash?: string }
  | { tone: 'bad'; title: string; text: string }
  | { tone: 'quiet'; title: string; text?: string }

const ACTIONS = [
  { id: 'signin', label: 'Sign in' },
  { id: 'pay', label: 'Pay' },
  { id: 'tx', label: 'Transaction' },
  { id: 'call', label: 'Contract call' },
  { id: 'evm', label: 'EVM sign-in' },
] as const
type ActionId = (typeof ACTIONS)[number]['id']

const TX_PRESETS = [
  { id: 'stake', label: 'Stake 1 QOR' },
  { id: 'swap', label: 'Swap 1 QOR to fUSD' },
  { id: 'two', label: 'Pay and stake in one' },
] as const
type PresetId = (typeof TX_PRESETS)[number]['id']

const CODE: Record<ActionId, string> = {
  signin: `const signed = await window.kannuki.request({
  method: 'kannuki_signMessage',
  params: { message: 'Sign in to example.org' },
})
// signed.signature     key one  (secp256k1)
// signed.pqcSignature  key two  (ML-DSA-87): check it against
//                      the key QoreChain has on record`,
  pay: `const paid = await window.kannuki.request({
  method: 'kannuki_send',
  params: { to: 'qor1…', amount: '0.01', memo: 'Order 42' },
})
// { status: 'included', hash } or { status: 'refused', reason }`,
  tx: `// Send, swap, stake, contract calls: protobuf-encoded however you like.
const result = await window.kannuki.request({
  method: 'kannuki_signAndBroadcast',
  params: {
    messages: [
      { typeUrl: '/cosmos.staking.v1beta1.MsgDelegate', value: bytes },
    ],
  },
})
// { status: 'included', hash, height, gasUsed }`,
  call: `// Ordinary EVM app code. \`provider\` came from EIP-6963.
const wallet = createWalletClient({ chain, transport: custom(provider) })
const hash = await wallet.writeContract({
  address: fUSD, abi: erc20Abi,
  functionName: 'approve', args: [spender, 1_000000n],
})
await publicClient.waitForTransactionReceipt({ hash })
// Sent on QoreChain's native lane, signed by both keys.
// No EVM window is opened.`,
  evm: `const signature = await provider.request({
  method: 'personal_sign',
  params: [message, address],
})
await verifyMessage({ address, message, signature }) // true`,
}

const FILES: Record<ActionId, string> = {
  signin: 'sign-in.ts',
  pay: 'pay.ts',
  tx: 'transaction.ts',
  call: 'contract-call.ts',
  evm: 'evm-sign-in.ts',
}

function Mark({ ok }: { ok: boolean | null }) {
  return ok === null ? (
    <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
  ) : ok ? (
    <Check className="mt-0.5 size-4 shrink-0 text-success" />
  ) : (
    <X className="mt-0.5 size-4 shrink-0 text-error" />
  )
}

function CopyText({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={() => navigator.clipboard?.writeText(text).then(() => setDone(true))}
      className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
    >
      {done ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
    </button>
  )
}

export function ConnectDemo() {
  const [wallets, setWallets] = useState<Announced[]>([])
  const [looked, setLooked] = useState(false)
  const [account, setAccount] = useState<ConnectedAccount | null>(null)
  const [protectedOnChain, setProtectedOnChain] = useState<boolean | null>(null)
  const [balance, setBalance] = useState<bigint | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState<ActionId>('signin')
  const [preset, setPreset] = useState<PresetId>('stake')
  const [message, setMessage] = useState('')
  const [results, setResults] = useState<Partial<Record<ActionId | 'connect', Outcome>>>({})
  const mine = useRef<Announced | null>(null)
  const [ours, setOurs] = useState<Announced | null>(null)

  const shown = useRef<string | null>(null)
  const leaving = useRef(false)
  const [lost, setLost] = useState(false)
  const refresh = useCallback(async () => {
    const acct = (await kannuki()
      ?.request({ method: 'kannuki_accounts' })
      .catch(() => null)) as ConnectedAccount | null
    // Another account, or none: what the last one was told no longer applies.
    if ((acct?.qor1 ?? null) !== shown.current) setResults({})
    // The account went away without this page asking for it: say why the wallet list is back.
    setLost(Boolean(shown.current) && !acct && !leaving.current)
    leaving.current = false
    shown.current = acct?.qor1 ?? null
    setAccount(acct ?? null)
  }, [])

  // The standard way an app finds wallets: ask, and each installed wallet announces itself.
  useEffect(() => {
    setMessage(
      `Sign in to ${window.location.host} at ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    )
    const seen = new Map<string, Announced>()
    const onAnnounce = (e: Event) => {
      const d = (e as CustomEvent<Announced>).detail
      if (!d?.info?.rdns) return
      seen.set(d.info.rdns, d)
      if (d.info.rdns === 'xyz.kannuki') {
        mine.current = d
        setOurs(d)
      }
      setWallets([...seen.values()].sort((a) => (a.info.rdns === 'xyz.kannuki' ? -1 : 1)))
    }
    window.addEventListener('eip6963:announceProvider', onAnnounce)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    void refresh()
    const t = setTimeout(() => {
      window.dispatchEvent(new Event('eip6963:requestProvider'))
      void refresh()
      setLooked(true)
    }, 700)
    return () => {
      window.removeEventListener('eip6963:announceProvider', onAnnounce)
      clearTimeout(t)
    }
  }, [refresh])

  // The wallet tells the app when the account or the network changes, like any EVM wallet.
  useEffect(() => {
    const p = ours?.provider
    if (!p) return
    const again = () => void refresh()
    p.on('accountsChanged', again)
    p.on('chainChanged', again)
    return () => {
      p.removeListener('accountsChanged', again)
      p.removeListener('chainChanged', again)
    }
  }, [refresh, ours])

  // What QoreChain says about the connected account: its second key and its balance (read through the wallet).
  useEffect(() => {
    setProtectedOnChain(null)
    setBalance(null)
    if (!account) return
    chainReads()
      .then((m) => m.keyTwoStatus(NETWORKS[account.network], account.qor1))
      .then((k) =>
        setProtectedOnChain(
          Boolean(k.registered && k.publicKeyHex?.toLowerCase() === account.pqcPublicKey.toLowerCase()),
        ),
      )
      .catch(() => setProtectedOnChain(null))
    mine.current?.provider
      .request({ method: 'eth_getBalance', params: [account.evm, 'latest'] })
      .then((hex) => setBalance(BigInt(hex as string)))
      .catch(() => {})
  }, [account])

  const has = Boolean(ours)
  const net = NETWORKS[account?.network ?? 'testnet']
  const put = (id: ActionId | 'connect', o: Outcome) => setResults((r) => ({ ...r, [id]: o }))
  const failed = (id: ActionId | 'connect', e: unknown) => {
    // A library between the app and the wallet wraps the wallet's answer (viem nests it under `cause`): the wallet's
    // own code and its own sentence are the innermost ones.
    let code: number | undefined
    let text =
      e instanceof Error
        ? ((e as { shortMessage?: string }).shortMessage ?? e.message)
        : 'Something went wrong.'
    for (let c: unknown = e, i = 0; c && i < 6; c = (c as { cause?: unknown }).cause, i++) {
      const x = c as { code?: unknown; message?: unknown }
      if (typeof x.code === 'number') {
        code = x.code
        if (typeof x.message === 'string' && x.message) text = x.message
      }
    }
    put(
      id,
      code === 4001
        ? { tone: 'quiet', title: 'You declined it in Kannuki' }
        : { tone: 'bad', title: 'Not done', text },
    )
  }
  const txOutcome = (r: TransactionResult | SendResult): Outcome =>
    r.status === 'included'
      ? { tone: 'good', title: 'Included in a block', hash: r.hash }
      : r.status === 'unknown'
        ? { tone: 'good', title: 'Sent, waiting for a block', hash: r.hash }
        : {
            tone: 'bad',
            title: r.status === 'failed' ? 'It ran and failed' : 'QoreChain refused it',
            text: r.reason,
          }

  async function run(id: ActionId | 'connect', fn: () => Promise<void>) {
    setBusy(id)
    setResults((r) => ({ ...r, [id]: undefined }))
    try {
      await fn()
    } catch (e) {
      failed(id, e)
    } finally {
      setBusy(null)
    }
  }

  const connect = () =>
    run('connect', async () => {
      // An EVM app's connect call, on the provider the wallet announced.
      await mine.current?.provider.request({ method: 'eth_requestAccounts' })
      await refresh()
    })

  const switchNetwork = () =>
    run('connect', async () => {
      if (!account) return
      const to = account.network === 'testnet' ? 'mainnet' : 'testnet'
      await mine.current?.provider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: `0x${NETWORKS[to].evmChainId.toString(16)}` }],
      })
      await refresh()
    })

  const signIn = () =>
    run('signin', async () => {
      const p = kannuki()
      if (!p || !account) return
      const s: SignedMessage = await p.request({ method: 'kannuki_signMessage', params: { message } })
      const { verifySignedMessage } = await import('@/lib/connect/sign')
      const checks = verifySignedMessage(s)
      put('signin', {
        tone: 'good',
        title: 'Signed with both keys',
        lines: [
          { ok: checks.classical, text: 'Key one’s signature checks out (secp256k1).' },
          { ok: checks.postQuantum, text: 'The second key’s signature checks out (ML-DSA-87).' },
          { ok: null, text: 'Asking QoreChain which second key it has for this account…' },
        ],
      })
      // Is the key that signed the one QoreChain has on record for this account?
      const { keyTwoStatus } = await chainReads()
      const k = await keyTwoStatus(NETWORKS[account.network], account.qor1).catch(() => null)
      const onChain = Boolean(k?.registered && k.publicKeyHex?.toLowerCase() === s.pqcPublicKey.toLowerCase())
      put('signin', {
        tone: 'good',
        title: 'Signed with both keys',
        lines: [
          { ok: checks.classical, text: 'Key one’s signature checks out (secp256k1).' },
          { ok: checks.postQuantum, text: 'The second key’s signature checks out (ML-DSA-87).' },
          {
            ok: onChain,
            text: onChain
              ? 'The second key is the one QoreChain has registered for this account.'
              : 'QoreChain has no such second key for this account yet (it registers with the first funds).',
          },
        ],
      })
    })

  const pay = () =>
    run('pay', async () => {
      const r = await kannuki()?.request({
        method: 'kannuki_send',
        params: { to: PAY_TO, amount: '0.01', memo: 'Connect demo' },
      })
      if (r) put('pay', txOutcome(r))
    })

  const anyTransaction = () =>
    run('tx', async () => {
      const p = kannuki()
      if (!p || !account) return
      const n = NETWORKS[account.network]
      const [{ stakeMsgs, validators }, { ammSwapExactIn, bankSend }, { registry }] = await Promise.all([
        import('@/lib/chain/staking'),
        import('@/lib/chain/msgs'),
        import('@/lib/chain/registry'),
      ])
      const first = (await validators(n))[0]
      if (!first) throw new Error('QoreChain returned no validators just now.')
      const stake = stakeMsgs(account.qor1, first.address, 1_000_000n, 0).msgs
      let msgs = stake
      if (preset === 'swap') {
        const [{ listPools }, { quoteExactIn }] = await Promise.all([
          import('@/lib/chain/swap'),
          chainReads(),
        ])
        const pool = (await listPools(n)).find(
          (x) => [x.a, x.b].includes(QOR.denom) && [x.a, x.b].includes(FUSD_DENOM),
        )
        if (!pool) throw new Error('The QOR and fUSD pool is on testnet only.')
        const quote = await quoteExactIn(n, pool.id, QOR.denom, 1_000_000n)
        const minOut = ((quote.amountOut * 97n) / 100n).toString()
        msgs = [
          ammSwapExactIn(account.qor1, pool.id, { denom: QOR.denom, amount: '1000000' }, FUSD_DENOM, minOut),
        ]
      }
      if (preset === 'two')
        msgs = [bankSend(account.qor1, PAY_TO, [{ denom: QOR.denom, amount: '10000' }]), ...stake]
      // Encode each message to its protobuf bytes: this is all the wallet needs.
      const messages = msgs.map((m) => {
        const any = registry().encodeAsAny(m)
        return { typeUrl: any.typeUrl, value: any.value }
      })
      const r = await p.request({
        method: 'kannuki_signAndBroadcast',
        params: { messages, memo: 'Connect demo' },
      })
      put('tx', txOutcome(r))
    })

  const contractCall = () =>
    run('call', async () => {
      const provider = mine.current?.provider
      if (!provider || !account) return
      const {
        createPublicClient,
        createWalletClient,
        custom,
        defineChain,
        erc20Abi,
        formatUnits,
        parseUnits,
      } = await evmLibrary()
      const chain = defineChain({
        id: NETWORKS[account.network].evmChainId,
        name: account.network === 'mainnet' ? 'QoreChain' : 'QoreChain Testnet',
        nativeCurrency: { name: 'QOR', symbol: 'QOR', decimals: 18 },
        rpcUrls: { default: { http: [NETWORKS[account.network].evm[0] as string] } },
      })
      const me = account.evm as Hex
      const spender = PAY_TO_EVM
      const wallet = createWalletClient({ account: me, chain, transport: custom(provider) })
      const reader = createPublicClient({ chain, transport: custom(provider) })
      const hash = await wallet.writeContract({
        address: fUSD.address,
        abi: erc20Abi,
        functionName: 'approve',
        args: [spender, parseUnits('1', fUSD.decimals)],
      })
      put('call', {
        tone: 'good',
        title: 'Sent',
        hash,
        lines: [{ ok: null, text: 'Waiting for the receipt, the way an EVM app does…' }],
      })
      const receipt = await reader.waitForTransactionReceipt({ hash, timeout: 60_000 })
      // Read the contract back: it only changed if it saw this account's own 0x address as the caller.
      const allowance = await reader.readContract({
        address: fUSD.address,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [me, spender],
      })
      put('call', {
        tone: 'good',
        title: receipt.status === 'success' ? 'The contract call landed' : 'The call ran and failed',
        hash,
        lines: [
          { ok: receipt.status === 'success', text: `Receipt: block ${receipt.blockNumber.toString()}.` },
          {
            ok: allowance > 0n,
            text: `fUSD now says the spender may take ${formatUnits(allowance, fUSD.decimals)} fUSD from you: the contract saw your own address as the caller.`,
          },
        ],
      })
    })

  const evmSignIn = () =>
    run('evm', async () => {
      const provider = mine.current?.provider
      if (!provider || !account) return
      const signature = (await provider.request({
        method: 'personal_sign',
        params: [message, account.evm],
      })) as Hex
      const { verifyMessage } = await evmLibrary()
      const ok = await verifyMessage({ address: account.evm as Hex, message, signature })
      put('evm', {
        tone: 'good',
        title: 'Signed',
        lines: [
          { ok, text: `The signature recovers to ${shortAddress(account.evm)}, your address.` },
          { ok: null, text: 'It is key one alone, so on QoreChain it can’t move anything.' },
        ],
      })
    })

  const RUNNERS: Record<ActionId, { go: () => void; label: string; blurb: string; title: string }> = {
    signin: {
      go: signIn,
      label: 'Sign in with Kannuki',
      title: 'Prove it with both keys',
      blurb:
        'Both keys sign the same text and this page checks both: a phished seed phrase can only make the first.',
    },
    pay: {
      go: pay,
      label: 'Pay 0.01 QOR',
      title: 'Ask for a payment',
      blurb: 'One call. The wallet shows the amount, the recipient and the fee, and sends it with both keys.',
    },
    tx: {
      go: anyTransaction,
      label: 'Ask Kannuki to sign it',
      title: 'Ask for a QoreChain transaction',
      blurb: 'The app sends the messages; the wallet decodes them itself and says what each step does.',
    },
    call: {
      go: contractCall,
      label: 'Approve 1 fUSD',
      title: 'Call a contract from EVM code',
      blurb: 'Plain viem, unchanged: the call goes out on the native lane with both keys, no EVM window.',
    },
    evm: {
      go: evmSignIn,
      label: 'Sign with personal_sign',
      title: 'The sign-in EVM apps already use',
      blurb:
        'For apps that only know Ethereum’s sign-in: it works, and the wallet says plainly it is one key.',
    },
  }
  const active = RUNNERS[tab]
  const result = results[tab]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start">
      {/* The wallet: found, connected, on which network. */}
      <section className={`${CARD} min-w-0 lg:sticky lg:top-24`}>
        {account ? (
          <>
            <div className="flex items-center gap-3.5">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-foreground text-lg font-bold text-background">
                {account.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[19px] leading-tight font-semibold">{account.name}</p>
                <p className="flex items-center gap-1.5 text-sm text-success">
                  <span className="size-2 rounded-full bg-success" /> Connected to Kannuki
                </p>
              </div>
            </div>
            <ul className="mt-5 space-y-2">
              <li className="flex items-center gap-2.5 rounded-2xl bg-surface py-2 pr-2 pl-3.5">
                <NetworkLogo size={24} />
                <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
                  {shortAddress(account.qor1, 12, 8)}
                </span>
                <CopyText text={account.qor1} label="the qor1 address" />
              </li>
              <li className="flex items-center gap-2.5 rounded-2xl bg-surface py-2 pr-2 pl-3.5">
                <NetworkLogo size={24} evm />
                <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
                  {shortAddress(account.evm, 10, 8)}
                </span>
                <CopyText text={account.evm} label="the 0x address" />
              </li>
            </ul>
            <dl className="mt-4 divide-y text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-muted-foreground">Network</dt>
                <dd className="flex items-center gap-1.5 font-medium">
                  <NetworkLogo size={18} />
                  QoreChain {account.network === 'mainnet' ? 'Mainnet' : 'Testnet'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-muted-foreground">Balance</dt>
                <dd className="flex items-center gap-1.5 font-medium tabular">
                  {balance !== null && <NetworkLogo size={18} />}
                  {balance === null ? '…' : `${qor(balance)} QOR`}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-muted-foreground">Second key on QoreChain</dt>
                <dd className={`font-medium ${protectedOnChain ? 'text-success' : ''}`}>
                  {protectedOnChain === null ? '…' : protectedOnChain ? 'Registered' : 'Not yet'}
                </dd>
              </div>
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={switchNetwork}
                disabled={busy !== null}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold transition-colors hover:bg-surface-2 disabled:opacity-40"
              >
                <ArrowLeftRight className="size-4" />
                {account.network === 'testnet' ? 'Mainnet' : 'Testnet'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  leaving.current = true
                  await kannuki()?.request({ method: 'kannuki_disconnect' })
                  setResults({})
                  await refresh()
                }}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold transition-colors hover:bg-surface-2"
              >
                <LogOut className="size-4" /> Disconnect
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-[24px] leading-tight font-medium tracking-tight">Connect a wallet</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              The wallets this browser announced to the page, the way any app’s list is filled.
            </p>
            <ul className="mt-5 space-y-2">
              {!has && looked && (
                <li className="flex items-center gap-3.5 rounded-2xl bg-surface p-3.5">
                  {/* biome-ignore lint/performance/noImgElement: the extension's own icon */}
                  <img src="/icon-128.png" alt="" width={40} height={40} className="size-10 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Kannuki</span>
                    <span className="block text-[13px] text-muted-foreground">Not in this browser yet</span>
                  </span>
                  <Link
                    href={'/docs/extension' as Route}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground"
                  >
                    <BrandMark name="chrome" className="size-3.5" /> Get it
                  </Link>
                </li>
              )}
              {wallets.map((w) => {
                const ours = w.info.rdns === 'xyz.kannuki'
                return (
                  <li key={w.info.rdns}>
                    <button
                      type="button"
                      onClick={ours ? connect : undefined}
                      disabled={!ours || busy !== null}
                      className={`flex w-full items-center gap-3.5 rounded-2xl p-3.5 text-left ${ours ? 'bg-surface transition-colors hover:bg-surface-2' : 'opacity-55'}`}
                    >
                      {/* biome-ignore lint/performance/noImgElement: the icon each wallet announces for itself */}
                      <img src={w.info.icon} alt="" width={40} height={40} className="size-10 rounded-xl" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{w.info.name}</span>
                        <span className="block truncate font-mono text-[11px] text-muted-foreground">
                          {w.info.rdns}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-success-muted px-2.5 py-1 text-[11px] font-bold tracking-wide text-success uppercase">
                        Installed
                      </span>
                    </button>
                  </li>
                )
              })}
              {!looked && wallets.length === 0 && (
                <li className="h-[68px] animate-pulse rounded-2xl bg-surface" aria-busy="true" />
              )}
            </ul>
            {has && (
              <p className="mt-4 text-[13px] text-muted-foreground">
                {busy === 'connect'
                  ? 'Kannuki opened its own window: answer it there.'
                  : lost
                    ? 'Kannuki has another account open now, or this site was disconnected there. Pick Kannuki to connect again.'
                    : 'Pick Kannuki to connect.'}
              </p>
            )}
          </>
        )}
        {results.connect && results.connect.tone !== 'good' && (
          <p className="mt-4 rounded-2xl bg-warning-muted px-4 py-3 text-sm font-medium text-warning">
            {results.connect.title}
            {'text' in results.connect && results.connect.text ? `: ${results.connect.text}` : ''}
          </p>
        )}
      </section>

      {/* What the app can ask for: one thing open at a time, the code beside it. */}
      <section className={`${CARD} min-w-0`}>
        <div
          role="tablist"
          aria-label="What an app can ask for"
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-36px),transparent)] [scrollbar-width:none] sm:pr-1 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
        >
          {ACTIONS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={tab === a.id}
              onClick={(e) => {
                setTab(a.id)
                e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
              }}
              className={`h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap transition-colors ${tab === a.id ? 'bg-primary text-primary-foreground' : 'bg-surface hover:bg-surface-2'}`}
            >
              {a.label}
              {results[a.id]?.tone === 'good' && <Check className="ml-1.5 inline size-3.5" />}
            </button>
          ))}
        </div>

        <h2 className="mt-7 text-[28px] leading-tight font-medium tracking-[-0.03em]">{active.title}</h2>
        <p className="mt-2 max-w-xl text-[17px] text-muted-foreground">{active.blurb}</p>

        {(tab === 'signin' || tab === 'evm') && (
          <label className="mt-5 block max-w-xl">
            <span className="text-sm text-muted-foreground">The message this app asks you to sign</span>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              className="mt-1 w-full resize-none rounded-xl bg-surface px-4 py-3 text-[15px] leading-snug outline-none focus:ring-2 focus:ring-ring sm:[field-sizing:content]"
            />
          </label>
        )}
        {tab === 'tx' && (
          <div className="mt-5 flex flex-wrap gap-2">
            {TX_PRESETS.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={preset === x.id}
                onClick={() => setPreset(x.id)}
                className={`h-10 rounded-full px-4 text-sm font-semibold transition-colors ${preset === x.id ? 'bg-foreground text-background' : 'bg-surface hover:bg-surface-2'}`}
              >
                {x.label}
              </button>
            ))}
          </div>
        )}

        <div className="mt-5">
          <Code code={CODE[tab]} title={FILES[tab]} />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={active.go} disabled={!account || busy !== null} className={RUN}>
            {busy === tab ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Play className="size-4 fill-current" />
            )}
            {busy === tab ? 'Answer it in Kannuki…' : active.label}
          </button>
          {!account &&
            (has ? (
              <button
                type="button"
                onClick={connect}
                disabled={busy !== null}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-surface px-5 text-[15px] font-semibold transition-colors hover:bg-surface-2 disabled:opacity-50"
              >
                Connect Kannuki first
              </button>
            ) : (
              <Link href={'/docs/extension' as Route} className="text-sm font-semibold text-link">
                Install the extension to run this →
              </Link>
            ))}
        </div>

        {result && (
          <div
            ref={(el) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}
            className={`mt-5 rounded-3xl p-5 ${result.tone === 'good' ? 'bg-success-muted' : result.tone === 'bad' ? 'bg-error-muted' : 'bg-surface'}`}
          >
            <p
              className={`font-semibold ${result.tone === 'good' ? 'text-success' : result.tone === 'bad' ? 'text-error' : ''}`}
            >
              {result.title}
            </p>
            {'text' in result && result.text && (
              <p className="mt-1 text-[15px] [overflow-wrap:anywhere]">{result.text}</p>
            )}
            {'lines' in result && result.lines && (
              <ul className="mt-3 space-y-2">
                {result.lines.map((l) => (
                  <li key={l.text} className="flex items-start gap-2.5 text-[15px]">
                    <Mark ok={l.ok} /> <span>{l.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {'hash' in result && result.hash && (
              <a
                href={net.explorerTx(result.hash.replace(/^0x/, '').toUpperCase())}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 font-mono text-[13px] font-medium text-link"
              >
                {result.hash.replace(/^0x/, '').toUpperCase().slice(0, 20)}… on the explorer
                <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
