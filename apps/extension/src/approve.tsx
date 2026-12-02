import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  Check,
  CircleSlash,
  ExternalLink,
  FileCode2,
  Globe,
  KeyRound,
  ListChecks,
  PenLine,
  Send,
  ShieldCheck,
  ShieldX,
  Unplug,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { type Hex, hexToBytes } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { Logo } from '@/components/brand/gate-mark'
import { NetworkLogo } from '@/components/wallet/network-logo'
import { ReviewDetails } from '@/components/wallet/review-details'
import { TokenIcon } from '@/components/wallet/token-icon'
import { Notice, PrimaryButton, SecondaryButton } from '@/features/start/ui'
import { CONDITIONS } from '@/lib/availability/conditions'
import { shortAddress } from '@/lib/chain/account'
import { bankSend, evmCall } from '@/lib/chain/msgs'
import { FEST_TOKENS, feeFor, GAS, type NetworkId, QOR } from '@/lib/chain/network'
import { evmRpc } from '@/lib/chain/rest'
import { validators } from '@/lib/chain/staking'
import { signAndSend, type TxOutcome } from '@/lib/chain/tx'
import {
  type ConnectedAccount,
  ERR,
  EVM_CHAINS,
  evmChainHex,
  messageToSign,
  type SendRequest,
  type SendResult,
  type TransactionRequest,
  type TransactionResult,
} from '@/lib/connect/protocol'
import {
  cleanMemo,
  crossVmGas,
  describeCall,
  readEvmTransaction,
  readPersonalMessage,
  readTransaction,
  signInDomain,
} from '@/lib/connect/requests'
import { signMessageWith } from '@/lib/connect/sign'
import { formatAmount, parseAmount } from '@/lib/format'
import { PasskeyError } from '@/lib/keys/passkey'
import { useProtection } from '@/lib/queries'
import { evmToQor1, parseRecipient } from '@/lib/recipients'
import { QOR_IDENTITY, tokenIdentity } from '@/lib/tokens'
import { useWithLock } from '@/lib/wallet/lock-label'
import { useWallet } from '@/lib/wallet/wallet-context'
import { useSearchParams } from '../shims/next-navigation'
import { useConnectedTo, useWithBound } from './bound'
import {
  dropPending,
  mirrorNetwork,
  type PendingRequest,
  saveCall,
  setConnected,
  takePending,
} from './connect-store'
import { openInTab } from './routes'

const TEN_MINUTES = 10 * 60_000

/**
 * The window a site's request opens. It says which site is asking (as Chrome reports it), what exactly it asks for,
 * and waits for the person. Closing the window is the same as declining.
 */
