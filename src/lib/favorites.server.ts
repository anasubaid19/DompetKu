import { db } from "@/lib/db"
import { type Favorite, optionalText, positiveMoney, requiredText } from "@/lib/finance-types"
import { ownedWallet } from "@/lib/ledger.server"

export const MAX_FAVORITES = 12

export type FavoriteDraft = {
  type: "income" | "expense" | "transfer"
  amount: number
  fee?: number
  walletId: string
  targetWalletId?: string
  categoryId?: string
  description?: string
}

export function listFavorites(userId: string) {
  return db
    .query(
      "SELECT id, type, amount, fee, wallet_id, target_wallet_id, category_id, description FROM transaction_favorites WHERE user_id = ? ORDER BY created_at, rowid",
    )
    .all(userId) as Favorite[]
}

export function saveFavorite(userId: string, draft: FavoriteDraft) {
  if (!["income", "expense", "transfer"].includes(draft.type)) {
    throw new Error("Jenis transaksi tidak valid")
  }
  const transfer = draft.type === "transfer"
  const walletId = ownedWallet(userId, draft.walletId).id
  const targetWalletId = transfer ? ownedWallet(userId, draft.targetWalletId).id : null
  let categoryId: string | null = null
  if (!transfer && draft.categoryId) {
    const category = db
      .query("SELECT id FROM categories WHERE id = ? AND user_id = ? AND type = ?")
      .get(requiredText(draft.categoryId, "Kategori", 64), userId, draft.type) as {
      id: string
    } | null
    if (!category) throw new Error("Kategori tidak ditemukan")
    categoryId = category.id
  }
  const amount = positiveMoney(draft.amount)
  const description = optionalText(draft.description)

  const same = db
    .query(
      "SELECT 1 FROM transaction_favorites WHERE user_id = ? AND type = ? AND amount = ? AND wallet_id IS ? AND target_wallet_id IS ? AND category_id IS ? AND description = ?",
    )
    .get(userId, draft.type, amount, walletId, targetWalletId, categoryId, description)
  if (same) return
  if (listFavorites(userId).length >= MAX_FAVORITES) {
    throw new Error(`Favorit sudah ${MAX_FAVORITES}, hapus salah satu dulu`)
  }
  db.query(
    "INSERT INTO transaction_favorites (id, user_id, type, amount, fee, wallet_id, target_wallet_id, category_id, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    crypto.randomUUID(),
    userId,
    draft.type,
    amount,
    draft.type !== "income" && draft.fee ? positiveMoney(draft.fee, "Biaya transfer") : 0,
    walletId,
    targetWalletId,
    categoryId,
    description,
  )
}

export function deleteFavorite(userId: string, id: string) {
  db.query("DELETE FROM transaction_favorites WHERE id = ? AND user_id = ?").run(id, userId)
}
