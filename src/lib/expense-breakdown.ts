import type { Category, FinanceTransaction } from "@/lib/finance-types"

export type ExpenseSlice = {
  key: string
  name: string
  value: number
}

export type ExpenseGroup = ExpenseSlice & {
  category?: Category
  children: ExpenseSlice[]
}

// Alternating light and dark keeps neighbouring donut slices apart.
const SHADE_MIXES = ["white 35%", "black 30%", "white 60%", "black 50%", "white 80%"]

export function shadeColor(base: string, index: number) {
  const step = index % (SHADE_MIXES.length + 1)
  return step === 0 ? base : `color-mix(in oklab, ${base}, ${SHADE_MIXES[step - 1]})`
}

export function expenseBreakdown(
  transactions: FinanceTransaction[],
  categories: Category[],
  start: string,
  end: string,
): ExpenseGroup[] {
  const byId = new Map(categories.map((category) => [category.id, category]))
  const groups = new Map<
    string,
    { name: string; category?: Category; value: number; parts: Map<string, ExpenseSlice> }
  >()

  const add = (key: string, name: string, amount: number, category?: Category) => {
    const group = groups.get(key) ?? { name, category, value: 0, parts: new Map() }
    group.value += amount
    groups.set(key, group)
    return group
  }

  for (const item of transactions) {
    if (item.transaction_date < start || item.transaction_date > end) continue
    if (item.type === "transfer" && item.fee > 0) add("transfer-fee", "Biaya transfer", item.fee)
    if (item.type !== "expense") continue

    // Path from the root category down to the one on the transaction.
    const path: Category[] = []
    let current = item.category_id ? byId.get(item.category_id) : undefined
    while (current && !path.includes(current)) {
      path.unshift(current)
      current = current.parent_id ? byId.get(current.parent_id) : undefined
    }
    const [root, child] = path
    if (!root) {
      add("uncategorized", "Tanpa kategori", item.amount)
      continue
    }

    const group = add(root.id, root.name, item.amount, root)
    const key = child?.id ?? `${root.id}:self`
    const part = group.parts.get(key) ?? { key, name: child?.name ?? "Umum", value: 0 }
    group.parts.set(key, { ...part, value: part.value + item.amount })
  }

  return Array.from(groups, ([key, { parts, ...group }]) => {
    const children = Array.from(parts.values()).sort((a, b) => b.value - a.value)
    const usesSubcategory = children.some((child) => child.key !== `${key}:self`)
    return { key, ...group, children: usesSubcategory ? children : [] }
  }).sort((a, b) => b.value - a.value)
}
