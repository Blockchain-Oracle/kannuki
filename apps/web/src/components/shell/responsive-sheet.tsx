'use client'

/**
 * The small modal for quick choices (network, add funds, the menu), as the reference does them: a compact card in the
 * middle of the screen on wide screens, a bottom sheet as tall as its content on a phone. Flows don't use this: they
 * open as pages in the wallet's column (SheetPage).
 */
import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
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
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="block max-h-[85dvh] gap-0 overflow-y-auto rounded-[24px] border bg-background p-0 ring-0 shadow-2xl sm:max-w-[440px]"
        >
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <DialogDescription className="sr-only">{description ?? title}</DialogDescription>
          <div className="flex flex-col pb-2">{children}</div>
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="rounded-t-[28px] border-t bg-background data-[vaul-drawer-direction=bottom]:max-h-[88dvh]">
        <DrawerTitle className="sr-only">{title}</DrawerTitle>
        <DrawerDescription className="sr-only">{description ?? title}</DrawerDescription>
        <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain pb-[max(env(safe-area-inset-bottom),12px)]">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
