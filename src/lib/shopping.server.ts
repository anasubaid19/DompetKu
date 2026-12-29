import { db } from "@/lib/db"
import {
  type LedgerEntry,
  positiveMoney,
  requiredText,
  type ShoppingItem,
} from "@/lib/finance-types"
import { ownedWallet, updateWalletBalances } from "@/lib/ledger.server"

export type ShoppingDraft = {
  name: string
  plannedAmount?: number | null
  walletId?: string | null
  categoryId?: string | null
}

export type ShoppingPurchase = {
  id: string
  amount: number
  walletId: string
  categoryId?: string | null
  date: string
}

export type ShoppingEdit = {
  id: string
  name: string
  amount?: number | null
  walletId?: string | null
  categoryId?: string | null
}

type ItemRow = Pick<
  ShoppingItem,
  "id" | "name" | "planned_amount" | "wallet_id" | "category_id" | "transaction_id"
>

export function listShoppingItems(userId: string) {
  return db
    .query(`
      SELECT s.id, s.name, s.planned_amount, s.transaction_id, t.amount,
        COALESCE(t.wallet_id, s.wallet_id) AS wallet_id,
        COALESCE(t.category_id, s.category_id) AS category_id
      FROM shopping_items s
      LEFT JOIN transactions t ON t.id = s.transaction_id
      WHERE s.user_id = ? ORDER BY s.created_at, s.rowid
    `)
    .all(userId) as ShoppingItem[]
}

function ownedItem(userId: string, itemId: unknown) {
  const item = db
    .query("SELECT * FROM shopping_items WHERE id = ? AND user_id = ?")
    .get(requiredText(itemId, "Barang", 64), userId) as ItemRow | null
  if (!item) throw new Error("Barang tidak ditemukan")
  return item
}

function expenseCategoryId(userId: string, categoryId: string | null | undefined) {
  const category = (
    categoryId
      ? db
          .query("SELECT id FROM categories WHERE id = ? AND user_id = ? AND type = 'expense'")
          .get(categoryId, userId)
      : db
          .query(
            "SELECT id FROM categories WHERE user_id = ? AND name = 'Belanja' AND type = 'expense'",
          )
          .get(userId)
  ) as { id: string } | null
  if (!category) throw new Error("Kategori tidak ditemukan")
  return category.id
}

function linkedExpense(userId: string, transactionId: string) {
  const entry = db
    .query(`
      SELECT type, amount, fee, wallet_id AS walletId, target_wallet_id AS targetWalletId
      FROM transactions WHERE id = ? AND user_id = ?
    `)
    .get(transactionId, userId) as LedgerEntry | null
  if (!entry) throw new Error("Transaksi tidak ditemukan")
  return entry
}

function expenseEntry(userId: string, amount: unknown, walletId: unknown): LedgerEntry {
  return {
    type: "expense",
    amount: positiveMoney(amount, "Harga"),
    fee: 0,
    walletId: ownedWallet(userId, walletId).id,
    targetWalletId: null,
  }
}

const itemName = (value: unknown) => requiredText(value, "Nama barang", 80)
const plannedAmount = (value: number | null | undefined) =>
  value ? positiveMoney(value, "Perkiraan harga") : null

export function createShoppingItem(userId: string, draft: ShoppingDraft) {
  const id = crypto.randomUUID()
  db.query(
    "INSERT INTO shopping_items (id, user_id, name, planned_amount, wallet_id, category_id) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(
    id,
    userId,
    itemName(draft.name),
    plannedAmount(draft.plannedAmount),
    draft.walletId ? ownedWallet(userId, draft.walletId).id : null,
    expenseCategoryId(userId, draft.categoryId),
  )
  return id
}

