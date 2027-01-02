import { describe, expect, test } from "bun:test"
import { categoryShares, expenseBreakdown } from "@/lib/expense-breakdown"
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

  test("merges fees with the Biaya transfer category", () => {
    const fees = { id: "fees", name: "Biaya transfer", type: "expense" } as Category
    const admin = { ...send, id: "b", amount: 4_500, fee: 0, category_id: "fees" }
    const both = { ...send, id: "c", amount: 1_000, fee: 500, category_id: "fees" }
    const groups = expenseBreakdown(
      [{ ...send, id: "a" }, admin, both],
      [food, fees],
      "2027-01-01",
      "2027-01-31",
    )

    expect(groups.map((group) => [group.key, group.value])).toEqual([
      ["food", 100_000],
      ["fees", 8_500],
    ])
    expect(groups[1].transactions.map((item) => [item.id, item.amount])).toEqual([
      ["a", 2_500],
      ["b", 4_500],
      ["c", 1_500],
    ])
  })

  test("splits a transaction into its category and the fee", () => {
    const fees = { id: "fees", name: "Biaya transfer", type: "expense" } as Category

    expect(categoryShares(send, [food, fees])).toEqual([
      { categoryId: "food", amount: 100_000, isFee: false },
      { categoryId: "fees", amount: 2_500, isFee: true },
    ])
    expect(categoryShares({ ...send, type: "income", fee: 0 }, [fees])).toEqual([])
  })

  test("reports the fee under Biaya transfer, apart from the category", () => {
    const groups = expenseBreakdown([send], [food], "2027-01-01", "2027-01-31")

    expect(groups.map((group) => [group.key, group.value])).toEqual([
      ["food", 100_000],
      ["transfer-fee", 2_500],
    ])
  })
})
