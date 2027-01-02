import type { Category, FinanceTransaction } from "@/lib/finance-types"

export type ExpenseSlice = {
  key: string
  name: string
  value: number
  transactions: FinanceTransaction[]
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

/** What a transaction spends, per category. Fees belong to "Biaya transfer". */
export function categoryShares(item: FinanceTransaction, categories: Category[]) {
  const shares: { categoryId: string | null; amount: number; isFee: boolean }[] = []
  if (item.type === "expense") {
    shares.push({ categoryId: item.category_id, amount: item.amount, isFee: false })
  }
  if (item.type !== "income" && item.fee > 0) {
    const category = categories.find(
      (entry) => entry.type === "expense" && entry.name === "Biaya transfer",
    )
    shares.push({ categoryId: category?.id ?? null, amount: item.fee, isFee: true })
  }
  return shares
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
    {
      name: string
      category?: Category
      value: number
      transactions: FinanceTransaction[]
      parts: Map<string, ExpenseSlice>
    }
  >()

  const add = (key: string, name: string, amount: number, category?: Category) => {
    const group = groups.get(key) ?? {
      name,
      category,
      value: 0,
      transactions: [] as FinanceTransaction[],
      parts: new Map<string, ExpenseSlice>(),
    }
    group.value += amount
    groups.set(key, group)
    return group
  }

  const list = (entries: FinanceTransaction[], entry: FinanceTransaction) => {
    // A fee on a "Biaya transfer" expense lands in the same group as the expense itself.
    const last = entries.at(-1)
    return last?.id === entry.id && entry.id
      ? [...entries.slice(0, -1), { ...last, amount: last.amount + entry.amount }]
      : [...entries, entry]
  }

  for (const item of transactions) {
    if (item.transaction_date < start || item.transaction_date > end) continue
    for (const { categoryId, amount, isFee } of categoryShares(item, categories)) {
      const entry = isFee ? { ...item, amount } : item

      // Path from the root category down to the one the money belongs to.
      const path: Category[] = []
      let current = categoryId ? byId.get(categoryId) : undefined
      while (current && !path.includes(current)) {
        path.unshift(current)
        current = current.parent_id ? byId.get(current.parent_id) : undefined
      }
      const [root, child] = path
      const group = root
        ? add(root.id, root.name, amount, root)
        : isFee
          ? add("transfer-fee", "Biaya transfer", amount)
          : add("uncategorized", "Tanpa kategori", amount)
      group.transactions = list(group.transactions, entry)
      if (!root) continue

      const key = child?.id ?? `${root.id}:self`
      const part = group.parts.get(key) ?? {
        key,
        name: child?.name ?? "Umum",
        value: 0,
        transactions: [],
      }
      group.parts.set(key, {
        ...part,
        value: part.value + amount,
        transactions: list(part.transactions, entry),
      })
    }
  }

  return Array.from(groups, ([key, { parts, ...group }]) => {
    const children = Array.from(parts.values()).sort((a, b) => b.value - a.value)
    const usesSubcategory = children.some((child) => child.key !== `${key}:self`)
    return { key, ...group, children: usesSubcategory ? children : [] }
  }).sort((a, b) => b.value - a.value)
}

export type Box = { x: number; y: number; width: number; height: number }

/**
 * Splits a box into one rectangle per value, sized by share. Values must be
 * positive and sorted largest first.
 */
export function treemapLayout(values: number[], box: Box): Box[] {
  if (values.length <= 1) return values.map(() => box)

  const total = values.reduce((sum, value) => sum + value, 0)
  let split = 1
  let head = values[0]
  while (split < values.length - 1 && head + values[split] / 2 < total / 2) head += values[split++]
  const share = head / total

  const [first, second] =
    box.width >= box.height
      ? [
          { ...box, width: box.width * share },
          { ...box, x: box.x + box.width * share, width: box.width * (1 - share) },
        ]
      : [
          { ...box, height: box.height * share },
          { ...box, y: box.y + box.height * share, height: box.height * (1 - share) },
        ]
  return [
    ...treemapLayout(values.slice(0, split), first),
    ...treemapLayout(values.slice(split), second),
  ]
}
