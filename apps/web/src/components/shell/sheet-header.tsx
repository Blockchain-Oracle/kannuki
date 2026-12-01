'use client'

import { ChevronLeft, X } from 'lucide-react'
import type { ReactNode } from 'react'

/** The in-sheet header: back on the left, the title centred, one action on the right (or close). */
export function SheetHeader({
  title,
  onBack,
  onClose,
  right,
}: {
  title: ReactNode
  onBack?: () => void
  onClose?: () => void
  right?: ReactNode
}) {
  return (
    <div className="sticky top-0 z-10 grid h-14 shrink-0 grid-cols-[44px_1fr_44px] items-center bg-background/90 px-2 backdrop-blur">
      <div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="grid size-10 place-items-center rounded-full hover:bg-surface"
          >
            <ChevronLeft className="size-5" />
          </button>
        )}
      </div>
      <h2 className="truncate text-center text-[15px] font-semibold">{title}</h2>
      <div className="flex justify-end">
        {right ??
          (onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid size-10 place-items-center rounded-full hover:bg-surface"
            >
              <X className="size-5" />
            </button>
          ))}
      </div>
    </div>
  )
}
