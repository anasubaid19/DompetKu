import { db } from "@/lib/db"
import { type LedgerEntry, positiveMoney, requiredText, type Saving } from "@/lib/finance-types"
import { ownedWallet, updateWalletBalances } from "@/lib/ledger.server"

export type SavingDraft = {
  name: string
  targetAmount: number
  walletId?: string
  targetDate?: string
}

export type SavingMovement = {
  id: string
  walletId: string
  amount: number
  direction: "deposit" | "withdraw"
}

// Saldo dompet hanya bisa dianggap milik target kalau tidak ada target lain di dompet itu.
export function listSavings(userId: string): Saving[] {
  const rows = db
    .query(`
      SELECT s.id, s.name, s.target_amount, s.saved_amount, s.wallet_id, s.color, s.target_date,
        w.name AS wallet_name, w.balance AS wallet_balance,
        (SELECT COUNT(*) FROM savings o WHERE o.wallet_id = s.wallet_id) AS wallet_targets
      FROM savings s LEFT JOIN wallets w ON w.id = s.wallet_id
      WHERE s.user_id = ? ORDER BY s.created_at DESC
    `)
    .all(userId) as (Omit<Saving, "follows_wallet"> & {
    wallet_balance: number | null
    wallet_targets: number
  })[]

  return rows.map(({ wallet_balance, wallet_targets, ...row }) => {
    const followsWallet = wallet_targets === 1
    return {
      ...row,
      follows_wallet: followsWallet,
      saved_amount: followsWallet ? Math.max(wallet_balance ?? 0, 0) : row.saved_amount,
    }
  })
}

function ownedSaving(userId: string, savingId: unknown) {
  const id = requiredText(savingId, "Target tabungan", 64)
  const saving = listSavings(userId).find((entry) => entry.id === id)
  if (!saving) throw new Error("Target tabungan tidak ditemukan")
  return saving
}

function freeSavingWallet(userId: string, walletId: string) {
  const wallet = ownedWallet(userId, walletId)
  if (wallet.type !== "saving") throw new Error("Pilih dompet bertipe tabungan")
  if (db.query("SELECT 1 FROM savings WHERE wallet_id = ?").get(wallet.id)) {
    throw new Error("Dompet ini sudah dipakai target lain")
  }
  return wallet.id
}

function savingFields(input: SavingDraft) {
  return {
    name: requiredText(input.name, "Nama target", 80),
    targetAmount: positiveMoney(input.targetAmount, "Target"),
    targetDate: input.targetDate ? requiredText(input.targetDate, "Tanggal target", 10) : null,
  }
}

export function createSaving(userId: string, input: SavingDraft) {
  const { name, targetAmount, targetDate } = savingFields(input)
  const walletId = input.walletId ? freeSavingWallet(userId, input.walletId) : null
  db.query(
    "INSERT INTO savings (id, user_id, name, target_amount, wallet_id, target_date) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(crypto.randomUUID(), userId, name, targetAmount, walletId, targetDate)
}

export function updateSaving(userId: string, input: SavingDraft & { id: string }) {
  const current = ownedSaving(userId, input.id)
  const { name, targetAmount, targetDate } = savingFields(input)
  const requested = input.walletId || null
  const walletId =
    requested && requested !== current.wallet_id ? freeSavingWallet(userId, requested) : requested
  // Menyimpan angka yang sedang tampil, supaya tidak hilang saat dompet dilepas.
  db.query(
    "UPDATE savings SET name = ?, target_amount = ?, wallet_id = ?, target_date = ?, saved_amount = ? WHERE id = ? AND user_id = ?",
  ).run(name, targetAmount, walletId, targetDate, current.saved_amount, current.id, userId)
}

export function moveSavingFunds(userId: string, input: SavingMovement, date: string) {
  const amount = positiveMoney(input.amount)
  const direction = input.direction === "withdraw" ? "withdraw" : "deposit"
  const dailyWallet = ownedWallet(userId, input.walletId)
  if (dailyWallet.type !== "daily") throw new Error("Pilih dompet harian")

  const commit = db.transaction(() => {
    const saving = ownedSaving(userId, input.id)
    if (!saving.wallet_id) throw new Error("Hubungkan target dengan dompet tabungan")
    const savingWallet = ownedWallet(userId, saving.wallet_id)
    if (savingWallet.id === dailyWallet.id) throw new Error("Dompet harian harus berbeda")
    if (direction === "withdraw" && amount > saving.saved_amount) {
      throw new Error("Dana target tabungan tidak mencukupi")
    }

    const movement: LedgerEntry = {
      type: "transfer",
      amount,
      fee: 0,
      walletId: direction === "deposit" ? dailyWallet.id : savingWallet.id,
      targetWalletId: direction === "deposit" ? savingWallet.id : dailyWallet.id,
    }
    updateWalletBalances(userId, null, movement)
    db.query("UPDATE savings SET saved_amount = ? WHERE id = ? AND user_id = ?").run(
      saving.saved_amount + (direction === "deposit" ? amount : -amount),
      saving.id,
      userId,
    )
    db.query(`
      INSERT INTO transactions
        (id, user_id, type, amount, fee, wallet_id, target_wallet_id, saving_id, description, transaction_date)
      VALUES (?, ?, 'transfer', ?, 0, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      userId,
      amount,
      movement.walletId,
      movement.targetWalletId,
      saving.id,
      direction === "deposit" ? `Tabung: ${saving.name}` : `Tarik tabungan: ${saving.name}`,
      date,
    )
  })
  commit.immediate()
}
