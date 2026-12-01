'use client'

import {
  BookOpen,
  ChevronRight,
  Contact,
  HelpCircle,
  LifeBuoy,
  type Lock,
  Network,
  Settings,
  ShieldAlert,
  Smartphone,
} from 'lucide-react'
import Link from 'next/link'
import { SheetHeader } from '@/components/shell/sheet-header'
import type { SheetName } from '@/lib/wallet/sheets'
import { useSheets } from '@/lib/wallet/sheets'

function Item({
  Icon,
  label,
  onClick,
  href,
}: {
  Icon: typeof Lock
  label: string
  onClick?: () => void
  href?: string
}) {
  const cls = 'flex w-full items-center gap-4 rounded-2xl px-3 py-3.5 text-left hover:bg-hover'
  const inner = (
    <>
      <Icon className="size-5" strokeWidth={1.75} />
      <span className="flex-1 font-medium">{label}</span>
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
  return (
    <>
      <SheetHeader title="Menu" onClose={onClose} />
      <div className="px-3 pb-8">
        <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Manage
        </p>
        <Item Icon={Contact} label="Contacts" onClick={go('contacts')} />
        <Item Icon={Network} label="Network" onClick={go('network')} />
        <Item Icon={Smartphone} label="Install on this device" onClick={go('install')} />
        <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Learn
        </p>
        <Item Icon={HelpCircle} label="How it works" onClick={go('how')} />
        <Item Icon={ShieldAlert} label="Try to rob me" href="/rob-me" />
        <p className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Help and settings
        </p>
        <Item Icon={Settings} label="Settings" onClick={go('settings')} />
        <Item Icon={LifeBuoy} label="Support" onClick={go('support')} />
      </div>
    </>
  )
}
