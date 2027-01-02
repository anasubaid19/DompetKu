import { db } from "@/lib/db"
import { ownedWallet, updateWalletBalances } from "@/lib/ledger.server"
import { today } from "@/lib/utils"

const ADJUSTMENT = "Penyesuaian saldo"

/** Sets the balance to what the bank shows, optionally recording the difference. */
export function adjustWalletBalance(
  userId: string,
  walletId: string,
  balance: number,
  record: boolean,
) {
  if (!Number.isSafeInteger(balance) || balance < 0) throw new Error("Saldo tidak valid")

  db.transaction(() => {
    const wallet = ownedWallet(userId, walletId)
    const difference = balance - wallet.balance
    if (difference === 0) return
    if (!record) {
      db.query("UPDATE wallets SET balance = ? WHERE id = ? AND user_id = ?").run(
        balance,
        wallet.id,
        userId,
      )
      return
    }

    const type = difference > 0 ? "income" : "expense"
    const amount = Math.abs(difference)
    db.query(
      "INSERT OR IGNORE INTO categories (id, user_id, name, type, color, icon) VALUES (?, ?, ?, ?, 'violet', 'money')",
    ).run(crypto.randomUUID(), userId, ADJUSTMENT, type)
    const category = db
      .query("SELECT id FROM categories WHERE user_id = ? AND name = ? AND type = ?")
      .get(userId, ADJUSTMENT, type) as { id: string }

    updateWalletBalances(userId, null, {
      type,
      amount,
      fee: 0,
      walletId: wallet.id,
      targetWalletId: null,
    })
    db.query(
      "INSERT INTO transactions (id, user_id, type, amount, fee, wallet_id, category_id, description, transaction_date) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)",
    ).run(crypto.randomUUID(), userId, type, amount, wallet.id, category.id, ADJUSTMENT, today())
  })()
}
