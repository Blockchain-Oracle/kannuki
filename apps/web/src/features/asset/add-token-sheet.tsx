'use client'

/**
 * Add a token by its contract address (an ERC-20 on QoreChain's EVM side). The wallet reads its symbol, decimals and
 * your balance from the chain before anything is saved; nothing is typed in by hand, so a wrong address can't be
 * dressed up as a known token.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { TestnetOnly } from '@/components/wallet/testnet-only'
import { Notice, PrimaryButton } from '@/features/start/ui'
import { FEST_TOKENS } from '@/lib/chain/network'
import { erc20Info } from '@/lib/chain/reads'
import { formatAmount } from '@/lib/format'
import { usePrefs } from '@/lib/prefs'
import { qk } from '@/lib/queries'
import { useWallet } from '@/lib/wallet/wallet-context'

export function AddTokenSheet({ onClose }: { onClose: () => void }) {
  const { net, account } = useWallet()
  const [prefs, setPrefs] = usePrefs()
  const qc = useQueryClient()
  const [address, setAddress] = useState('')
  const valid = /^0x[0-9a-fA-F]{40}$/.test(address.trim())
  const lower = address.trim().toLowerCase()
  const info = useQuery({
    queryKey: ['erc20-info', net.id, lower, account?.evm],
    queryFn: () => erc20Info(net, lower, account?.evm ?? ''),
    enabled: valid && Boolean(account),
    staleTime: 60_000,
  })
  if (!net.testnetOnlyFeatures)
    return <TestnetOnly title="Add a token" feature="Adding EVM-side tokens" onClose={onClose} />
  const known =
    FEST_TOKENS.some((t) => t.address.toLowerCase() === lower) ||
    prefs.customTokens.some((t) => t.address === lower)

  return (
    <>
      <SheetHeader title="Add a token" onClose={onClose} />
      <div className="flex flex-1 flex-col px-5 pb-8">
        <p className="text-muted-foreground">
          Paste the token’s contract address on QoreChain. Its name and your balance are read from the chain.
        </p>
        <label className="mt-5 block">
          <span className="text-xs font-medium text-muted-foreground">Contract address</span>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="0x…"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={Boolean(address) && !valid}
            className="mt-1 h-12 w-full rounded-xl bg-surface px-4 font-mono text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
        {address && !valid && (
          <p className="mt-2 text-sm text-error">An address is 0x followed by 40 letters and digits.</p>
        )}
        {valid && info.isLoading && (
          <div className="mt-4 h-20 animate-pulse rounded-2xl bg-surface" aria-busy="true" />
        )}
        {valid && info.isSuccess && !info.data && (
          <div className="mt-4">
            <Notice tone="warning">
              No token answers at that address on QoreChain {net.id === 'testnet' ? 'testnet' : 'mainnet'}.
              Check the address and the network.
            </Notice>
          </div>
        )}
        {valid && info.data && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-surface p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-bold">
              {info.data.symbol.slice(0, 3)}
            </span>
            <span className="flex-1">
              <span className="block font-semibold">{info.data.symbol}</span>
              <span className="block text-sm text-muted-foreground">{info.data.decimals} decimals</span>
            </span>
            <span className="text-right font-semibold tabular">
              {formatAmount(info.data.balance, info.data.decimals)}
              <span className="block text-xs font-normal text-muted-foreground">your balance</span>
            </span>
          </div>
        )}
        {known && <p className="mt-3 text-sm text-muted-foreground">This token is already in your list.</p>}
        {prefs.customTokens.length > 0 && (
          <div className="mt-6">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Added by you
            </p>
            <ul className="mt-2 space-y-1">
              {prefs.customTokens.map((t) => (
                <li
                  key={t.address}
                  className="flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-sm"
                >
                  <span className="font-semibold">{t.symbol}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      setPrefs({ customTokens: prefs.customTokens.filter((x) => x.address !== t.address) })
                      await qc.invalidateQueries({ queryKey: qk.balances(net.id, account?.qor1 ?? '') })
                    }}
                    className="font-semibold text-error"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto pt-8">
          <PrimaryButton
            disabled={!info.data || known}
            onClick={async () => {
              if (!info.data) return
              setPrefs({
                customTokens: [
                  ...prefs.customTokens,
                  { address: lower, symbol: info.data.symbol, decimals: info.data.decimals },
                ],
                hiddenTokens: prefs.hiddenTokens.filter((d) => d !== `erc20:${lower}`),
                showEmptyTokens: info.data.balance === 0n ? true : prefs.showEmptyTokens,
              })
              await qc.invalidateQueries({ queryKey: qk.balances(net.id, account?.qor1 ?? '') })
              onClose()
            }}
          >
            Add {info.data?.symbol ?? 'token'}
          </PrimaryButton>
        </div>
      </div>
    </>
  )
}
