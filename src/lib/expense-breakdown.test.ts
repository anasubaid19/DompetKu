import { describe, expect, test } from "bun:test"
import { expenseBreakdown, shadeColor } from "@/lib/expense-breakdown"
import type { Category, FinanceTransaction } from "@/lib/finance-types"

function category(id: string, parent_id: string | null = null): Category {
  return { id, name: id, type: "expense", color: "red", icon: "tag", parent_id }
}

function spend(
  category_id: string | null,
  amount: number,
  overrides: Partial<FinanceTransaction> = {},
) {
  return {
    type: "expense",
    amount,
    fee: 0,
    category_id,
    transaction_date: "2027-01-10",
    ...overrides,
  } as FinanceTransaction
}

const categories = [
  category("tagihan"),
  category("listrik", "tagihan"),
  category("internet", "tagihan"),
  category("fiber", "internet"),
  category("makanan"),
]

const breakdown = (transactions: FinanceTransaction[]) =>
  expenseBreakdown(transactions, categories, "2027-01-01", "2027-01-31")

describe("expenseBreakdown", () => {
  test("rolls subcategories into their root and lists them largest first", () => {
    const [group] = breakdown([spend("listrik", 100), spend("internet", 300)])

    expect(group.key).toBe("tagihan")
    expect(group.value).toBe(400)
    expect(group.children.map((child) => [child.name, child.value])).toEqual([
      ["internet", 300],
      ["listrik", 100],
    ])
  })

  test("shows spending recorded on the root itself as Umum", () => {
    const [group] = breakdown([spend("tagihan", 50), spend("listrik", 100)])

    expect(group.children.map((child) => [child.name, child.value])).toEqual([
      ["listrik", 100],
      ["Umum", 50],
    ])
  })

  test("counts deeper levels under the first subcategory", () => {
    const [group] = breakdown([spend("internet", 100), spend("fiber", 40)])

    expect(group.children.map((child) => [child.name, child.value])).toEqual([["internet", 140]])
  })

  test("has nothing to expand when no subcategory was used", () => {
    const groups = breakdown([spend("tagihan", 50), spend("makanan", 20), spend(null, 5)])

    expect(groups.map((group) => [group.name, group.children.length])).toEqual([
      ["tagihan", 0],
      ["makanan", 0],
      ["Tanpa kategori", 0],
    ])
  })

  test("keeps transfer fees separate and ignores income and other dates", () => {
    const groups = breakdown([
      spend(null, 1000, { type: "transfer", fee: 350 }),
      spend("makanan", 900, { type: "income" }),
      spend("makanan", 900, { transaction_date: "2026-12-31" }),
    ])

    expect(groups.map((group) => [group.name, group.value])).toEqual([["Biaya transfer", 350]])
  })
})

describe("shadeColor", () => {
  test("keeps the parent color first and gives the next five distinct shades", () => {
    const shades = Array.from({ length: 6 }, (_, index) => shadeColor("red", index))

    expect(shades[0]).toBe("red")
    expect(new Set(shades).size).toBe(6)
    expect(shades.slice(1).every((shade) => shade.startsWith("color-mix(in oklab, red,"))).toBe(
      true,
    )
  })
})
