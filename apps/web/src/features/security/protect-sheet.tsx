'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ExternalLink, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { GateMark } from '@/components/brand/gate-mark'
import { SheetHeader } from '@/components/shell/sheet-header'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { ensureProtected } from '@/lib/chain/protect'
import { PasskeyError } from '@/lib/keys/passkey'
import { qk, useBalances } from '@/lib/queries'
import { Lock, useWithLock } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Register key two on chain (the account's first transaction): one Face ID prompt. */
/** What registering costs, with a little room (the fee is about 0.04 QOR). */
const NEEDS_UQOR = 45_000n

export function ProtectSheet({ onClose }: { onClose: () => void }) {
  const withLock = useWithLock()
  const { net, account, withActive } = useWallet()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const qor = balances.data?.find((b) => b.denom === 'uqor')
  // Registering costs a fee: with less than that here, the way forward is funds, not a button that can't work.
  const short = balances.data !== undefined && (qor ? qor.main : 0n) < NEEDS_UQOR
  const sheets = useSheets()
  const qc = useQueryClient()
  const [state, setState] = useState<
    'idle' | 'busy' | 'done' | 'needs-funds' | 'other' | 'on-phone' | 'error' | 'cancelled'
  >('idle')
  const [hash, setHash] = useState<string | null>(null)

  async function protect() {
    setState('busy')
    try {
      const result = await withActive((acct) => ensureProtected(net, acct))
      if (result.state === 'protected') {
        setHash(result.hash)
        setState('done')
      } else if (result.state === 'needs-funds') setState('needs-funds')
      else if (result.state === 'other-key') setState('other')
      else if (result.state === 'on-phone') setState('on-phone')
      else setState('error')
    } catch (e) {
      setState(e instanceof PasskeyError && e.kind === 'cancelled' ? 'cancelled' : 'error')
    }
    await qc.invalidateQueries({ queryKey: qk.keyTwo(net.id, account?.qor1 ?? '') })
  }

  return (
    <>
      <SheetHeader title="Protect this account" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        {state === 'done' ? (
          <div className="flex flex-col items-center pt-6 text-center">
            <ShieldCheck className="size-12 text-success" />
            <p className="mt-4 text-[22px] font-semibold">Protected</p>
            <p className="mt-1 text-muted-foreground">
              The chain now refuses anything signed with your 12 words alone.
            </p>
            {hash && (
              <a
                href={net.explorerTx(hash)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex items-center gap-1 font-mono text-xs text-link"
              >
                {hash.slice(0, 16)}… <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        ) : (
          <>
            <GateMark className="size-12" />
            {short && state !== 'on-phone' && state !== 'other' ? (
              <>
                <p className="mt-4 text-[20px] leading-snug font-semibold">
                  This account needs about 0.04 QOR before it can be protected.
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  The fee registers your second key on QoreChain.
                </p>
              </>
            ) : (
              <>
                <p className="mt-4 text-[17px]">
                  Register your second key on QoreChain. After this, every transaction needs your{' '}
                  <Lock noun /> as well as your 12 words.
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Fee about 0.04 QOR. This must be the account’s first transaction.
                </p>
              </>
            )}
          </>
        )}
        <div className="mt-auto space-y-3 pt-8">
          {state === 'needs-funds' && (
            <Notice tone="warning">
              The account needs a little QOR for the fee first. Add funds, then try again.
            </Notice>
          )}
          {state === 'other' && (
            <Notice tone="error">
              This account already has a different second key on chain. Its lock came from somewhere else.
            </Notice>
          )}
          {state === 'on-phone' && (
            <Notice tone="warning">
              Your second key is on your phone. Move it back to this device, protect this account, then pair
              again.{' '}
              <button type="button" onClick={() => sheets.open('phone')} className="font-semibold underline">
                Phone approval
              </button>
            </Notice>
          )}
          {state === 'cancelled' && <Notice tone="warning">The prompt was closed. Nothing was sent.</Notice>}
          {state === 'error' && (
            <Notice tone="error">The chain didn’t accept it. Nothing changed; try again.</Notice>
          )}
          {state === 'done' ? (
            <PrimaryButton onClick={onClose}>Done</PrimaryButton>
          ) : short ? (
            <PrimaryButton onClick={() => sheets.open('add-funds')}>Add funds</PrimaryButton>
          ) : (
            <PrimaryButton busy={state === 'busy'} onClick={protect}>
              {withLock('Protect')}
            </PrimaryButton>
          )}
        </div>
      </div>
    </>
  )
}
