import { ArrowLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Logo } from '@/components/brand/gate-mark'

/**
 * The first-run card: one centred card on the app's frame (the whole screen on a phone), a back arrow and a progress
 * bar across its top, and the step's own content with its main button at the bottom.
 */
export function StartFrame({
  progress,
  onBack,
  children,
}: {
  /** 0 to 1; leave out on screens that aren't a step. */
  progress?: number
  onBack?: () => void
  children: ReactNode
}) {
  const pct = progress === undefined ? null : Math.round(Math.min(1, Math.max(0, progress)) * 100)
  return (
    <div className="relative isolate flex flex-1 flex-col items-center bg-frame sm:justify-center sm:px-5 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[image:var(--frame-glow)]"
      />
      <Link href="/" aria-label="Kannuki, home" className="mb-6 hidden sm:block">
        <Logo />
      </Link>
      <div className="relative flex w-full flex-1 flex-col overflow-hidden bg-background sm:min-h-[680px] sm:max-w-[520px] sm:flex-none sm:rounded-[36px] sm:shadow-[0_30px_80px_rgb(14_16_22/0.14)]">
        <div className="flex h-16 shrink-0 items-center gap-3 px-4 sm:px-6">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-surface"
            >
              <ArrowLeft className="size-5" />
            </button>
          ) : (
            <span className="shrink-0 px-2 sm:hidden">
              <Logo />
            </span>
          )}
          {pct !== null && (
            <div className="mx-2 h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2">
              <div
                role="progressbar"
                aria-label="Setup progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="h-full rounded-full bg-foreground transition-[width] duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col px-6 pb-7 sm:px-9 sm:pb-9">{children}</div>
      </div>
    </div>
  )
}

/** One way to start, as a row: what it is, one line about it, and where it goes. */
export function OptionRow({
  title,
  line,
  onClick,
  disabled,
}: {
  title: string
  line: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-3xl bg-surface px-5 py-4 text-left transition-colors hover:bg-surface-2 disabled:opacity-50"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{line}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </button>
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
