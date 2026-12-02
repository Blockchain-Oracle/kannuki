import { Check } from 'lucide-react'

/**
 * How an account becomes protected, as three steps with the current one marked: the wallet exists, its first QOR
 * arrives, its second key registers itself on QoreChain. Shown while an account is still on the way there.
 */
export function ProtectionSteps({ funded, protectedNow }: { funded: boolean; protectedNow: boolean }) {
  const steps = [
    { label: 'Wallet made', done: true },
    { label: 'First QOR arrives', done: funded || protectedNow },
    { label: 'Second key registers', done: protectedNow },
  ]
  const current = steps.findIndex((s) => !s.done)
  return (
    <ol className="flex items-start">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex flex-1 flex-col items-center text-center">
          {/* The line to the next step. */}
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className={`absolute top-[13px] left-1/2 h-0.5 w-full ${steps[i + 1]?.done ? 'bg-foreground' : 'bg-foreground/15'}`}
            />
          )}
          <span
            className={`relative z-10 grid size-7 place-items-center rounded-full ${
              s.done
                ? 'bg-foreground text-background'
                : i === current
                  ? 'bg-background ring-2 ring-foreground'
                  : 'bg-background ring-2 ring-foreground/15'
            }`}
          >
            {s.done ? (
              <Check className="size-4" />
            ) : i === current ? (
              <span className="size-2 rounded-full bg-foreground motion-safe:animate-pulse" />
            ) : null}
          </span>
          <span
            className={`mt-2 px-1 text-xs leading-tight ${s.done || i === current ? 'font-semibold' : 'text-muted-foreground'}`}
          >
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  )
}
