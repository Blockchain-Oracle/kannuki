'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, KeyRound, ScanLine, X } from 'lucide-react'
import { useState } from 'react'
import { FundArt } from '@/components/brand/fund-art'
import { GateMark } from '@/components/brand/gate-mark'
import { ActionTile } from '@/components/wallet/action-tile'
import { HeroBalance } from '@/components/wallet/hero-balance'
import { TokenRow } from '@/components/wallet/token-row'
import { vaultOf } from '@/lib/chain/reads'
import { formatAmount, toUnits } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { usePrefs } from '@/lib/prefs'
import { useBalances, usePrice, useProtection } from '@/lib/queries'
import { isTestToken, tokenIdentity } from '@/lib/tokens'
import { useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

/** Home: the money, its protection, and every action one tap away (the reference's Home, in Kannuki's words). */
export function Home() {
  const { account, net, wallet } = useWallet()
  const [prefs] = usePrefs()
  const sheets = useSheets()
  const t = useT()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const price = usePrice()
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  const [hideBackupCard, setHideBackupCard] = useState(false)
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

  return (
    <div className="space-y-6 px-4 py-6 lg:px-6 lg:py-8">
      {balances.isError && (
        <div className="rounded-2xl bg-error-muted px-4 py-3 text-sm font-medium text-error">
          QoreChain isn’t answering right now.{' '}
          {balances.data ? 'Showing the last balances we saw.' : 'Retrying…'}
        </div>
      )}
      {protection.data === 'none' && !empty && (
        <button
          type="button"
          onClick={() => sheets.open('protect')}
          className="flex w-full items-center gap-3 rounded-3xl bg-warning-muted p-4 text-left lg:mx-auto lg:max-w-[460px]"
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

      {empty ? (
        <div className="flex flex-col items-center rounded-3xl bg-surface px-6 py-8 text-center lg:mx-auto lg:max-w-[460px]">
          <FundArt className="h-[104px] w-auto" />
          <h2 className="mt-4 text-[26px] leading-tight font-bold lg:text-[30px]">{t('home.fund.title')}</h2>
          <p className="mt-1 text-muted-foreground">
            {t(net.testnetOnlyFeatures ? 'home.fund.body' : 'home.fund.bodyMainnet')}
          </p>
          <button
            type="button"
            onClick={() => sheets.open('add-funds')}
            className="mt-6 h-14 w-full rounded-full bg-primary text-[17px] font-semibold text-primary-foreground"
          >
            {t('home.fund.cta')}
          </button>
        </div>
      ) : (
        <HeroBalance
          value={totalUsd}
          changeUsd={changeUsd}
          changePct={changePct}
          loading={balances.isLoading || price.isLoading}
        />
      )}

      <div className="grid grid-cols-4 gap-2 lg:mx-auto lg:max-w-[460px]">
        <ActionTile label={t('home.send')} Icon={ArrowUpRight} onClick={() => sheets.open('send')} />
        <ActionTile label={t('home.receive')} Icon={ArrowDownLeft} onClick={() => sheets.open('receive')} />
        <ActionTile label={t('home.swap')} Icon={ArrowLeftRight} onClick={() => sheets.open('swap')} />
        <ActionTile label={t('home.scan')} Icon={ScanLine} onClick={() => sheets.open('scan')} />
      </div>

      {net.testnetOnlyFeatures && !empty && (
        <div className="flex items-center gap-4 rounded-3xl bg-surface p-5 lg:mx-auto lg:max-w-[460px]">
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
        <div className="relative flex items-center gap-4 rounded-3xl border p-4 lg:mx-auto lg:w-full lg:max-w-[460px]">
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

      <section>
        <h2 className="px-2 pb-1 text-[15px] font-semibold">{t('home.tokens')}</h2>
        {balances.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface" />
            ))}
          </div>
        ) : (
          rows
            .filter((r) => r.denom === 'uqor' || r.total > 0n || prefs.showEmptyTokens)
            .filter((r) => prefs.showTestTokens || !isTestToken(r.denom))
            .map((r) => (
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
    </div>
  )
}
