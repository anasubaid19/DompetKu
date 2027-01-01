import { db, ensureDefaults } from "@/lib/db"
import { saveFavorite } from "@/lib/favorites.server"
import {
  type FinanceData,
  optionalText,
  positiveMoney,
  type RestoreSummary,
  requiredText,
} from "@/lib/finance.functions"

export function restoreFinanceData(userId: string, parsed: Partial<FinanceData>): RestoreSummary {
  const summary: RestoreSummary = {
    imported: {
      wallets: 0,
      categories: 0,
      transactions: 0,
      debts: 0,
      budgets: 0,
      walletBudgets: 0,
      savings: 0,
      subscriptions: 0,
      shoppingItems: 0,
      favorites: 0,
    },
    skipped: { transactions: 0 },
  }

  const wallets = (parsed.wallets ?? []).map((item) => ({
    oldId: requiredText(item.id, "ID dompet", 64),
    id: crypto.randomUUID(),
    name: requiredText(item.name, "Nama dompet", 60),
    type: item.type === "saving" ? "saving" : "daily",
    balance:
      Number.isSafeInteger(Number(item.balance)) && Number(item.balance) >= 0
        ? Number(item.balance)
        : 0,
    color: optionalText(item.color, 24) || "violet",
    icon: optionalText(item.icon, 80) || "wallet",
  }))
  const walletIds = new Map(wallets.map((item) => [item.oldId, item.id]))
  const categories = (parsed.categories ?? []).map((item) => ({
    oldId: requiredText(item.id, "ID kategori", 64),
    id: crypto.randomUUID(),
    name: requiredText(item.name, "Nama kategori", 50),
    type: item.type === "income" ? "income" : "expense",
    color: optionalText(item.color, 24) || "violet",
    icon: optionalText(item.icon, 80) || "receipt",
    parentOldId: item.parent_id,
  }))
  const categoryIds = new Map(categories.map((item) => [item.oldId, item.id]))
  const categoriesByOldId = new Map(categories.map((item) => [item.oldId, item]))
  // A loop in a hand-edited file would recurse forever when the tree is read.
  const parentOf = (category: (typeof categories)[number]) => {
    const parent = categoriesByOldId.get(category.parentOldId ?? "")
    if (!parent || parent.type !== category.type) return null
    const seen = new Set([category])
    for (let node = parent; node; ) {
      if (seen.has(node)) return null
      seen.add(node)
      const next = categoriesByOldId.get(node.parentOldId ?? "")
      if (!next) break
      node = next
    }
    return parent.id
  }
  const settings = parsed.settings
    ? {
        currency: ["IDR", "USD", "MYR", "JPY", "EUR", "GBP", "SAR"].includes(
          parsed.settings.currency,
        )
          ? parsed.settings.currency
          : "IDR",
        cycleStart:
          Number.isInteger(parsed.settings.cycle_start) &&
          parsed.settings.cycle_start >= 1 &&
          parsed.settings.cycle_start <= 28
            ? parsed.settings.cycle_start
            : 1,
        cycleLength: [1, 3, 6].includes(parsed.settings.cycle_length)
          ? parsed.settings.cycle_length
          : 1,
        accent: optionalText(parsed.settings.accent, 24) || "violet",
        hideBalance: parsed.settings.hide_balance ? 1 : 0,
      }
    : null

  const restore = db.transaction(() => {
    const expenseIds = new Map<string, string>()
    const debtIds = new Map<string, string>()
    const savingIds = new Map<string, string>()
    for (const table of [
      "transaction_favorites",
      "shopping_items",
      "subscriptions",
      "savings",
      "budgets",
      "wallet_budgets",
      "debts",
      "transactions",
      "categories",
      "wallets",
    ] as const) {
      db.query(`DELETE FROM ${table} WHERE user_id = ?`).run(userId)
    }
    for (const wallet of wallets) {
      db.query(
        "INSERT INTO wallets (id, user_id, name, type, balance, color, icon) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(wallet.id, userId, wallet.name, wallet.type, wallet.balance, wallet.color, wallet.icon)
      summary.imported.wallets += 1
    }
    for (const category of categories) {
      db.query(
        "INSERT INTO categories (id, user_id, name, type, color, icon) VALUES (?, ?, ?, ?, ?, ?)",
      ).run(category.id, userId, category.name, category.type, category.color, category.icon)
      summary.imported.categories += 1
    }
    for (const category of categories) {
      const parentId = parentOf(category)
      if (parentId) {
        db.query("UPDATE categories SET parent_id = ? WHERE id = ?").run(parentId, category.id)
      }
    }
    for (const item of parsed.debts ?? []) {
      const debtId = crypto.randomUUID()
      debtIds.set(item.id, debtId)
      db.query(
        "INSERT INTO debts (id, user_id, type, contact, amount, paid_amount, due_date, note, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(
        debtId,
        userId,
        item.type === "hutang" ? "hutang" : "piutang",
        requiredText(item.contact, "Kontak", 80),
        positiveMoney(item.amount),
        Math.max(0, Number(item.paid_amount) || 0),
        item.due_date || null,
        optionalText(item.note),
        item.status === "paid" ? "paid" : "active",
      )
      summary.imported.debts += 1
    }
    for (const item of parsed.budgets ?? []) {
      const categoryId = categoryIds.get(item.category_id)
      if (categoryId) {
        db.query(
          "INSERT OR IGNORE INTO budgets (id, user_id, category_id, amount) VALUES (?, ?, ?, ?)",
        ).run(crypto.randomUUID(), userId, categoryId, positiveMoney(item.amount))
        summary.imported.budgets += 1
      }
    }
    for (const item of parsed.walletBudgets ?? []) {
      const walletId = walletIds.get(item.wallet_id)
      if (walletId) {
        const { changes } = db
          .query(
            "INSERT OR IGNORE INTO wallet_budgets (id, user_id, wallet_id, amount) VALUES (?, ?, ?, ?)",
          )
          .run(crypto.randomUUID(), userId, walletId, positiveMoney(item.amount))
        summary.imported.walletBudgets += changes
      }
    }
    for (const item of parsed.savings ?? []) {
      const savingId = crypto.randomUUID()
      savingIds.set(item.id, savingId)
      db.query(
        "INSERT INTO savings (id, user_id, name, target_amount, saved_amount, wallet_id, color, target_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(
        savingId,
        userId,
        requiredText(item.name, "Target", 80),
        positiveMoney(item.target_amount),
        Math.max(0, Number(item.saved_amount) || 0),
        item.wallet_id ? (walletIds.get(item.wallet_id) ?? null) : null,
        optionalText(item.color, 24) || "violet",
        item.target_date || null,
      )
      summary.imported.savings += 1
    }
    for (const item of parsed.transactions ?? []) {
      const walletId = walletIds.get(item.wallet_id)
      if (!walletId) {
        summary.skipped.transactions += 1
        continue
      }
      const targetWalletId = item.target_wallet_id
        ? (walletIds.get(item.target_wallet_id) ?? null)
        : null
      const categoryId = item.category_id ? (categoryIds.get(item.category_id) ?? null) : null
      if (!["income", "expense", "transfer"].includes(item.type)) {
        summary.skipped.transactions += 1
        continue
      }
      const transactionId = crypto.randomUUID()
      if (item.type === "expense") expenseIds.set(item.id, transactionId)
      db.query(
        `INSERT INTO transactions (id, user_id, type, amount, fee, wallet_id, target_wallet_id, category_id, debt_id, saving_id, description, transaction_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        transactionId,
        userId,
        item.type,
        positiveMoney(item.amount),
        Math.max(0, Number(item.fee) || 0),
        walletId,
        targetWalletId,
        categoryId,
        item.debt_id ? (debtIds.get(item.debt_id) ?? null) : null,
        item.saving_id ? (savingIds.get(item.saving_id) ?? null) : null,
        optionalText(item.description),
        requiredText(item.transaction_date, "Tanggal", 10),
      )
      summary.imported.transactions += 1
    }
    for (const item of parsed.subscriptions ?? []) {
      db.query(
        "INSERT INTO subscriptions (id, user_id, name, amount, wallet_id, category_id, next_due_date, active, interval_months, direction) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(
        crypto.randomUUID(),
        userId,
        requiredText(item.name, "Langganan", 80),
        positiveMoney(item.amount),
        item.wallet_id ? (walletIds.get(item.wallet_id) ?? null) : null,
        item.category_id ? (categoryIds.get(item.category_id) ?? null) : null,
        requiredText(item.next_due_date, "Tanggal", 10),
        item.active ? 1 : 0,
        [1, 3, 6, 12].includes(Number(item.interval_months)) ? Number(item.interval_months) : 1,
        item.direction === "income" ? "income" : "expense",
      )
      summary.imported.subscriptions += 1
    }
    for (const item of parsed.shoppingItems ?? []) {
      const transactionId = item.transaction_id
        ? (expenseIds.get(item.transaction_id) ?? null)
        : null
      // One transaction belongs to one item, so a repeated link in the file is dropped.
      if (item.transaction_id) expenseIds.delete(item.transaction_id)
      db.query(
        "INSERT INTO shopping_items (id, user_id, name, planned_amount, wallet_id, category_id, transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(
        crypto.randomUUID(),
        userId,
        requiredText(item.name, "Nama barang", 80),
        item.planned_amount ? positiveMoney(item.planned_amount, "Perkiraan harga") : null,
        item.wallet_id ? (walletIds.get(item.wallet_id) ?? null) : null,
        item.category_id ? (categoryIds.get(item.category_id) ?? null) : null,
        transactionId,
      )
      summary.imported.shoppingItems += 1
    }
    for (const item of parsed.favorites ?? []) {
      const walletId = walletIds.get(item.wallet_id ?? "")
      if (!walletId) continue
      // Through the same checks as a new favorite, so a bad row rejects the file.
      saveFavorite(userId, {
        type: item.type,
        amount: item.amount,
        fee: item.fee,
        walletId,
        targetWalletId: walletIds.get(item.target_wallet_id ?? ""),
        categoryId: categoryIds.get(item.category_id ?? ""),
        description: item.description,
      })
      summary.imported.favorites += 1
    }
    if (settings) {
      db.query(
        "UPDATE user_settings SET currency = ?, cycle_start = ?, cycle_length = ?, accent = ?, hide_balance = ? WHERE user_id = ?",
      ).run(
        settings.currency,
        settings.cycleStart,
        settings.cycleLength,
        settings.accent,
        settings.hideBalance,
        userId,
      )
    }
  })
  restore.immediate()
  ensureDefaults(userId)
  return summary
}
