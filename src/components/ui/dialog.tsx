import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import type * as React from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogClose = DialogPrimitive.Close

function DialogContent({ className, children, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm data-closed:hidden data-open:animate-in data-open:fade-in-0" />
      <DialogPrimitive.Popup
        aria-modal="true"
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 grid max-h-[92svh] gap-5 overflow-y-auto overscroll-contain rounded-t-4xl bg-popover p-5 text-popover-foreground shadow-xl outline-none duration-normal data-closed:hidden data-open:animate-in data-open:slide-in-from-bottom-4 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-4xl sm:data-open:zoom-in-95",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          render={
            <Button
              aria-label="Tutup"
              className="absolute right-4 top-4 z-20"
              size="icon"
              variant="ghost"
            />
          }
        >
          <HugeiconsIcon icon={Cancel01Icon} />
        </DialogPrimitive.Close>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "sticky -top-5 z-10 -mx-5 flex flex-col gap-1.5 bg-popover px-5 pb-2 pr-14 pt-5",
        className,
      )}
      {...props}
    />
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return <DialogPrimitive.Title className={cn("text-subtitle", className)} {...props} />
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      className={cn("text-sm leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "sticky -bottom-5 z-10 -mx-5 flex gap-2 border-t bg-popover px-5 pb-5 pt-3 max-sm:[&>button:last-child]:min-w-0 max-sm:[&>button:last-child]:flex-1 sm:justify-end",
        className,
      )}
      {...props}
    />
  )
}

/** Cancel and submit pair for footers that also carry a delete button. */
function DialogFooterActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex gap-2 max-sm:w-full max-sm:[&>button:last-child]:min-w-0 max-sm:[&>button:last-child]:flex-1",
        className,
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogFooterActions,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
}