export function updateShoppingItem(userId: string, data: ShoppingEdit) {
  const name = itemName(data.name)
  db.transaction(() => {
    const item = ownedItem(userId, data.id)
    const categoryId = expenseCategoryId(userId, data.categoryId ?? item.category_id)
    if (!item.transaction_id) {
      db.query(
        "UPDATE shopping_items SET name = ?, planned_amount = ?, wallet_id = ?, category_id = ? WHERE id = ? AND user_id = ?",
      ).run(
        name,
        plannedAmount(data.amount),
        data.walletId ? ownedWallet(userId, data.walletId).id : null,
        categoryId,
        item.id,
        userId,
      )
      return
    }
    const next = expenseEntry(userId, data.amount, data.walletId)
    updateWalletBalances(userId, linkedExpense(userId, item.transaction_id), next)
    db.query(
      "UPDATE transactions SET amount = ?, wallet_id = ?, category_id = ?, description = ? WHERE id = ? AND user_id = ?",
    ).run(next.amount, next.walletId, categoryId, name, item.transaction_id, userId)
    db.query(
      "UPDATE shopping_items SET name = ?, wallet_id = ?, category_id = ? WHERE id = ? AND user_id = ?",
    ).run(name, next.walletId, categoryId, item.id, userId)
  }).immediate()
}

export function buyShoppingItem(userId: string, data: ShoppingPurchase) {
  const date = requiredText(data.date, "Tanggal", 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Tanggal tidak valid")
  db.transaction(() => {
    const item = ownedItem(userId, data.id)
    if (item.transaction_id) throw new Error("Barang ini sudah dibeli")
    const entry = expenseEntry(userId, data.amount, data.walletId)
    const categoryId = expenseCategoryId(userId, data.categoryId ?? item.category_id)
    updateWalletBalances(userId, null, entry)
    const transactionId = crypto.randomUUID()
    db.query(`
      INSERT INTO transactions
        (id, user_id, type, amount, fee, wallet_id, target_wallet_id, category_id, description, transaction_date)
      VALUES (?, ?, 'expense', ?, 0, ?, NULL, ?, ?, ?)
    `).run(transactionId, userId, entry.amount, entry.walletId, categoryId, item.name, date)
    // Keeps the price paid as the estimate, so unticking does not lose it.
    db.query(`
      UPDATE shopping_items SET transaction_id = ?, wallet_id = ?, category_id = ?,
        planned_amount = COALESCE(planned_amount, ?)
      WHERE id = ? AND user_id = ?
    `).run(transactionId, entry.walletId, categoryId, entry.amount, item.id, userId)
  }).immediate()
}

export function unbuyShoppingItem(userId: string, itemId: string) {
  db.transaction(() => {
    const item = ownedItem(userId, itemId)
    if (!item.transaction_id) throw new Error("Barang ini belum dibeli")
    updateWalletBalances(userId, linkedExpense(userId, item.transaction_id), null)
    db.query("DELETE FROM transactions WHERE id = ? AND user_id = ?").run(
      item.transaction_id,
      userId,
    )
  }).immediate()
}

/** Reattaches a restored transaction to its item; call inside the caller's db transaction. */
export function linkShoppingItem(userId: string, itemId: string, transactionId: string) {
  const item = ownedItem(userId, itemId)
  if (item.transaction_id) throw new Error("Barang ini sudah dibeli")
  if (linkedExpense(userId, transactionId).type !== "expense") {
    throw new Error("Barang belanja hanya bisa ditautkan ke pengeluaran")
  }
  db.query("UPDATE shopping_items SET transaction_id = ? WHERE id = ? AND user_id = ?").run(
    transactionId,
    item.id,
    userId,
  )
}

export function deleteShoppingItem(userId: string, itemId: string) {
  const item = ownedItem(userId, itemId)
  db.query("DELETE FROM shopping_items WHERE id = ? AND user_id = ?").run(item.id, userId)
}

export function clearBoughtItems(userId: string) {
  db.query("DELETE FROM shopping_items WHERE user_id = ? AND transaction_id IS NOT NULL").run(
    userId,
  )
}
