import type { Debt, Subscription, Wallet } from "@/lib/finance-types"
import { addMonths } from "@/lib/utils"

/**
 * Daily-wallet money left per day until the cycle ends, after bills and debts
 * that fall due before then. Expected income is left out on purpose.
 */
export function safeToSpend({
  wallets,
  subscriptions,
  debts,
  today,
  cycleEnd,
}: {
  wallets: Wallet[]
  subscriptions: Subscription[]
  debts: Debt[]
  today: string
  cycleEnd: string
}) {
  const balance = wallets
    .filter((wallet) => wallet.type === "daily")
    .reduce((sum, wallet) => sum + wallet.balance, 0)

  let bills = 0
  for (const item of subscriptions) {
    if (!item.active || item.direction !== "expense" || !item.next_due_date) continue
    let occurrence = 0
    let due = item.next_due_date
    while (due <= cycleEnd) {
      bills += item.amount
      occurrence += 1
      // Counted from the first date so a month-end bill does not drift.
      due = addMonths(item.next_due_date, occurrence * Math.max(1, item.interval_months))
    }
  }

  const owed = debts
    .filter(
      (debt) =>
        debt.status === "active" &&
        debt.type === "hutang" &&
        debt.due_date &&
        debt.due_date <= cycleEnd,
    )
    .reduce((sum, debt) => sum + Math.max(0, debt.amount - debt.paid_amount), 0)

  const days = Math.max(1, Math.round((Date.parse(cycleEnd) - Date.parse(today)) / 86_400_000) + 1)
  const available = balance - bills - owed
  return {
    balance,
    bills,
    debts: owed,
    available,
    days,
    perDay: Math.max(0, Math.floor(available / days)),
  }
}
