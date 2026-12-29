import { db } from "@/lib/db"
import {
  calculateLedgerBalances,
  type LedgerEntry,
  requiredText,
  type Wallet,
} from "@/lib/finance-types"

export function ownedWallet(userId: string, walletId: unknown) {
  const id = requiredText(walletId, "Dompet", 64)
  const wallet = db
    .query("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
    .get(id, userId) as Wallet | null
  if (!wallet) throw new Error("Dompet tidak ditemukan")
  return wallet
}

export function updateWalletBalances(
  userId: string,
  previous: LedgerEntry | null,
  next: LedgerEntry | null,
) {
  const walletIds = new Set(
    [previous?.walletId, previous?.targetWalletId, next?.walletId, next?.targetWalletId].filter(
      (id): id is string => Boolean(id),
    ),
  )
  const initial: Record<string, number> = {}
  for (const walletId of walletIds) initial[walletId] = ownedWallet(userId, walletId).balance
  const balances = calculateLedgerBalances(initial, previous, next)
  const update = db.query("UPDATE wallets SET balance = ? WHERE id = ? AND user_id = ?")
  for (const [walletId, balance] of Object.entries(balances)) update.run(balance, walletId, userId)
}
