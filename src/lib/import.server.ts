import type { ImportRow } from "@/lib/csv-import"
import { db } from "@/lib/db"
import { optionalText, positiveMoney, requiredText } from "@/lib/finance-types"
import { ownedWallet } from "@/lib/ledger.server"

export const MAX_IMPORT_ROWS = 2000

export type ImportRequest = {
  walletId: string
  rows: ImportRow[]
  /** Off when the wallet balance already includes these transactions. */
  adjustBalance: boolean
  expenseCategoryId?: string
  incomeCategoryId?: string
}

function ownedCategory(userId: string, id: string | undefined, type: "income" | "expense") {
  if (!id) return null
  const category = db
    .query("SELECT id FROM categories WHERE id = ? AND user_id = ? AND type = ?")
    .get(requiredText(id, "Kategori", 64), userId, type) as { id: string } | null
  if (!category) throw new Error("Kategori tidak ditemukan")
  return category.id
}

export function importTransactions(userId: string, request: ImportRequest) {
  const { rows } = request
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("Tidak ada baris untuk diimpor")
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Maksimal ${MAX_IMPORT_ROWS} baris sekali impor`)
  }

  const commit = db.transaction(() => {
    const wallet = ownedWallet(userId, request.walletId)
    const categories = {
      expense: ownedCategory(userId, request.expenseCategoryId, "expense"),
      income: ownedCategory(userId, request.incomeCategoryId, "income"),
    }
    const recorded = db.query(
      "SELECT COUNT(*) AS n FROM transactions WHERE user_id = ? AND wallet_id = ? AND type = ? AND amount = ? AND transaction_date = ? AND description = ?",
    )
    // Existing matches still unclaimed, so two real identical rows both survive.
    const matches = new Map<string, number>()
    const fresh: ImportRow[] = []

    for (const row of rows) {
      if (row.type !== "income" && row.type !== "expense") {
        throw new Error("Jenis transaksi tidak valid")
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) throw new Error("Tanggal tidak valid")
      const clean = {
        date: row.date,
        type: row.type,
        amount: positiveMoney(row.amount),
        description: optionalText(row.description),
      }
      const values = [wallet.id, clean.type, clean.amount, clean.date, clean.description] as const
      const key = JSON.stringify(values)
      const left = matches.get(key) ?? (recorded.get(userId, ...values) as { n: number }).n
      if (left > 0) matches.set(key, left - 1)
      else {
        matches.set(key, 0)
        fresh.push(clean)
      }
    }

    const insert = db.query(
      "INSERT INTO transactions (id, user_id, type, amount, fee, wallet_id, category_id, description, transaction_date) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)",
    )
    for (const row of fresh) {
      insert.run(
        crypto.randomUUID(),
        userId,
        row.type,
        row.amount,
        wallet.id,
        categories[row.type],
        row.description,
        row.date,
      )
    }

    if (request.adjustBalance) {
      const balance = fresh.reduce(
        (sum, row) => sum + (row.type === "income" ? row.amount : -row.amount),
        wallet.balance,
      )
      if (balance < 0) throw new Error("Saldo dompet tidak cukup untuk mutasi ini")
      db.query("UPDATE wallets SET balance = ? WHERE id = ? AND user_id = ?").run(
        balance,
        wallet.id,
        userId,
      )
    }
    return { imported: fresh.length, duplicates: rows.length - fresh.length }
  })
  return commit.immediate()
}
