'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, KeyRound, Plus, ScanLine, X } from 'lucide-react'
import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { FundArt } from '@/components/brand/fund-art'
import { GateMark } from '@/components/brand/gate-mark'
import { ActionTile } from '@/components/wallet/action-tile'
import { HeroBalance } from '@/components/wallet/hero-balance'
import { PriceChart } from '@/components/wallet/price-chart'
import { ProtectionSteps } from '@/components/wallet/protection-steps'
import { TokenRow } from '@/components/wallet/token-row'
import { history, vaultOf } from '@/lib/chain/reads'
import { formatAmount, formatWhen, toUnits } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { useFiat, usePrefs } from '@/lib/prefs'
import { useBalances, usePrice, useProtection } from '@/lib/queries'
import { isTestToken, tokenIdentity } from '@/lib/tokens'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Home: the money, its protection, and every action one tap away (the reference's Home, in Kannuki's words). */
export function Home() {
  const { account, net, wallet, lookOnly } = useWallet()
  const [prefs, setPrefs] = usePrefs()
  const fiat = useFiat()
  const sheets = useSheets()
  const t = useT()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  const [hideBackupCard, setHideBackupCard] = useState(false)
  const recent = useQuery({
    queryKey: ['history', net.id, account?.qor1],
    queryFn: () => history(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
    refetchInterval: 30_000,
  })
  const vault = useQuery({
    queryKey: ['vault', net.id, account?.evm],
    queryFn: () => vaultOf(net, account?.evm ?? ''),
    enabled: Boolean(account) && net.testnetOnlyFeatures,
  })

  const rows = (balances.data ?? []).map((b) => ({ ...b, total: b.main + b.evm }))
  const qorUsd = price.data?.qor?.usd ?? null
  const qor = rows.find((r) => r.denom === 'uqor')
  const totalUsd = balances.data ? (qor && qorUsd !== null ? toUnits(qor.total, 6) * qorUsd : 0) : null
  const empty = balances.data !== undefined && rows.every((r) => r.total === 0n)
  const changePct = price.data?.qor?.changePct ?? null
  const changeUsd =
    totalUsd !== null && changePct !== null ? totalUsd - totalUsd / (1 + changePct / 100) : null

  const protectedNow = protection.data === 'protected'
  // Money has arrived on an account whose second key isn't registered here yet: the protect step opens by itself,
  // once, instead of waiting to be noticed (until it is done, the 12 words alone could register another key).
  const unprotectedWithMoney = protection.data === 'none' && !empty && balances.data !== undefined
  const askKey = account ? `kannuki:protect-asked:${net.id}:${account.qor1}` : ''
  useEffect(() => {
    if (!unprotectedWithMoney || !askKey || lookOnly) return
    if (sessionStorage.getItem(askKey)) return
    sessionStorage.setItem(askKey, '1')
    sheets.open('protect')
  }, [unprotectedWithMoney, askKey, lookOnly, sheets])
  const tokenRows = rows
    .filter((r) => r.denom === 'uqor' || r.total > 0n || prefs.showEmptyTokens)
    .filter((r) => prefs.showTestTokens || !isTestToken(r.denom))
    .filter((r) => !prefs.hiddenTokens.includes(r.denom))
  const sorted =
    prefs.tokenSort === 'name'
      ? [...tokenRows].sort((x, y) =>
          tokenIdentity(x.denom, x.symbol).symbol.localeCompare(tokenIdentity(y.denom, y.symbol).symbol),
        )
      : [...tokenRows].sort((x, y) => {
          const usd = (r: (typeof tokenRows)[number]) =>
            r.denom === 'uqor' && qorUsd !== null ? (Number(r.total) / 10 ** r.decimals) * qorUsd : null
          const [a, b] = [usd(x), usd(y)]
          if (a !== null || b !== null) return (b ?? -1) - (a ?? -1)
          return Number(y.total) / 10 ** y.decimals - Number(x.total) / 10 ** x.decimals
        })

  return (
    <div className="flex flex-col gap-5 px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:px-6">
      {balances.isError && (
        <div className="rounded-2xl bg-error-muted px-4 py-3 text-sm font-medium text-error lg:col-span-2">
          QoreChain isn’t answering right now.{' '}
          {balances.data ? 'Showing the last balances we saw.' : 'Retrying…'}
        </div>
      )}

      {/* Left column on desktop; on a phone these are plain rows of the one column. */}
      <div className="contents lg:block lg:space-y-5">
        {protection.data === 'none' && !empty && (
          <button
            type="button"
            onClick={() => sheets.open('protect')}
            className="flex w-full items-center gap-3 rounded-3xl bg-warning-muted p-4 text-left lg:hidden"
          >
            <GateMark className="size-6 shrink-0 text-warning" barClassName="fill-warning/40" />
            <span className="flex-1">
              <span className="block font-semibold text-warning">{t('home.notProtected')}</span>
              <span className="block text-sm text-warning">{t('home.notProtected.body')}</span>
            </span>
            <span className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
              {t('home.protectNow')}
            </span>
          </button>
        )}

        {/* The balance and its four actions: one card on desktop. */}
        <section className="space-y-5 lg:rounded-[28px] lg:bg-surface lg:bg-[image:var(--card-glow)] lg:p-7">
          {empty ? (
            <div className="flex flex-col items-center rounded-3xl bg-surface px-6 py-8 text-center [@media(max-height:640px)]:py-5 lg:bg-transparent lg:p-0 xl:flex-row xl:gap-6 xl:text-left">
              <FundArt className="h-[104px] w-auto shrink-0 [@media(max-height:640px)]:hidden" />
              <div className="xl:flex-1">
                <h2 className="mt-4 text-[26px] leading-tight font-bold lg:font-display lg:text-[32px] xl:mt-0 xl:text-[36px] [@media(max-height:640px)]:mt-0">
                  {t('home.fund.title')}
                </h2>
                <p className="mt-1 text-pretty text-muted-foreground">
                  {t(net.testnetOnlyFeatures ? 'home.fund.body' : 'home.fund.bodyMainnet')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => sheets.open('add-funds')}
                className="mt-6 h-14 w-full rounded-full bg-primary text-[17px] font-semibold whitespace-nowrap text-primary-foreground lg:w-auto lg:px-10 xl:mt-0 xl:px-8"
              >
                {t('home.fund.cta')}
              </button>
            </div>
          ) : (
            <div>
              <p className="hidden text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:block">
                Balance
              </p>
              <HeroBalance
                value={totalUsd}
                changeUsd={changeUsd}
                changePct={changePct}
                loading={balances.isLoading || price.isLoading}
                inQor={qor && qor.total > 0n ? `${formatAmount(qor.total, 6)} QOR` : null}
              />
            </div>
          )}
          <div className="grid grid-cols-4 gap-2 lg:[&>button]:bg-background/70">
            <ActionTile label={t('home.send')} Icon={ArrowUpRight} onClick={() => sheets.open('send')} />
            <ActionTile
              label={t('home.receive')}
              Icon={ArrowDownLeft}
              onClick={() => sheets.open('receive')}
            />
            <ActionTile label={t('home.swap')} Icon={ArrowLeftRight} onClick={() => sheets.open('swap')} />
            <ActionTile label={t('home.scan')} Icon={ScanLine} onClick={() => sheets.open('scan')} />
          </div>
        </section>

        <section className="order-10 lg:rounded-[28px] lg:bg-surface lg:p-5">
          <div className="flex items-center justify-between px-2 pb-1">
            <h2 className="text-[15px] font-semibold">{t('home.tokens')}</h2>
            <div className="flex items-center gap-1 text-xs font-semibold">
              {(['value', 'name'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPrefs({ tokenSort: k })}
                  aria-pressed={prefs.tokenSort === k}
                  className={`rounded-full px-2.5 py-1 capitalize ${prefs.tokenSort === k ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {k}
                </button>
              ))}
              <button
                type="button"
                onClick={() => sheets.open('add-token')}
                className="ml-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-link hover:bg-hover"
              >
                <Plus className="size-3.5" /> Add token
              </button>
            </div>
          </div>
          {balances.isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface lg:bg-surface-2" />
              ))}
            </div>
          ) : (
            sorted.map((r) => (
              <TokenRow
                key={r.denom}
                token={tokenIdentity(r.denom, r.symbol)}
                amount={r.total}
                decimals={r.decimals}
                priceUsd={r.denom === 'uqor' ? qorUsd : null}
                changePct={r.denom === 'uqor' ? changePct : null}
                onClick={() => sheets.open('asset', { denom: r.denom })}
              />
            ))
          )}
        </section>

        <section className="hidden rounded-[28px] bg-surface p-6 lg:block">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">QOR price</h2>
            <span className="text-xs text-muted-foreground">MEXC</span>
          </div>
          <p className="mt-1 font-display text-[30px] leading-none tabular">
            {fiat.price(qorUsd)}
            {changePct !== null && (
              <span className={`ml-2 text-sm font-medium ${changePct >= 0 ? 'text-success' : 'text-error'}`}>
                {changePct >= 0 ? '+' : ''}
                {changePct.toFixed(2)}%
              </span>
            )}
          </p>
          <div className="mt-4">
            <PriceChart />
          </div>
        </section>
      </div>

      {/* Right column on desktop. */}
      <div className="contents lg:block lg:space-y-5">
        {protection.data === undefined ? (
          <section className="hidden rounded-[28px] bg-surface p-6 lg:block" aria-busy="true">
            <GateMark className="size-8 text-muted-foreground" barClassName="fill-surface-2" />
            <div className="mt-4 h-7 w-40 animate-pulse rounded-full bg-surface-2" />
            <p className="mt-3 text-sm text-muted-foreground">Reading this account’s lock from QoreChain…</p>
          </section>
        ) : protection.data === 'other' ? (
          <section className="hidden rounded-[28px] bg-warning-muted p-6 lg:block">
            <GateMark className="size-8 text-warning" barClassName="fill-warning/40" />
            <h2 className="mt-3 font-display text-[26px] leading-tight text-warning">
              A different lock is on chain
            </h2>
            <p className="mt-2 text-sm">
              This account already has a second key registered, and it isn’t the one on this device. Restore
              with the backup code that belongs to it.
            </p>
            <Link
              href={'/app/security' as Route}
              className="mt-4 inline-flex h-10 items-center rounded-full bg-background px-5 text-sm font-semibold"
            >
              Open Security
            </Link>
          </section>
        ) : !protectedNow && empty ? (
          // On its way: nothing is at risk yet, so no warning; just where it stands and what happens next.
          <section className="hidden rounded-[28px] bg-surface p-6 lg:block">
            <h2 className="font-display text-[26px] leading-tight">One step from protected</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your second key registers itself the moment your first QOR arrives. Nothing else to do.
            </p>
            <div className="mt-6">
              <ProtectionSteps funded={false} protectedNow={false} />
            </div>
          </section>
        ) : (
          <section
            className={`hidden rounded-[28px] p-6 lg:block ${protectedNow ? 'bg-success-muted' : 'bg-warning-muted'}`}
          >
            <GateMark
              className={`size-8 ${protectedNow ? 'text-success' : 'text-warning'}`}
              barClassName={protectedNow ? 'fill-success' : 'fill-warning/40'}
            />
            <h2
              className={`mt-3 font-display text-[30px] leading-none ${protectedNow ? 'text-success' : 'text-warning'}`}
            >
              {protectedNow ? t('security.protected') : t('home.notProtected')}
            </h2>
            <p className="mt-2 text-sm">
              {protectedNow
                ? 'Every transaction needs your 12 words and your second key. The chain refuses the words alone.'
                : t('home.notProtected.body')}
            </p>
            {!protectedNow && (
              <div className="mt-5">
                <ProtectionSteps funded protectedNow={false} />
              </div>
            )}
            <button
              type="button"
              onClick={() => sheets.open(protectedNow ? 'self-test' : 'protect')}
              className={`mt-4 h-10 rounded-full px-5 text-sm font-semibold ${protectedNow ? 'bg-background text-foreground' : 'bg-primary text-primary-foreground'}`}
            >
              {protectedNow ? 'Test your protection' : t('home.protectNow')}
            </button>
          </section>
        )}

        {net.testnetOnlyFeatures && !empty && (
          <div className="flex items-center gap-4 rounded-3xl bg-surface p-5 lg:rounded-[28px]">
            <div className="min-w-0 flex-1">
              <p className="text-[15px]">
                <span className="underline decoration-dotted underline-offset-4">{t('home.vault')}</span>
                <span className="ml-2 font-medium text-success">24 h guard</span>
              </p>
              <p className="mt-1 font-display text-[30px] leading-none tabular">
                {vault.data ? formatAmount(vault.data.balanceWei / 1_000_000_000_000n, 6) : '0'}{' '}
                <span className="text-[18px]">QOR</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => sheets.open('vault')}
              className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-[15px] font-semibold text-primary-foreground"
            >
              {vault.data ? 'Add' : 'Start'}
            </button>
          </div>
        )}

        {wallet && !wallet.backupSavedAt && !hideBackupCard && (
          <div className="relative flex items-center gap-4 rounded-3xl border p-4 lg:rounded-[28px]">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-surface-2">
              <KeyRound className="size-5" />
            </span>
            <button type="button" onClick={() => sheets.open('backup')} className="flex-1 text-left">
              <span className="block font-semibold">{t('home.backup.title')}</span>
              <span className="block text-sm text-muted-foreground">{t('home.backup.body')}</span>
            </button>
            <button
              type="button"
              aria-label="Hide for now"
              onClick={() => setHideBackupCard(true)}
              className="self-start text-muted-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <section className="hidden rounded-[28px] bg-surface p-5 lg:block">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[15px] font-semibold">{t('activity.title')}</h2>
            <Link href={'/app/activity' as Route} className="text-xs font-semibold text-link">
              View all
            </Link>
          </div>
          {recent.data && recent.data.length > 0 ? (
            <ul className="mt-2">
              {recent.data.slice(0, 4).map((h) => {
                const c = h.coins[0]
                const tok = c ? tokenIdentity(c.denom) : null
                return (
                  <li key={h.hash}>
                    <a
                      href={net.explorerTx(h.hash)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-3 rounded-2xl px-2 py-2.5 text-sm hover:bg-hover"
                    >
                      <span>
                        <span className="block font-semibold capitalize">{h.kind}</span>
                        <span className="block text-xs text-muted-foreground">{formatWhen(h.time)}</span>
                      </span>
                      {c && tok && (
                        <span className={`font-semibold tabular ${c.amount < 0n ? '' : 'text-success'}`}>
                          {c.amount < 0n ? '-' : '+'}
                          {formatAmount(c.amount < 0n ? -c.amount : c.amount, 6)} {tok.symbol}
                        </span>
                      )}
                    </a>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-3 px-1 text-sm text-muted-foreground">
              {recent.isLoading ? 'Reading the chain…' : 'Payments you send and receive show up here.'}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
