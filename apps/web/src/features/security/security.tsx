'use client'

import { useQuery } from '@tanstack/react-query'
import {
  ChevronRight,
  Eye,
  Fingerprint,
  KeyRound,
  Laptop,
  RefreshCcw,
  ShieldQuestion,
  Smartphone,
  Wallet,
} from 'lucide-react'
import { GateMark } from '@/components/brand/gate-mark'
import { ProtectionSteps } from '@/components/wallet/protection-steps'
import { allowanceState } from '@/lib/chain/allowance'
import { formatAmount, formatWhen } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { lockChangeUnfinished } from '@/lib/keys/rotate'
import { useBalances, useProtection } from '@/lib/queries'
import { useLockName, useLockNoun } from '@/lib/wallet/lock-label'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Security: is this account protected, where its second key lives, and the backup. */
export function Security() {
  const lock = useLockName()
  const lockNoun = useLockNoun()
  const { net, account, wallet } = useWallet()
  const sheets = useSheets()
  const t = useT()
  const p = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  const allowance = useQuery({
    queryKey: ['allowance', net.id, account?.qor1],
    queryFn: () => allowanceState(net, account?.qor1 ?? ''),
    enabled: Boolean(account) && net.testnetOnlyFeatures,
  })
  const balances = useBalances(net, account?.qor1, account?.evm)
  if (!wallet || !account) return null
  const prot = p.data === 'protected'
  // Same words as Home: with nothing in the wallet there is nothing to register with yet.
  const empty = balances.data?.every((b) => b.main + b.evm === 0n) ?? false
  /** Nothing in the account yet: not at risk, just waiting for its first QOR. */
  const onTheWay = p.data === 'none' && empty
  return (
    <div className="px-4 py-6 lg:px-8">
      <h1 className="px-2 text-[28px] font-semibold lg:px-0">{t('security.title')}</h1>
      <div className="mt-4 space-y-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-5 lg:space-y-0">
        <div className="space-y-4">
          {lockChangeUnfinished(wallet) && (
            <button
              type="button"
              onClick={() => sheets.open('lock')}
              className="flex w-full items-center gap-3 rounded-3xl bg-warning-muted p-4 text-left text-warning"
            >
              <RefreshCcw className="size-5" />
              <span className="flex-1">
                <span className="block font-semibold">A lock change didn’t finish</span>
                <span className="block text-sm">Some accounts still use the old backup code.</span>
              </span>
              <span className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                Continue
              </span>
            </button>
          )}
          <div
            className={`rounded-3xl p-5 lg:rounded-[28px] lg:p-7 ${prot ? 'bg-success-muted' : onTheWay ? 'bg-surface' : 'bg-warning-muted'}`}
          >
            {!onTheWay && (
              <GateMark
                className={`size-8 ${prot ? 'text-success' : 'text-warning'}`}
                barClassName={prot ? 'fill-success' : 'fill-warning/40'}
              />
            )}
            <p
              className={`text-[22px] font-semibold ${onTheWay ? '' : `mt-3 ${prot ? 'text-success' : 'text-warning'}`}`}
            >
              {prot
                ? 'Protected'
                : p.data === 'other'
                  ? 'A different lock is on chain'
                  : onTheWay
                    ? 'One step from protected'
                    : 'Not protected yet'}
            </p>
            <p className={`mt-1 text-sm ${onTheWay ? 'text-muted-foreground' : ''}`}>
              {prot
                ? 'Every transaction needs your 12 words and your second key. The chain refuses the words alone.'
                : p.data === 'other'
                  ? 'This account already has a second key registered, and it isn’t the one on this device.'
                  : empty
                    ? 'Your second key registers itself the moment your first QOR arrives. Nothing else to do.'
                    : 'Your 12 words alone can still move this account until the second key is registered.'}
            </p>
            {p.data === 'none' && (
              <div className="mt-5">
                <ProtectionSteps funded={!empty} protectedNow={false} />
              </div>
            )}
            {/* The two keys this account answers to, and where each one is. */}
            <dl className="mt-5 space-y-2">
              <div className="flex items-center gap-3 rounded-2xl bg-background/70 px-4 py-3">
                <KeyRound className="size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted-foreground">Key one</dt>
                  <dd className="text-sm font-semibold">Your 12 words</dd>
                  <dd className="text-xs font-medium text-muted-foreground">Sealed on this device</dd>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-background/70 px-4 py-3">
                <Fingerprint className="size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted-foreground">Key two</dt>
                  <dd className="text-sm font-semibold">
                    {wallet.phone
                      ? 'On your phone'
                      : wallet.lock.kind === 'passkey'
                        ? `Behind your ${lockNoun}`
                        : 'Locked to this browser'}
                  </dd>
                  <dd className={`text-xs font-semibold ${prot ? 'text-success' : 'text-warning'}`}>
                    {prot
                      ? 'Registered on QoreChain'
                      : p.data === 'other'
                        ? 'A different key is registered on QoreChain'
                        : p.data === undefined
                          ? 'Checking QoreChain…'
                          : 'Registers with your first QOR'}
                  </dd>
                </div>
              </div>
            </dl>
            {p.data === 'none' && (
              <button
                type="button"
                onClick={() => sheets.open(empty ? 'add-funds' : 'protect')}
                className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                {empty ? t('home.fund.cta') : 'Protect now'}
              </button>
            )}
          </div>
          {prot && (
            <button
              type="button"
              onClick={() => sheets.open('self-test')}
              className="flex w-full items-center gap-3 rounded-3xl bg-surface p-4 text-left hover:bg-surface-2"
            >
              <ShieldQuestion className="size-5" />
              <span className="flex-1">
                <span className="block font-semibold">Test your protection</span>
                <span className="block text-sm text-muted-foreground">
                  Attack your own account with your 12 words and watch the chain refuse.
                </span>
              </span>
            </button>
          )}
        </div>
        <div className="divide-y rounded-3xl bg-surface lg:rounded-[28px]">
          <div className="flex items-center gap-3 p-4">
            {wallet.lock.kind === 'passkey' ? (
              <Fingerprint className="size-5" />
            ) : (
              <Laptop className="size-5" />
            )}
            <span className="flex-1">
              <span className="block font-semibold">Second key</span>
              <span className="block text-sm text-muted-foreground">
                {wallet.phone
                  ? 'On your phone, behind its own lock'
                  : wallet.lock.kind === 'passkey'
                    ? `On this device, locked with ${lock}`
                    : 'Locked to this browser'}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => sheets.open('backup')}
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover"
          >
            <KeyRound className="size-5" />
            <span className="flex-1">
              <span className="block font-semibold">Backup</span>
              <span className="block text-sm text-muted-foreground">
                {wallet.backupSavedAt
                  ? `Saved ${formatWhen(wallet.backupSavedAt)}`
                  : 'Not saved yet: your 12 words and backup code'}
              </span>
            </span>
            <span className="text-sm font-semibold text-link">{wallet.backupSavedAt ? 'Show' : 'Save'}</span>
          </button>
          <button
            id="allowance"
            type="button"
            onClick={() => sheets.open('allowance')}
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover"
          >
            <Wallet className="size-5" />
            <span className="flex-1">
              <span className="block font-semibold">Daily allowance</span>
              <span className="block text-sm text-muted-foreground">
                {!net.testnetOnlyFeatures
                  ? 'Testnet only for now'
                  : allowance.data?.on
                    ? `On · up to ${formatAmount(allowance.data.daily, 6)} QOR a day · ${allowance.data.daysLeft} days left`
                    : `Off: every payment asks for ${lock}`}
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
          <button
            type="button"
            onClick={() => sheets.open('phone')}
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover"
          >
            <Smartphone className="size-5" />
            <span className="flex-1">
              <span className="block font-semibold">Phone approval</span>
              <span className="block text-sm text-muted-foreground">
                {wallet.phone ? 'On: your second key lives on your phone' : 'Off: approve on this device'}
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
          <button
            type="button"
            onClick={() => sheets.open('lock')}
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover"
          >
            <RefreshCcw className="size-5" />
            <span className="flex-1">
              <span className="block font-semibold">Change lock</span>
              <span className="block text-sm text-muted-foreground">
                New second key and backup code for every account
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
          <button
            type="button"
            onClick={() => sheets.open('reveal')}
            className="flex w-full items-center gap-3 p-4 text-left hover:bg-hover"
          >
            <Eye className="size-5" />
            <span className="flex-1">
              <span className="block font-semibold">Show 12 words</span>
              <span className="block text-sm text-muted-foreground">
                {wallet?.lock.kind === 'browser' ? 'Opens from this browser’s lock' : `With ${lock}`}
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
        </div>
      </div>
    </div>
  )
}
