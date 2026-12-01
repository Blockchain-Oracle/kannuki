'use client'

/**
 * Every action opens here, never as a page change: a right panel at ≥1024 px (Home stays visible) and a
 * full-height bottom drawer on a phone. One sheet at a time; multi-step flows stay inside it.
 */
import type { ReactNode } from 'react'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useWide } from '@/hooks/use-media-query'

export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** For screen readers; the visible title is in SheetHeader. */
  title: string
  description?: string
  children: ReactNode
}) {
  const wide = useWide()
  if (wide) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="gap-0 border-l bg-background p-0 data-[side=right]:w-[440px] data-[side=right]:max-w-none data-[side=right]:sm:max-w-none [box-shadow:var(--sheet-shadow)]"
        >
          <SheetTitle className="sr-only">{title}</SheetTitle>
          <SheetDescription className="sr-only">{description ?? title}</SheetDescription>
          <div className="flex h-full flex-col overflow-y-auto">{children}</div>
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="h-[94dvh] max-h-[94dvh] rounded-t-3xl border-t bg-background data-[vaul-drawer-direction=bottom]:max-h-[94dvh]">
        <DrawerTitle className="sr-only">{title}</DrawerTitle>
        <DrawerDescription className="sr-only">{description ?? title}</DrawerDescription>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      </DrawerContent>
    </Drawer>
  )
}
