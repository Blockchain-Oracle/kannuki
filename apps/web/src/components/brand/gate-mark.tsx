/**
 * Kannuki's mark: a gate's two posts with the bar (閂) across them. The bar is the success colour: it is key two, the part a
 * stolen seed phrase doesn't have.
 */
export function GateMark({
  className,
  barClassName = 'fill-success',
}: {
  className?: string
  barClassName?: string
}) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="4.5" y="3" width="3" height="18" rx="1.2" className="fill-current" />
      <rect x="16.5" y="3" width="3" height="18" rx="1.2" className="fill-current" />
      <rect x="2" y="9.5" width="20" height="4" rx="1.4" className={barClassName} />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className ?? ''}`}>
      <GateMark className="size-6" />
      <span className="text-[17px]">Kannuki</span>
    </span>
  )
}
