import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { ExpenseSlice } from "@/lib/expense-breakdown"
import { formatRelativeDate } from "@/lib/utils"

export function ExpenseDetailDialog({
  slice,
  money,
  onClose,
}: {
  slice: ExpenseSlice | null
  money: (value: number) => string
  onClose: () => void
}) {
  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open={slice !== null}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{slice?.name}</DialogTitle>
          <DialogDescription>
            {slice && `${slice.transactions.length} transaksi · ${money(slice.value)}`}
          </DialogDescription>
        </DialogHeader>
        <ul className="grid gap-1">
          {slice?.transactions.map((item) => (
            <li
              className="flex min-w-0 items-start justify-between gap-3 rounded-xl bg-secondary/55 p-3 text-sm"
              key={item.id}
            >
              <span className="min-w-0">
                <span className="block break-words font-medium">
                  {item.description || item.category_name || "Tanpa catatan"}
                </span>
                <span className="text-caption mt-0.5 block">
                  {formatRelativeDate(item.transaction_date)} · {item.wallet_name}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">
                {money(slice.key === "transfer-fee" ? item.fee : item.amount)}
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
