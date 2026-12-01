'use client'

/**
 * Every shared piece in its states, light and dark, at phone and desktop width. Specimen values below are labelled
 * as specimens; live data arrives through the same components on the wallet's own screens.
 */
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Moon, ScanLine, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/brand/gate-mark'
import { AppHeader } from '@/components/shell/app-header'
import { BottomTabs } from '@/components/shell/bottom-tabs'
import { ResponsiveSheet } from '@/components/shell/responsive-sheet'
import { SheetHeader } from '@/components/shell/sheet-header'
import { ActionTile } from '@/components/wallet/action-tile'
import { HeroBalance } from '@/components/wallet/hero-balance'
import { NetworkChip } from '@/components/wallet/network-chip'
import { ProtectedBadge } from '@/components/wallet/protected-badge'
import { TokenRow } from '@/components/wallet/token-row'
import { tokenIdentity } from '@/lib/tokens'

/** Kannuki's deployer on testnet (a real address, used here only as a specimen). */
const SPECIMEN = {
  qor1: 'qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv',
  evm: '0x96ADe9fd744dE3906bFAd796B69b777B89Fb78da',
}
const FUSD = 'erc20:0x97143B771D34ddb9130b807b135Ae675A5a963CA'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 py-6">
      <h2 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  )
}

export function Gallery() {
  const { resolvedTheme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return (
    <div className="mx-auto w-full max-w-[480px] flex-1">
      <div className="flex items-center justify-between px-4 py-4">
        <Logo />
        <button
          type="button"
          aria-label="Switch theme"
          onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          className="grid size-10 place-items-center rounded-full bg-surface"
        >
          {mounted && resolvedTheme === 'light' ? <Moon className="size-4" /> : <Sun className="size-4" />}
        </button>
      </div>

      <div className="overflow-hidden rounded-3xl border">
        <AppHeader
          accountName="Account 1"
          qor1={SPECIMEN.qor1}
          evm={SPECIMEN.evm}
          protectedNow
          network="testnet"
          menuBadge={2}
        />
        <div className="space-y-5 px-4 py-6">
          <HeroBalance value={loading ? null : 1284.5} changeUsd={18.2} changePct={1.44} loading={loading} />
          <div className="grid grid-cols-4 gap-2">
            <ActionTile label="Send" Icon={ArrowUpRight} onClick={() => setOpen(true)} />
            <ActionTile label="Receive" Icon={ArrowDownLeft} />
            <ActionTile label="Swap" Icon={ArrowLeftRight} />
            <ActionTile label="Scan" Icon={ScanLine} />
          </div>
          <div>
            <TokenRow
              token={tokenIdentity('uqor')}
              amount={1250_000000n}
              decimals={6}
              priceUsd={0.0412}
              changePct={3.85}
              chip="Stake"
            />
            <TokenRow token={tokenIdentity(FUSD)} amount={40_399313n} decimals={6} priceUsd={null} />
            <TokenRow
              token={tokenIdentity('ibc/x', 'uatom', 'uatom')}
              amount={112000n}
              decimals={6}
              priceUsd={null}
            />
          </div>
        </div>
        <BottomTabs />
      </div>

      <div className="px-4">
        <Section title="States">
          <button
            type="button"
            onClick={() => setLoading((v) => !v)}
            className="rounded-full bg-surface px-4 py-2 text-sm font-medium"
          >
            {loading ? 'Show loaded' : 'Show loading'}
          </button>
        </Section>
        <Section title="Protection and network">
          <div className="flex flex-wrap gap-2">
            <ProtectedBadge protectedNow />
            <ProtectedBadge protectedNow={false} />
            <NetworkChip network="testnet" />
            <NetworkChip network="mainnet" />
          </div>
        </Section>
        <Section title="Buttons">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="h-12 rounded-full bg-primary px-6 font-semibold text-primary-foreground"
            >
              Approve with Face ID
            </button>
            <button type="button" className="h-12 rounded-full bg-surface px-6 font-semibold">
              Cancel
            </button>
            <button
              type="button"
              disabled
              className="h-12 rounded-full bg-surface px-6 font-semibold text-muted-foreground"
            >
              Enter an amount
            </button>
          </div>
        </Section>
        <Section title="Type">
          <p className="font-display text-[52px] leading-none">$1,284.50</p>
          <p className="text-[17px] font-semibold">Send 12 fUSD to Mama</p>
          <p className="text-[15px] text-muted-foreground">Approved with both keys</p>
          <p className="font-mono text-xs text-muted-foreground">{SPECIMEN.qor1}</p>
        </Section>
      </div>

      <ResponsiveSheet open={open} onOpenChange={setOpen} title="Send">
        <SheetHeader title="Send" onClose={() => setOpen(false)} />
        <div className="space-y-4 px-4 pb-8">
          <p className="text-sm text-muted-foreground">
            Sheets open as a right panel on a laptop and a full-height drawer on a phone.
          </p>
          <div className="h-40 rounded-3xl bg-surface" />
        </div>
      </ResponsiveSheet>
    </div>
  )
}
