import { describe, expect, test } from "bun:test"
import { expenseBreakdown } from "@/lib/expense-breakdown"
import {
  type Category,
  calculateLedgerBalances,
  type FinanceTransaction,
  spentAmount,
} from "@/lib/finance-types"

const food = { id: "food", name: "Makanan", parent_id: null } as Category
const send = {
  type: "expense",
  amount: 100_000,
  fee: 2_500,
  category_id: "food",
  transaction_date: "2027-01-02",
} as FinanceTransaction

describe("biaya transfer pada pengeluaran", () => {
  test("takes the amount and the fee from the wallet", () => {
    const entry = { type: "expense" as const, amount: 100_000, fee: 2_500, walletId: "w" }

    expect(
      calculateLedgerBalances({ w: 200_000 }, null, { ...entry, targetWalletId: null }),
    ).toEqual({ w: 97_500 })
    expect(() =>
      calculateLedgerBalances({ w: 100_000 }, null, { ...entry, targetWalletId: null }),
    ).toThrow("tidak mencukupi")
  })

  test("counts the fee as spending", () => {
    expect(spentAmount(send)).toBe(102_500)
    expect(spentAmount({ type: "transfer", amount: 100_000, fee: 2_500 })).toBe(2_500)
    expect(spentAmount({ type: "income", amount: 100_000, fee: 0 })).toBe(0)
  })

  test("reports the fee under Biaya transfer, apart from the category", () => {
    const groups = expenseBreakdown([send], [food], "2027-01-01", "2027-01-31")

    expect(groups.map((group) => [group.key, group.value])).toEqual([
      ["food", 100_000],
      ["transfer-fee", 2_500],
    ])
  })
})
