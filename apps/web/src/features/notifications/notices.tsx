'use client'

/**
 * Notifications, worked out from the chain and this wallet (no server keeps a list about you): money received in the
 * last day, vault withdrawals ready to release, the allowance's renewal, an unsaved backup, an unfinished lock
 * change, an unprotected account. Things that need you always count; "received" ones count until seen.
 */
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  type Bell,
  Check,
  Clock,
  KeyRound,
  RefreshCcw,
  ShieldAlert,
  Wallet,
} from 'lucide-react'
import { useCallback, useSyncExternalStore } from 'react'
import { SheetHeader } from '@/components/shell/sheet-header'
import { allowanceState, RENEW_WITHIN_DAYS } from '@/lib/chain/allowance'
import { history, vaultOf } from '@/lib/chain/reads'
import { vaultState } from '@/lib/chain/vault'
import { formatAmount, formatWhen } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { lockChangeUnfinished } from '@/lib/keys/rotate'
import { useBalances, useProtection } from '@/lib/queries'
import { tokenIdentity } from '@/lib/tokens'
import { type SheetName, useSheets } from '@/lib/wallet/sheets'
import { useWallet } from '@/lib/wallet/wallet-context'

export interface Notice {
  id: string
  kind: 'action' | 'info'
  Icon: typeof Bell
  title: string
  body: string
  when?: string
  open?: { sheet: SheetName; params?: Record<string, string> }
}

const SEEN_KEY = 'kannuki:seen-notices'
const subs = new Set<() => void>()
let seenCache: string[] | null = null
const readSeen = () => {
  seenCache ??= JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]
  return seenCache
}

function useSeen(): [string[], (ids: string[]) => void] {
  const seen = useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    readSeen,
    () => [] as string[],
  )
  const mark = useCallback((ids: string[]) => {
    seenCache = [...new Set([...readSeen(), ...ids])].slice(-200)
    localStorage.setItem(SEEN_KEY, JSON.stringify(seenCache))
    for (const s of subs) s()
  }, [])
  return [seen, mark]
}

export function useNotices(): { notices: Notice[]; unseen: number; markSeen: () => void } {
  const { net, account, wallet } = useWallet()
  const [seen, mark] = useSeen()
  const balances = useBalances(net, account?.qor1, account?.evm)
  const protection = useProtection(net, account?.qor1, account?.pqPublicKeyHex)
  const recent = useQuery({
    queryKey: ['history', net.id, account?.qor1],
    queryFn: () => history(net, account?.qor1 ?? ''),
    enabled: Boolean(account),
    refetchInterval: 30_000,
  })
  const allowance = useQuery({
    queryKey: ['allowance', net.id, account?.qor1],
    queryFn: () => allowanceState(net, account?.qor1 ?? ''),
    enabled: Boolean(account) && net.testnetOnlyFeatures,
  })
  const vaultAddr = useQuery({
    queryKey: ['vault', net.id, account?.evm],
    queryFn: () => vaultOf(net, account?.evm ?? ''),
    enabled: Boolean(account) && net.testnetOnlyFeatures,
  })
  const vault = useQuery({
    queryKey: ['vault-state', net.id, vaultAddr.data?.address],
    queryFn: () => vaultState(net, vaultAddr.data?.address ?? ''),
    enabled: Boolean(vaultAddr.data?.address),
  })

  const notices: Notice[] = []
  if (wallet && lockChangeUnfinished(wallet))
    notices.push({
      id: 'lock-change',
      kind: 'action',
      Icon: RefreshCcw,
      title: 'Finish your lock change',
      body: 'Some accounts still use the old backup code.',
      open: { sheet: 'lock' },
    })
  const hasFunds = (balances.data ?? []).some((b) => b.main + b.evm > 0n)
  if (protection.data === 'none' && hasFunds)
    notices.push({
      id: 'protect',
      kind: 'action',
      Icon: ShieldAlert,
      title: 'Protect this account',
      body: 'Your 12 words alone can still move it until your second key is registered.',
      open: { sheet: 'protect' },
    })
  if (wallet && !wallet.backupSavedAt)
    notices.push({
      id: 'backup',
      kind: 'action',
      Icon: KeyRound,
      title: 'Save your backup',
      body: 'Write down your 12 words and backup code. Mainnet needs it.',
      open: { sheet: 'backup' },
    })
  if (allowance.data?.on && allowance.data.daysLeft <= RENEW_WITHIN_DAYS)
    notices.push({
      id: 'allowance-renew',
      kind: 'action',
      Icon: Wallet,
      title: 'Renew your allowance',
      body: `It stops in ${allowance.data.daysLeft} days.`,
      open: { sheet: 'allowance' },
    })
  const now = Date.now() / 1000
  for (const p of vault.data?.pending ?? []) {
    if (p.releaseAt <= now)
      notices.push({
        id: `vault-ready-${p.id}`,
        kind: 'action',
        Icon: Clock,
        title: 'A vault withdrawal is ready',
        body: `${formatAmount(p.amountWei / 1_000_000_000_000n, 6)} QOR can be released now.`,
        open: { sheet: 'vault' },
      })
  }
  const dayAgo = Date.now() - 86_400_000
  for (const h of recent.data ?? []) {
    if (h.kind !== 'received' || new Date(h.time).getTime() < dayAgo) continue
    const c = h.coins.find((x) => x.amount > 0n)
    if (!c) continue
    const id = tokenIdentity(c.denom)
    const dec = (balances.data ?? []).find((b) => b.denom === c.denom)?.decimals ?? 6
    notices.push({
      id: `rx-${h.hash}`,
      kind: 'info',
      Icon: ArrowDownLeft,
      title: `Received ${formatAmount(c.amount, dec)} ${id.symbol}`,
      body: h.counterparty ? `From ${h.counterparty.slice(0, 12)}…` : 'Into this account',
      when: h.time,
    })
  }
  const unseen = notices.filter((n) => n.kind === 'action' || !seen.includes(n.id)).length
  return { notices, unseen, markSeen: () => mark(notices.filter((n) => n.kind === 'info').map((n) => n.id)) }
}

export function NotificationsSheet({ onClose }: { onClose: () => void }) {
  const t = useT()
  const sheets = useSheets()
  const { notices, markSeen } = useNotices()
  return (
    <>
      <SheetHeader
        title={t('notifications.title')}
        onClose={() => {
          markSeen()
          onClose()
        }}
      />
      <div className="px-3 pb-8">
        {notices.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="grid size-14 place-items-center rounded-full bg-surface">
              <Check className="size-6 text-success" />
            </span>
            <p className="mt-4 font-semibold">{t('notifications.none')}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Money you receive and things that need you show up here.
            </p>
          </div>
        ) : (
          <ul>
            {notices.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  disabled={!n.open}
                  onClick={() => {
                    markSeen()
                    if (n.open) sheets.open(n.open.sheet, n.open.params)
                  }}
                  className="flex w-full items-start gap-3 rounded-2xl px-3 py-3 text-left hover:bg-surface disabled:hover:bg-transparent"
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-full ${n.kind === 'action' ? 'bg-warning-muted text-warning' : 'bg-success-muted text-success'}`}
                  >
                    <n.Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{n.title}</span>
                    <span className="block text-sm text-muted-foreground">{n.body}</span>
                    {n.when && (
                      <span className="block text-xs text-muted-foreground">{formatWhen(n.when)}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
