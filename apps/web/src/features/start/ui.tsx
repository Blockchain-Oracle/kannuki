import type { ReactNode } from 'react'
import { Logo } from '@/components/brand/gate-mark'

export function StartFrame({
  step,
  total,
  children,
}: {
  step?: number
  total?: number
  children: ReactNode
}) {
  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-5 pb-8">
      <div className="flex items-center justify-between">
        <Logo />
        {step !== undefined && total ? (
          <div className="flex gap-1.5">
            <span className="sr-only">{`Step ${step} of ${total}`}</span>
            {Array.from({ length: total }, (_, i) => `dot-${i}`).map((id, i) => (
              <span
                key={id}
                className={`h-1.5 rounded-full transition-all ${i < step ? 'w-5 bg-foreground' : 'w-1.5 bg-surface-2'}`}
              />
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col pt-10">{children}</div>
    </div>
  )
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  busy,
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  busy?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className={`inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-[17px] font-semibold text-primary-foreground transition-opacity disabled:opacity-40 ${className}`}
    >
      {busy ? (
        <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : null}
      {children}
    </button>
  )
}

export function SecondaryButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-14 w-full items-center justify-center rounded-full bg-surface text-[17px] font-semibold transition-colors hover:bg-surface-2 disabled:opacity-50"
    >
      {children}
    </button>
  )
}

export function Notice({ tone, children }: { tone: 'error' | 'warning' | 'success'; children: ReactNode }) {
  const cls =
    tone === 'error'
      ? 'bg-error-muted text-error'
      : tone === 'warning'
        ? 'bg-warning-muted text-warning'
        : 'bg-success-muted text-success'
  return <div className={`rounded-2xl px-4 py-3 text-sm font-medium ${cls}`}>{children}</div>
}
