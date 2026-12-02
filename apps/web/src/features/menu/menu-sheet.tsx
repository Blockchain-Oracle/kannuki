'use client'

import {
  Bell,
  BookOpen,
  ChevronRight,
  Contact,
  HelpCircle,
  LifeBuoy,
  type Lock,
  Lock as LockIcon,
  Network,
  PlugZap,
  Puzzle,
  Settings,
  ShieldAlert,
  Smartphone,
} from 'lucide-react'
import Link from 'next/link'
import { lockNow } from '@/components/shell/lock-gate'
import { SheetHeader } from '@/components/shell/sheet-header'
import { useNotices } from '@/features/notifications/notices'
import { useT } from '@/lib/i18n'
import { inExtension } from '@/lib/nav'
import { usePrefs } from '@/lib/prefs'
import type { SheetName } from '@/lib/wallet/sheets'
import { useSheets } from '@/lib/wallet/sheets'

function Item({
  Icon,
  label,
  onClick,
  href,
  badge,
}: {
  Icon: typeof Lock
  label: string
  onClick?: () => void
  href?: string
  badge?: number
}) {
  const cls = 'flex w-full items-center gap-4 rounded-2xl px-3 py-3.5 text-left hover:bg-hover'
  const inner = (
    <>
      <Icon className="size-5" strokeWidth={1.75} />
      <span className="flex-1 font-medium">{label}</span>
      {badge ? (
        <span className="grid min-w-5 place-items-center rounded-full bg-error px-1.5 text-xs font-bold text-white">
          {badge}
        </span>
      ) : null}
      <ChevronRight className="size-4 text-muted-foreground" />
    </>
  )
  return href ? (
    <Link href={href as '/rob-me'} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  )
}

/** The menu: everything that isn't one of the four places. */
export function MenuSheet({ onClose }: { onClose: () => void }) {
  const sheets = useSheets()
  const go = (n: SheetName) => () => sheets.open(n)
  const { unseen } = useNotices()
  const t = useT()
  const [prefs] = usePrefs()
  return (
    <>
      <SheetHeader title={t('menu.title')} onClose={onClose} />
      <div className="px-3 pb-8">
        <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('menu.manage')}
        </p>
        <Item Icon={Contact} label={t('menu.contacts')} onClick={go('contacts')} />
        <Item
          Icon={Bell}
          label={t('menu.notifications')}
          onClick={go('notifications')}
          badge={unseen || undefined}
        />
        <Item Icon={Network} label={t('menu.network')} onClick={go('network')} />
        <Item Icon={Smartphone} label={t('menu.install')} onClick={go('install')} />
        {!inExtension() && <Item Icon={Puzzle} label={t('menu.extension')} href="/docs/extension" />}
        {inExtension() && <Item Icon={PlugZap} label={t('menu.sites')} onClick={go('sites')} />}
        <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('menu.learn')}
        </p>
        <Item Icon={HelpCircle} label={t('menu.how')} onClick={go('how')} />
        <Item Icon={ShieldAlert} label={t('menu.rob')} href="/rob-me" />
        <Item Icon={BookOpen} label={t('menu.docs')} href="/docs" />
        <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t('menu.help')}
        </p>
        <Item Icon={Settings} label={t('menu.settings')} onClick={go('settings')} />
        <Item Icon={LifeBuoy} label={t('menu.support')} onClick={go('support')} />
        {prefs.lockOnOpen && (
          <Item
            Icon={LockIcon}
            label="Lock"
            onClick={() => {
              onClose()
              lockNow()
            }}
          />
        )}
      </div>
    </>
  )
}
