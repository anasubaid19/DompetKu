import { describe, expect, test } from "bun:test"
import type { Debt, Subscription, Wallet } from "@/lib/finance-types"
import { safeToSpend } from "@/lib/safe-to-spend"

const wallet = (balance: number, type: "daily" | "saving" = "daily") =>
  ({ balance, type }) as Wallet
const bill = (amount: number, next_due_date: string, extra: Partial<Subscription> = {}) =>
  ({
    amount,
    next_due_date,
    interval_months: 1,
    direction: "expense",
    active: 1,
    ...extra,
  }) as Subscription
const debt = (amount: number, paid_amount: number, due_date: string | null, type = "hutang") =>
  ({ amount, paid_amount, due_date, type, status: "active" }) as Debt

const run = (input: Partial<Parameters<typeof safeToSpend>[0]>) =>
  safeToSpend({
    wallets: [wallet(1_000_000)],
    subscriptions: [],
    debts: [],
    today: "2027-01-22",
    cycleEnd: "2027-01-31",
    ...input,
  })

describe("safeToSpend", () => {
  test("splits daily wallet money over the days left, today included", () => {
    const result = run({ wallets: [wallet(1_000_000), wallet(5_000_000, "saving")] })

    expect(result).toEqual({
      balance: 1_000_000,
      bills: 0,
      debts: 0,
      available: 1_000_000,
      days: 10,
      perDay: 100_000,
    })
  })

  test("sets aside bills and debts due before the cycle ends, overdue included", () => {
    const result = run({
      subscriptions: [
        bill(100_000, "2027-01-25"),
        bill(50_000, "2027-01-10"),
        bill(999, "2027-02-01"),
        bill(999, "2027-01-25", { active: 0 }),
        bill(999, "2027-01-25", { direction: "income" }),
      ],
      debts: [
        debt(300_000, 100_000, "2027-01-31"),
        debt(999, 0, null),
        debt(999, 0, "2027-03-01"),
        debt(999, 0, "2027-01-25", "piutang"),
      ],
    })

    expect(result.bills).toBe(150_000)
    expect(result.debts).toBe(200_000)
    expect(result.perDay).toBe(65_000)
  })

  test("counts every occurrence inside a long cycle", () => {
    const result = run({
      cycleEnd: "2027-03-31",
      subscriptions: [bill(10_000, "2027-01-31")],
    })

    expect(result.bills).toBe(30_000)
  })

  test("never suggests a negative amount", () => {
    const result = run({ subscriptions: [bill(2_000_000, "2027-01-23")] })

    expect(result.available).toBe(-1_000_000)
    expect(result.perDay).toBe(0)
  })
})