export function ApproveRequest() {
  const { status, account, wallet, net, network, lookOnly, setNetwork } = useWallet()
  const withLock = useWithLock()
  const id = useSearchParams().get('id')
  const [req, setReq] = useState<PendingRequest | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const answered = useRef(false)
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  // For an EVM app's plain transfer: is the destination a contract? (Asked before anything is shown to approve.)
  const transferTo = useMemo(() => {
    if (req?.method !== 'eth_sendTransaction') return null
    const t = readEvmTransaction(req.params)
    return t.kind === 'transfer' ? t.to : null
  }, [req])
  const code = useQuery({
    queryKey: ['evm-code', net.id, transferTo],
    queryFn: () => evmRpc<string>(net, 'eth_getCode', [transferTo, 'latest']),
    enabled: Boolean(transferTo),
    retry: 1,
  })
  // The account this site is connected to (a site is connected to one account), kept live while the window is open.
  const connectedTo = useConnectedTo(req?.origin)
  const withBound = useWithBound(req)

  useEffect(() => {
    if (!id) return setReq(null)
    takePending(id).then((r) => {
      if (r && Date.now() - r.at >= TEN_MINUTES) {
        // Too old to act on: tell the site, so its request doesn't wait forever.
        void chrome.tabs
          .sendMessage(r.tabId, {
            kind: 'kannuki-result',
            id: r.pageId,
            doc: r.doc,
            origin: r.origin,
            error: { code: 4001, message: 'The request waited too long and was closed. Ask again.' },
          })
          .catch(() => {})
        void dropPending(r.id)
        return setReq(null)
      }
      setReq(r)
    })
  }, [id])

  // Closing the window without choosing declines the request, so the site isn't left waiting.
  useEffect(() => {
    if (!req) return
    const decline = () => {
      if (answered.current) return
      void chrome.tabs.sendMessage(req.tabId, {
        kind: 'kannuki-result',
        id: req.pageId,
        doc: req.doc,
        origin: req.origin,
        error: ERR.rejected,
      })
      void dropPending(req.id)
    }
    window.addEventListener('pagehide', decline)
    return () => window.removeEventListener('pagehide', decline)
  }, [req])

  async function reply(body: { result: unknown } | { error: { code: number; message: string } }) {
    if (!req) return
    answered.current = true
    await chrome.tabs
      .sendMessage(req.tabId, {
        kind: 'kannuki-result',
        id: req.pageId,
        doc: req.doc,
        origin: req.origin,
        ...body,
      })
      .catch(() => {})
    await dropPending(req.id)
    window.close()
  }
  /** Tell the asking page something changed, the way an EVM wallet does (accountsChanged, chainChanged). */
  const tell = (event: string, data: unknown) =>
    req
      ? chrome.tabs
          .sendMessage(req.tabId, { kind: 'kannuki-event', event, data, origin: req.origin, doc: req.doc })
          .catch(() => {})
      : Promise.resolve()

  if (req === undefined || status === 'loading') {
    return (
      <Shell>
        <div className="h-24 animate-pulse rounded-3xl bg-surface" aria-busy="true" />
      </Shell>
    )
  }
  if (req === null) {
    return (
      <Shell>
        <h1 className="font-display text-[26px] leading-tight">This request has gone</h1>
        <p className="mt-2 text-muted-foreground">
          It was answered already, or it waited too long. Ask again from the site.
        </p>
        <div className="mt-auto pt-8">
          <SecondaryButton onClick={() => window.close()}>Close</SecondaryButton>
        </div>
      </Shell>
    )
  }
  if (status === 'none' || !account || !wallet || lookOnly) {
    return (
      <Shell site={req}>
        <h1 className="font-display text-[26px] leading-tight">Make your wallet first</h1>
        <p className="mt-2 text-muted-foreground">
          This site asked to use Kannuki, and there’s no wallet in this extension yet.
        </p>
        <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-8 pb-5">
          <PrimaryButton
            onClick={() => {
              void reply({ error: ERR.noWallet })
              openInTab('/start')
            }}
          >
            Set up Kannuki
          </PrimaryButton>
          <SecondaryButton onClick={() => reply({ error: ERR.rejected })}>Not now</SecondaryButton>
        </div>
      </Shell>
    )
  }

  const told: ConnectedAccount = {
    name: account.name,
    qor1: account.qor1,
    evm: account.evm,
    pqcPublicKey: account.pqPublicKeyHex,
    network,
  }
  const cancelled = (e: unknown) => e instanceof PasskeyError && e.kind === 'cancelled'

  /** What QoreChain's answer means, in the words the wallet uses everywhere. */
  const refusalText = (out: Extract<TxOutcome, { status: 'refused' | 'failed' }>) =>
    CONDITIONS[out.refusal.condition as keyof typeof CONDITIONS]?.copy ??
    `QoreChain refused it (${out.refusal.codespace} ${out.refusal.code}).`
  const unprotected =
    protection.data === 'none' || protection.data === 'other' ? 'This account isn’t protected yet.' : null
  const networkName = network === 'mainnet' ? 'QoreChain mainnet (real QOR)' : 'QoreChain testnet'
  const evmApp = !req.method.startsWith('kannuki_')

  const connecting = req.method === 'kannuki_connect' || req.method === 'eth_requestAccounts'
  // Nothing is shown to approve until the window knows which account this site is connected to.
  if (!connecting && connectedTo === undefined) {
    return (
      <Shell site={req}>
        <div className="h-24 animate-pulse rounded-3xl bg-surface" aria-busy="true" />
      </Shell>
    )
  }
  // The site was disconnected after it asked (from the wallet's list, or by the site itself in another tab).
  if (!connecting && connectedTo === null) {
    return (
      <Stopped
        site={req}
        Icon={Unplug}
        title="This site isn’t connected"
        onClose={() => reply({ error: ERR.unauthorized })}
      >
        It was disconnected while this request waited. Connect it again from the site.
      </Stopped>
    )
  }
  // The wallet moved to another account after the site asked: nothing is signed with an account the site never saw.
  if (!connecting && connectedTo && connectedTo.qor1 !== account.qor1) {
    return (
      <Stopped
        site={req}
        Icon={Users}
        title="Another account is open"
        onClose={() => reply({ error: ERR.unauthorized })}
      >
        This site is connected to {connectedTo.name}, and Kannuki has {account.name} open. Open{' '}
        {connectedTo.name} and ask again, or connect {account.name} from the site.
      </Stopped>
    )
  }

  if (connecting) {
    return (
      <Shell site={req}>
        <h1 className="font-display text-[26px] leading-tight">Connect to this site?</h1>
        <AccountRow name={account.name} qor1={account.qor1} />
        <ul className="mt-5 space-y-3 text-[15px]">
          <Line Icon={Check}>It will see your address and your second key’s public half.</Line>
          <Line Icon={ShieldCheck}>
            It can’t move anything. Every signature is asked for here, one at a time.
          </Line>
        </ul>
        <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-8 pb-5">
          <PrimaryButton
            onClick={async () => {
              await setConnected(req.origin, told)
              await tell('accountsChanged', [told.evm])
              await tell('connect', { chainId: evmChainHex(network) })
              await reply({ result: evmApp ? [told.evm] : told })
            }}
          >
            Connect
          </PrimaryButton>
          <SecondaryButton onClick={() => reply({ error: ERR.rejected })}>Decline</SecondaryButton>
        </div>
      </Shell>
    )
  }

  if (req.method === 'kannuki_signMessage') {
    const message = String((req.params as { message?: unknown } | null)?.message ?? '')
    const tooLong = message.length > 4000
    return (
      <Shell site={req}>
        <h1 className="flex items-center gap-2 font-display text-[26px] leading-tight">
          <PenLine className="size-6" /> Sign this message?
        </h1>
        <pre className="mt-4 max-h-[190px] overflow-auto rounded-2xl bg-surface p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
          {messageToSign(req.origin, message)}
        </pre>
        <p className="mt-3 text-sm text-muted-foreground">
          Both your keys sign exactly this text. It proves the account is yours and moves nothing.
        </p>
        <AccountRow name={account.name} qor1={account.qor1} />
        <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-6 pb-5">
          {error && <Notice tone="error">{error}</Notice>}
          {(!message || tooLong) && (
            <Notice tone="warning">
              {message ? 'This message is too long to sign.' : 'The site sent an empty message.'}
            </Notice>
          )}
          <PrimaryButton
            busy={busy}
            disabled={!message || tooLong}
            onClick={async () => {
              setBusy(true)
              setError(null)
              try {
                const signed = await withBound(async (acct) => signMessageWith(acct, req.origin, message))
                await reply({ result: signed })
              } catch (e) {
                setError(
                  cancelled(e) ? 'Face ID was closed. Nothing was signed.' : 'Nothing was signed. Try again.',
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            {withLock('Sign')}
          </PrimaryButton>
          <SecondaryButton disabled={busy} onClick={() => reply({ error: ERR.rejected })}>
            Decline
          </SecondaryButton>
        </div>
      </Shell>
    )
  }

  // An EVM app's transaction: a contract call, a plain transfer, or something Kannuki won't do for a site.
  const evmTx =
    req.method === 'eth_sendTransaction'
      ? readEvmTransaction(req.params, { evm: account.evm, chainHex: evmChainHex(network) })
      : null
  if (evmTx?.kind === 'no') {
    return (
      <Stopped
        site={req}
        refused
        title={evmTx.title ?? 'Kannuki won’t send this'}
        onClose={() => reply({ error: { code: 4200, message: evmTx.reason } })}
      >
        {evmTx.say ?? evmTx.reason}
      </Stopped>
    )
  }
  if (evmTx?.kind === 'call') {
    return (
      <ContractCall
        site={req}
        to={evmTx.to}
        data={evmTx.data}
        blocked={unprotected}
        onDecline={() => reply({ error: ERR.rejected })}
        onDone={reply}
      />
    )
  }

  // An EVM app "sending QOR" to a contract expects the contract's own code to run and credit it. Kannuki would send
  // a plain transfer instead (a call that carries QOR needs an EVM window), so the contract would never see it:
  // refused, and refused too when QoreChain can't say whether the address is a contract.
  if (evmTx?.kind === 'transfer' && (code.isLoading || code.isFetching) && code.data === undefined) {
    return (
      <Shell site={req}>
        <div className="h-24 animate-pulse rounded-3xl bg-surface" aria-busy="true" />
      </Shell>
    )
  }
  if (evmTx?.kind === 'transfer' && code.data !== '0x') {
    const reason =
      code.data === undefined
        ? 'QoreChain didn’t answer, so Kannuki couldn’t check where this payment goes.'
        : 'This payment goes to a contract. Paying a contract means calling it with QOR attached, which needs an open EVM window, so Kannuki won’t do it for a site.'
    return (
      <Stopped
        site={req}
        refused
        title={
          code.data === undefined ? 'Couldn’t check this payment' : 'A site can’t pay a contract this way'
        }
        onClose={() => reply({ error: { code: 4200, message: reason } })}
      >
        {code.data === undefined
          ? 'QoreChain didn’t answer. Ask again in a moment.'
          : 'A plain transfer would never reach the contract’s own code, and a call with QOR attached needs an open EVM window.'}
      </Stopped>
    )
  }

  if (req.method === 'kannuki_send' || evmTx?.kind === 'transfer') {
    const p: Partial<SendRequest> =
      evmTx?.kind === 'transfer'
        ? { to: evmToQor1(evmTx.to), amount: formatAmount(evmTx.uqor, QOR.decimals).replace(/,/g, '') }
        : ((req.params ?? {}) as Partial<SendRequest>)
    const to = parseRecipient(String(p.to ?? ''))
    const qor1 = to.ok === true && to.recipient.kind === 'qor' ? to.recipient.qor1 : null
    const amount = parseAmount(String(p.amount ?? ''), QOR.decimals)
    const fee = BigInt(feeFor(GAS.bankSend).amount[0]?.amount ?? '0')
    const bad = !qor1
      ? 'The site gave an address Kannuki doesn’t recognise.'
      : !amount || amount <= 0n
        ? 'The site gave an amount Kannuki can’t read.'
        : unprotected
    return (
      <Shell site={req}>
        <h1 className="flex items-center gap-2 font-display text-[26px] leading-tight">
          <Send className="size-6" /> Send this payment?
        </h1>
        <p className="mt-3 flex items-center gap-2.5 font-display text-[40px] leading-none">
          <Mark symbol="QOR" size={34} />
          <span>
            {amount ? formatAmount(amount, QOR.decimals) : '?'} <span className="text-[22px]">QOR</span>
          </span>
        </p>
        <dl className="mt-4 divide-y rounded-2xl bg-surface text-sm">
          <Row k="To" v={qor1 ?? String(p.to ?? '').slice(0, 60)} mono whole />
          <Row k="From" v={`${account.name} · ${shortAddress(account.qor1)}`} />
          <Row k="Network fee" v={`${formatAmount(fee, QOR.decimals)} QOR`} mark={<Mark symbol="QOR" />} />
          <Row k="Network" v={networkName} mark={<NetworkLogo size={18} />} />
          {cleanMemo(p.memo) ? <Row k="Note from the site" v={cleanMemo(p.memo) ?? ''} /> : null}
        </dl>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <KeyRound className="mt-0.5 size-4 shrink-0" /> Signed with both keys. QoreChain checks both.
        </p>
        <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-6 pb-5">
          {error && <Notice tone="error">{error}</Notice>}
          {bad && <Blocked reason={bad} />}
          <PrimaryButton
            busy={busy}
            disabled={Boolean(bad) || protection.data === undefined}
            onClick={async () => {
              if (!qor1 || !amount) return
              setBusy(true)
              setError(null)
              try {
                const out = await withBound((acct) =>
                  signAndSend(
                    net,
                    acct,
                    [bankSend(acct.cosmos, qor1, [{ denom: QOR.denom, amount: amount.toString() }])],
                    {
                      gas: GAS.bankSend,
                      memo: cleanMemo(p.memo),
                    },
                  ),
                )
                if (evmApp) {
                  // An EVM app expects a transaction hash, or an error.
                  if (out.status === 'refused' || out.status === 'failed')
                    return await reply({ error: { code: -32003, message: refusalText(out) } })
                  const hash = `0x${out.hash.toLowerCase()}`
                  await saveCall({
                    hash,
                    nativeHash: out.hash,
                    network,
                    from: account.evm,
                    to: evmTx?.kind === 'transfer' ? evmTx.to : '',
                    status: out.status,
                    height: out.status === 'included' ? out.height : undefined,
                    gasUsed: out.status === 'included' ? out.gasUsed : undefined,
                  })
                  return await reply({ result: hash })
                }
                const result: SendResult =
                  out.status === 'included' || out.status === 'unknown'
                    ? { status: out.status, hash: out.hash }
                    : { status: 'refused', reason: refusalText(out) }
                await reply({ result })
              } catch (e) {
                setError(
                  cancelled(e) ? 'Face ID was closed. Nothing was sent.' : 'Nothing was sent. Try again.',
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            {withLock('Approve')}
          </PrimaryButton>
          <SecondaryButton disabled={busy} onClick={() => reply({ error: ERR.rejected })}>
            Decline
          </SecondaryButton>
        </div>
      </Shell>
    )
  }

  if (req.method === 'kannuki_signAndBroadcast') {
    return (
      <TransactionRequestView
        site={req}
        blocked={unprotected}
        onDecline={() => reply({ error: ERR.rejected })}
        onRefuse={(reason) => reply({ error: { code: 4200, message: reason } })}
        onDone={(result) => reply({ result })}
      />
    )
  }

  if (req.method === 'personal_sign') {
    const pm = readPersonalMessage(req.params)
    const tooLong = (pm?.hex.length ?? 0) > 8002
    // A sign-in message names the site it signs you in to. Another site asking for it is how a login gets stolen.
    const named = signInDomain(pm?.text ?? null)
    const asking = new URL(req.origin).host.toLowerCase()
    if (named && named !== asking) {
      const reason = `This sign-in message is for ${named}, but ${asking} is asking for it.`
      return (
        <Stopped
          site={req}
          refused
          title="This sign-in is for another site"
          onClose={() => reply({ error: { code: 4200, message: reason } })}
        >
          The message signs you in to {named}, and {asking} is the one asking. Kannuki won’t sign it.
        </Stopped>
      )
    }
    return (
      <Shell site={req}>
        <h1 className="flex items-center gap-2 font-display text-[26px] leading-tight">
          <PenLine className="size-6" /> Sign this message?
        </h1>
        <pre className="mt-4 max-h-[170px] overflow-auto rounded-2xl bg-surface p-4 font-mono text-[13px] leading-relaxed break-all whitespace-pre-wrap">
          {pm ? (pm.text ?? pm.hex) : 'The site sent nothing to sign.'}
        </pre>
        <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
          <KeyRound className="mt-0.5 size-4 shrink-0" />
          <span>
            Signed with your first key only, the way EVM apps ask. It proves this address is yours. On
            QoreChain it can’t move anything: that takes both keys.
          </span>
        </p>
        <AccountRow name={account.name} qor1={account.evm} />
        <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-6 pb-5">
          {error && <Notice tone="error">{error}</Notice>}
          <PrimaryButton
            busy={busy}
            disabled={!pm || tooLong}
            onClick={async () => {
              if (!pm) return
              setBusy(true)
              setError(null)
              try {
                const signature = await withBound((acct) =>
                  privateKeyToAccount(`0x${acct.privateKey.replace(/^0x/, '')}` as Hex).signMessage({
                    message: { raw: pm.hex },
                  }),
                )
                await reply({ result: signature })
              } catch (e) {
                setError(
                  cancelled(e) ? 'Face ID was closed. Nothing was signed.' : 'Nothing was signed. Try again.',
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            {withLock('Sign')}
          </PrimaryButton>
          <SecondaryButton disabled={busy} onClick={() => reply({ error: ERR.rejected })}>
            Decline
          </SecondaryButton>
        </div>
      </Shell>
    )
  }

  if (
    req.method === 'kannuki_switchNetwork' ||
    req.method === 'wallet_switchEthereumChain' ||
    req.method === 'wallet_addEthereumChain'
  ) {
    const first = (Array.isArray(req.params) ? req.params[0] : req.params) as
      | { network?: string; chainId?: string }
      | undefined
    const target: NetworkId | undefined =
      req.method === 'kannuki_switchNetwork'
        ? first?.network === 'mainnet' || first?.network === 'testnet'
          ? first.network
          : undefined
        : EVM_CHAINS[String(first?.chainId ?? '').toLowerCase() as keyof typeof EVM_CHAINS]
    const needsBackup = target === 'mainnet' && !wallet.backupSavedAt
    return (
      <Shell site={req}>
        <h1 className="flex items-center gap-2 font-display text-[26px] leading-tight">
          <ArrowLeftRight className="size-6" /> Switch network?
        </h1>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface p-4">
          {/* biome-ignore lint/performance/noImgElement: QoreChain's own mark */}
          <img src="/tokens/qor.png" alt="" width={40} height={40} className="size-10 rounded-full" />
          <span>
            <span className="block text-xs text-muted-foreground">
              From {network === 'mainnet' ? 'Mainnet' : 'Testnet'} to
            </span>
            <span className="block text-[17px] font-semibold">
              QoreChain {target === 'mainnet' ? 'Mainnet' : 'Testnet'}
            </span>
          </span>
        </div>
        <p className="mt-4 text-[15px] text-muted-foreground">
          {target === 'mainnet'
            ? 'Mainnet uses real QOR. Send, receive and stake work there; contract calls, swaps, the vault and the daily allowance stay on testnet for now.'
            : 'Testnet uses free test QOR. Everything works there.'}
        </p>
        <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-8 pb-5">
          {needsBackup && <Notice tone="warning">Save your backup before you switch.</Notice>}
          {needsBackup ? (
            <PrimaryButton
              onClick={() => {
                void reply({ error: ERR.rejected })
                openInTab('/app?sheet=backup&next=mainnet')
              }}
            >
              Save my backup
            </PrimaryButton>
          ) : (
            <PrimaryButton
              disabled={!target}
              onClick={async () => {
                if (!target) return
                await setNetwork(target)
                await mirrorNetwork(target)
                await tell('chainChanged', evmChainHex(target))
                await reply({ result: req.method === 'kannuki_switchNetwork' ? { network: target } : null })
              }}
            >
              Switch
            </PrimaryButton>
          )}
          <SecondaryButton onClick={() => reply({ error: ERR.rejected })}>Stay here</SecondaryButton>
        </div>
      </Shell>
    )
  }

  return (
    <Stopped site={req} title="Kannuki can’t do this" onClose={() => reply({ error: ERR.unsupported })}>
      The site asked for something this version doesn’t support.
    </Stopped>
  )
}

/** Any QoreChain transaction a site asks for: what each message does, the fee, and the bytes' own read-back. */
function TransactionRequestView({
  site,
  blocked,
  onDecline,
  onRefuse,
  onDone,
}: {
  site: PendingRequest
  blocked: string | null
  onDecline: () => void
  /** The request is one Kannuki never signs for a site: the app is told why. */
  onRefuse: (reason: string) => void
  onDone: (result: TransactionResult) => void
}) {
  const { account, net, network } = useWallet()
  const withBound = useWithBound(site)
  const withLock = useWithLock()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const p = (site.params ?? {}) as Partial<TransactionRequest>
  const qor1 = account?.qor1 ?? ''
  const read = useMemo(
    () => readTransaction(p.messages, p.gasLimit, { qor1 }),
    [p.messages, p.gasLimit, qor1],
  )
  const calls = read.ok ? read.calls : []
  // Contract calls are sized by the EVM's own estimate (no signature needed). A call that would fail isn't sent.
  const callGas = useQuery({
    queryKey: ['connect-tx-gas', net.id, account?.evm, calls.map((c) => c.to + c.data).join('|')],
    queryFn: () => Promise.all(calls.map((c) => crossVmGas(net, account?.evm ?? '', c.to, c.data))),
    enabled: Boolean(account) && calls.length > 0 && net.testnetOnlyFeatures,
    staleTime: 20_000,
  })
  const wouldFail = Boolean(callGas.data?.some((g) => g === null))
  const sizing = calls.length > 0 && net.testnetOnlyFeatures && !callGas.data
  const extra = (callGas.data ?? []).reduce<number>(
    (sum, g) => sum + Math.max((g ?? 0) - GAS.crossVmCall, 0),
    0,
  )
  const gas = read.ok ? Math.min(3_000_000, read.gas + extra) : 0
  const memo = cleanMemo(p.memo)
  // Validators by the names people know them by, their addresses shortened to one line.
  const vals = useQuery({
    queryKey: ['validators', net.id],
    queryFn: () => validators(net),
    staleTime: 5 * 60_000,
  })
  const named = (detail: string) =>
    detail.replace(/qorvaloper1[0-9a-z]+/g, (addr) => {
      const v = vals.data?.find((x) => x.address === addr)
      return `${v?.moniker ? `${v.moniker} · ` : ''}${addr}`
    })
  const fee = BigInt(feeFor(gas).amount[0]?.amount ?? '0')
  const bad = !read.ok
    ? read.reason
    : calls.length > 0 && !net.testnetOnlyFeatures
      ? 'Contract calls are on testnet only for now: QoreChain has them switched off on mainnet.'
      : wouldFail
        ? 'A contract call in this request would fail right now, so sending it would only cost the fee.'
        : blocked
  if (!read.ok) {
    return (
      <Stopped
        site={site}
        refused
        title={read.title ?? 'Kannuki won’t sign this'}
        onClose={() => onRefuse(read.reason)}
      >
        {read.say ?? read.reason}
      </Stopped>
    )
  }
  return (
    <Shell site={site}>
      <h1 className="flex items-center gap-2 font-display text-[26px] leading-tight">
        <ListChecks className="size-6" /> Transaction request
      </h1>
      {read.ok && read.msgs.length > 1 && (
        <p className="mt-2 w-fit rounded-full bg-surface px-3 py-1 text-xs font-semibold text-muted-foreground">
          {read.msgs.length} steps in one transaction
        </p>
      )}
      {read.ok && (
        <>
          <ol className="mt-4 space-y-2">
            {read.steps.map((step, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the messages' own order
              <li key={i} className="flex items-start gap-3 rounded-2xl bg-surface p-3.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-foreground text-xs font-bold text-background">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                    <Mark symbol={namedToken(step.line)} size={18} />
                    {step.line}
                  </span>
                  {step.detail && (
                    <span className="block font-mono text-[11px] break-all text-muted-foreground">
                      {named(step.detail)}
                    </span>
                  )}
                  {step.warning && (
                    <span className="mt-1 block text-xs font-medium text-warning">{step.warning}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          <dl className="mt-3 divide-y rounded-2xl bg-surface text-sm">
            <Row k="From" v={`${account?.name} · ${shortAddress(account?.qor1 ?? '')}`} />
            <Row
              k="Network fee"
              v={sizing ? 'Working it out…' : `${formatAmount(fee, QOR.decimals)} QOR`}
              mark={sizing ? null : <Mark symbol="QOR" />}
            />
            <Row
              k="Network"
              v={network === 'mainnet' ? 'QoreChain mainnet (real QOR)' : 'QoreChain testnet'}
              mark={<NetworkLogo size={18} />}
            />
            {memo ? <Row k="Note from the site" v={memo} /> : null}
          </dl>
          <ReviewDetails gas={gas} msgs={read.msgs} />
        </>
      )}
      <p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
        <KeyRound className="mt-0.5 size-4 shrink-0" /> Signed with both keys. QoreChain checks both.
      </p>
      <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-5 pb-5">
        {error && <Notice tone="error">{error}</Notice>}
        {bad && <Blocked reason={bad} />}
        <PrimaryButton
          busy={busy}
          disabled={!read.ok || Boolean(bad) || sizing}
          onClick={async () => {
            if (!read.ok) return
            setBusy(true)
            setError(null)
            try {
              const out = await withBound((acct) => signAndSend(net, acct, read.msgs, { gas, memo }))
              onDone(
                out.status === 'included'
                  ? { status: 'included', hash: out.hash, height: out.height, gasUsed: out.gasUsed }
                  : out.status === 'unknown'
                    ? { status: 'unknown', hash: out.hash }
                    : out.status === 'failed'
                      ? { status: 'failed', hash: out.hash, reason: refusalCopy(out) }
                      : { status: 'refused', reason: refusalCopy(out) },
              )
            } catch (e) {
              setError(
                e instanceof PasskeyError && e.kind === 'cancelled'
                  ? 'Face ID was closed. Nothing was sent.'
                  : 'Nothing was sent. Try again.',
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          {withLock('Approve')}
        </PrimaryButton>
        <SecondaryButton disabled={busy} onClick={onDecline}>
          Decline
        </SecondaryButton>
      </div>
    </Shell>
  )
}

const refusalCopy = (out: Extract<TxOutcome, { status: 'refused' | 'failed' }>) =>
  CONDITIONS[out.refusal.condition as keyof typeof CONDITIONS]?.copy ??
  `QoreChain refused it (${out.refusal.codespace} ${out.refusal.code}).`

/**
 * An EVM app's contract call. Kannuki sends it on QoreChain's native lane (MsgCrossVMCall), signed by both keys, so
 * the contract sees the account's own 0x address and no EVM window is ever opened.
 */
function ContractCall({
  site,
  to,
  data,
  blocked,
  onDecline,
  onDone,
}: {
  site: PendingRequest
  to: Hex
  data: Hex
  blocked: string | null
  onDecline: () => void
  onDone: (body: { result: unknown } | { error: { code: number; message: string } }) => void
}) {
  const { account, net, network } = useWallet()
  const withBound = useWithBound(site)
  const withLock = useWithLock()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const summary = useMemo(() => describeCall(to, data), [to, data])
  const token = FEST_TOKENS.find((t) => t.address.toLowerCase() === to.toLowerCase())
  // The EVM's own estimate needs no signature; when it fails the call would fail, and the fee would be lost.
  const gas = useQuery({
    queryKey: ['connect-call-gas', net.id, account?.evm, to, data],
    queryFn: () => crossVmGas(net, account?.evm ?? '', to, data),
    enabled: Boolean(account) && net.testnetOnlyFeatures,
    staleTime: 20_000,
  })
  const fee = gas.data ? BigInt(feeFor(gas.data).amount[0]?.amount ?? '0') : null
  const bad = !net.testnetOnlyFeatures
    ? 'Contract calls are on testnet only for now: QoreChain has them switched off on mainnet.'
    : (blocked ??
      (gas.data === null ? 'This call would fail right now, so sending it would only cost the fee.' : null))
  return (
    <Shell site={site}>
      <h1 className="flex items-center gap-2 font-display text-[26px] leading-tight">
        <FileCode2 className="size-6" /> Contract call
      </h1>
      <p className="mt-3 flex items-start gap-2.5 text-[22px] leading-tight font-semibold tracking-tight">
        {token && (
          <span className="mt-0.5 shrink-0">
            <Mark symbol={token.symbol} size={26} />
          </span>
        )}
        <span>{summary.line}</span>
      </p>
      {summary.detail && (
        <p className="mt-1.5 font-mono text-[12px] leading-snug break-all text-muted-foreground">
          {summary.detail}
        </p>
      )}
      {summary.warning && <p className="mt-2 text-sm font-medium text-warning">{summary.warning}</p>}
      <dl className="mt-4 divide-y rounded-2xl bg-surface text-sm">
        <Row k={token ? `Contract (${token.symbol})` : 'Contract'} v={to} mono whole />
        <Row k="Function" v={summary.fn} mono />
        <Row k="From" v={shortAddress(account?.evm ?? '', 8, 6)} mono />
        <div className="px-3.5 py-3">
          <details>
            <summary className="cursor-pointer text-muted-foreground">The call’s own bytes</summary>
            <p className="mt-2 max-h-28 overflow-auto font-mono text-[11.5px] leading-snug break-all">
              {data}
            </p>
          </details>
        </div>
        <Row
          k="Network fee"
          v={
            fee === null
              ? gas.isLoading
                ? 'Working it out…'
                : '—'
              : `${formatAmount(fee, QOR.decimals)} QOR`
          }
          mark={fee === null ? null : <Mark symbol="QOR" />}
        />
        <Row
          k="Network"
          v={network === 'mainnet' ? 'QoreChain mainnet (real QOR)' : 'QoreChain testnet'}
          mark={<NetworkLogo size={18} />}
        />
      </dl>
      <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
        Sent on QoreChain’s native lane and signed with both keys. No EVM window is opened.
      </p>
      <div className="sticky bottom-0 -mb-5 mt-auto space-y-3 bg-background before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-background before:to-transparent pt-5 pb-5">
        {error && <Notice tone="error">{error}</Notice>}
        {bad && <Blocked reason={bad} />}
        <PrimaryButton
          busy={busy}
          disabled={Boolean(bad) || !gas.data}
          onClick={async () => {
            if (!gas.data || !account) return
            setBusy(true)
            setError(null)
            try {
              const out = await withBound((acct) =>
                signAndSend(net, acct, [evmCall(acct.cosmos, to, hexToBytes(data))], {
                  gas: gas.data as number,
                }),
              )
              if (out.status === 'refused')
                return onDone({ error: { code: -32003, message: refusalCopy(out) } })
              const hash = `0x${out.hash.toLowerCase()}`
              await saveCall({
                hash,
                nativeHash: out.hash,
                network,
                from: account.evm,
                to,
                status: out.status,
                height: out.status === 'unknown' ? undefined : out.height,
                gasUsed: out.status === 'included' ? out.gasUsed : undefined,
              })
              onDone({ result: hash })
            } catch (e) {
              setError(
                e instanceof PasskeyError && e.kind === 'cancelled'
                  ? 'Face ID was closed. Nothing was sent.'
                  : 'Nothing was sent. Try again.',
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          {withLock('Approve')}
        </PrimaryButton>
        <SecondaryButton disabled={busy} onClick={onDecline}>
          Decline
        </SecondaryButton>
      </div>
    </Shell>
  )
}

/** Why the request can't be approved right now, with the way out when there is one. */
function Blocked({ reason }: { reason: string }) {
  const unprotected = reason === 'This account isn’t protected yet.'
  return (
    <Notice tone="warning">
      {reason}{' '}
      {unprotected && (
        <button type="button" className="font-semibold underline" onClick={() => openInTab('/app')}>
          Open Kannuki to finish that
        </button>
      )}
    </Notice>
  )
}

function Shell({ site, children }: { site?: PendingRequest; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background px-6 pt-5 pb-5">
      <Logo />
      {site && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-surface p-3.5">
          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-background">
            {site.favicon ? (
              // biome-ignore lint/performance/noImgElement: the asking site's own icon, as Chrome reports it
              <img src={site.favicon} alt="" className="size-6" />
            ) : (
              <Globe className="size-5" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block text-xs text-muted-foreground">A site is asking</span>
            <span className="block truncate font-semibold">{site.origin.replace(/^https?:\/\//, '')}</span>
          </span>
          <ExternalLink className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </div>
      )}
      <div className="mt-6 flex flex-1 flex-col">{children}</div>
    </div>
  )
}

/**
 * A request Kannuki stops before anyone is asked to approve: what it is, why, and where the list of what a site can
 * ask for lives. One shape for all of them, so a refusal reads as a decision and not as a broken window.
 */
function Stopped({
  site,
  title,
  children,
  onClose,
  refused = false,
  Icon = refused ? ShieldX : CircleSlash,
}: {
  site: PendingRequest
  title: string
  children: React.ReactNode
  onClose: () => void
  refused?: boolean
  Icon?: typeof Check
}) {
  return (
    <Shell site={site}>
      <div className="flex flex-1 flex-col items-center justify-center pb-6 text-center">
        <span
          className={`grid size-16 place-items-center rounded-full ${refused ? 'bg-error-muted text-error' : 'bg-surface text-foreground'}`}
        >
          <Icon className="size-7" />
        </span>
        <h1 className="mt-5 font-display text-[26px] leading-tight">{title}</h1>
        <p className="mt-3 max-w-[20rem] text-[15px] text-pretty text-muted-foreground">{children}</p>
        {refused && (
          <a
            href="https://kannuki.xyz/docs/developers/connect#qorechain-transactions"
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-link"
          >
            What a site can ask for <ExternalLink className="size-3.5" />
          </a>
        )}
      </div>
      <div className="rounded-full dark:ring-1 dark:ring-white/15">
        <SecondaryButton onClick={onClose}>Close</SecondaryButton>
      </div>
    </Shell>
  )
}

function AccountRow({ name, qor1 }: { name: string; qor1: string }) {
  return (
    <div className="mt-4 flex items-center gap-3 rounded-2xl border p-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-sm font-bold text-background">
        {name.slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{name}</span>
        <span className="block font-mono text-xs text-muted-foreground">{shortAddress(qor1, 10, 6)}</span>
      </span>
    </div>
  )
}

function Line({ Icon, children }: { Icon: typeof Check; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-success" /> <span>{children}</span>
    </li>
  )
}

function Row({
  k,
  v,
  mono,
  mark,
  whole,
}: {
  k: string
  v: string
  mono?: boolean
  mark?: React.ReactNode
  /** An address shown in full, on its own lines under the label (never cut). */
  whole?: boolean
}) {
  if (whole)
    return (
      <div className="px-3.5 py-3">
        <dt className="text-muted-foreground">{k}</dt>
        <dd className="mt-1 font-mono text-[12.5px] leading-snug break-all">{v}</dd>
      </div>
    )
  return (
    <div className="flex items-center justify-between gap-4 px-3.5 py-3">
      <dt className="shrink-0 text-muted-foreground">{k}</dt>
      <dd
        className={`flex min-w-0 items-center justify-end gap-1.5 text-right ${mono ? 'font-mono text-[13px]' : 'font-medium'}`}
      >
        {mark}
        <span className="min-w-0 truncate">{v}</span>
      </dd>
    </div>
  )
}

/** The tokens a window can name, and the first one a sentence names, so its own mark sits beside it. */
const SYMBOLS = ['QOR', ...FEST_TOKENS.map((t) => t.symbol)]
const namedToken = (line: string) => SYMBOLS.find((s) => new RegExp(`\\b${s}\\b`).test(line))

/** A token's real mark, or nothing when the name isn't one Kannuki knows. */
function Mark({ symbol, size = 18 }: { symbol?: string; size?: number }) {
  const fest = FEST_TOKENS.find((t) => t.symbol === symbol)
  const token = symbol === 'QOR' ? QOR_IDENTITY : fest ? tokenIdentity(`erc20:${fest.address}`) : null
  return token ? <TokenIcon token={token} size={size} /> : null
}
