'use client'

import { Check } from 'lucide-react'
import { Fragment } from 'react'

/**
 * "Did you write the backup code down?": the characters after its last dash, read back from the paper. Plain words
 * instead of "group", and forgiving: typing the last two groups, lowercase or with spaces still counts, as long as what
 * was typed is how the code ends.
 */
const norm = (x: string) => x.toUpperCase().replace(/[^0-9A-Z]/g, '')

function lastGroup(code: string): string {
  const groups = code.split('-')
  return groups[groups.length - 1] ?? ''
}

/** A backup code that wraps only between its groups, so no line ever ends in half a group. */
export function BackupCodeText({ code }: { code: string }) {
  const groups = code.split('-')
  return (
    <>
      {groups.map((g, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed, ordered groups of one code
        <Fragment key={i}>
          <span className="whitespace-nowrap">
            {g}
            {i < groups.length - 1 ? '-' : ''}
          </span>
          <wbr />
        </Fragment>
      ))}
    </>
  )
}

export function codeEndMatches(code: string, typed: string): boolean {
  const last = norm(lastGroup(code))
  const t = norm(typed)
  return last.length > 0 && t.endsWith(last) && norm(code).endsWith(t)
}

export function CodeEndCheck({
  code,
  value,
  onChange,
  className = '',
}: {
  code: string
  value: string
  onChange: (v: string) => void
  className?: string
}) {
  const n = norm(lastGroup(code)).length
  const ok = codeEndMatches(code, value)
  const wrong = !ok && norm(value).length >= n
  return (
    <label className={`block ${className}`}>
      <span className="text-sm text-muted-foreground">
        To check you wrote it down, type its last {n} characters (after the last dash)
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={'_'.repeat(n)}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        aria-invalid={wrong}
        className="mt-1 h-12 w-full rounded-xl bg-surface px-4 font-mono text-[17px] tracking-[0.12em] uppercase outline-none placeholder:text-muted-foreground/50 focus:ring-2 focus:ring-ring"
      />
      {ok && (
        <span className="mt-1.5 flex items-center gap-1 text-sm font-medium text-success">
          <Check className="size-4" /> That matches.
        </span>
      )}
      {wrong && (
        <span className="mt-1.5 block text-sm text-error">
          That isn’t how your code ends. Type the {n} characters after its last dash.
        </span>
      )}
    </label>
  )
}
