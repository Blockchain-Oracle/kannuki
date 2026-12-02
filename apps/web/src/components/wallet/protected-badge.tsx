import { GateMark } from '@/components/brand/gate-mark'

/** The account's protection at a glance: success colour when key two is on chain, warning until then. */
export function ProtectedBadge({
  protectedNow,
  compact = false,
}: {
  protectedNow: boolean
  compact?: boolean
}) {
  return protectedNow ? (
    <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-success-muted px-2.5 text-xs font-semibold whitespace-nowrap text-success">
      <GateMark className="size-3.5 text-success" barClassName="fill-success" />
      {compact ? null : 'Protected'}
    </span>
  ) : (
    <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-warning-muted px-2.5 text-xs font-semibold whitespace-nowrap text-warning">
      <GateMark className="size-3.5 text-warning" barClassName="fill-warning/40" />
      {compact ? null : 'Not protected yet'}
    </span>
  )
}
