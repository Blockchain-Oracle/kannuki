'use client'

import { ChevronLeft, X } from 'lucide-react'
import { createContext, type ReactNode, useContext } from 'react'

/** Set by SheetPage: the flow is a page in the column (back chevron leaves it), not a modal (a cross closes it). */
export const PageContext = createContext(false)

/**
 * The flow's header, as the reference's pushed pages: back on the left, the title centred, one action on the right.
 * On a page with no inner step, the back chevron leaves the flow; a cross appears only while an inner step can go back.
 */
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
  const inPage = useContext(PageContext)
  const back = onBack ?? (inPage ? onClose : undefined)
  const showClose = Boolean(onClose) && !(inPage && !onBack)
  return (
    <div
      className={`sticky top-0 z-10 grid shrink-0 grid-cols-[minmax(44px,auto)_1fr_minmax(44px,auto)] items-center bg-background/90 px-2 backdrop-blur ${inPage ? 'h-16' : 'h-14'}`}
    >
      <div>
        {back && (
          <button
            type="button"
            onClick={back}
            aria-label="Back"
            className="grid size-10 place-items-center rounded-full hover:bg-surface"
          >
            <ChevronLeft className="size-6" />
          </button>
        )}
      </div>
      <h2 className={`truncate text-center font-semibold ${inPage ? 'text-[17px]' : 'text-[15px]'}`}>
        {title}
      </h2>
      <div className="flex justify-end">
        {right}
        {/* The cross stays beside a flow's own action (gear, ⋮) whenever the flow can be closed from here. */}
        {showClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-10 place-items-center rounded-full hover:bg-surface"
          >
            <X className="size-5" />
          </button>
        )}
      </div>
    </div>
  )
}
