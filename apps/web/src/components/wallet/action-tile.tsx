import type { LucideIcon } from 'lucide-react'

/** One of Home's four big actions (Send, Receive, Swap, Scan). */
export function ActionTile({
  label,
  Icon,
  onClick,
  disabled,
}: {
  label: string
  Icon: LucideIcon
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface text-[15px] font-medium transition-colors hover:bg-hover active:scale-[0.98] disabled:opacity-40"
    >
      <Icon className="size-5" strokeWidth={1.75} />
      {label}
    </button>
  )
}
