import { Check } from 'lucide-react'

/**
 * The pairing number, drawn the same way on the laptop and on the phone so the two can be matched at a glance:
 * six digits in two groups of three. On the laptop it is one of three choices to tap; on the phone it just shows.
 */
export function PairCode({
  code,
  selected,
  disabled,
  onPick,
}: {
  code: string
  selected?: boolean
  disabled?: boolean
  onPick?: () => void
}) {
  const digits = (
    <span className="tabular text-[30px] leading-none font-semibold tracking-[0.06em]" data-pair-code={code}>
      {code.slice(0, 3)}
      <span className="inline-block w-3" />
      {code.slice(3)}
    </span>
  )
  const tile = 'relative flex h-[76px] w-full items-center justify-center rounded-3xl transition-colors'
  if (!onPick) return <div className={`${tile} bg-surface`}>{digits}</div>
  return (
    // biome-ignore lint/a11y/useSemanticElements: a tile-sized choice, drawn as a button
    <button
      type="button"
      role="radio"
      aria-checked={Boolean(selected)}
      aria-label={`${code.slice(0, 3)} ${code.slice(3)}`}
      disabled={disabled}
      onClick={onPick}
      className={`${tile} disabled:opacity-60 ${
        selected ? 'bg-primary text-primary-foreground' : 'bg-surface hover:bg-surface-2'
      }`}
    >
      {digits}
      {selected && <Check className="absolute right-5 size-5" />}
    </button>
  )
}
