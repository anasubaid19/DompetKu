import { beforeEach, describe, expect, test } from "bun:test"
import "@/lib/auth.server"
import { db, ensureDefaults } from "@/lib/db"
import { adjustWalletBalance } from "@/lib/wallet-adjust.server"

const USER = "adjust-user"

beforeEach(() => {
  if (db.filename !== ":memory:") throw new Error("Tes harus memakai database memori")
  db.query("DELETE FROM transactions WHERE user_id = ?").run(USER)
  db.query("DELETE FROM wallets WHERE user_id = ?").run(USER)
  db.query(
    "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING",
  ).run(USER, USER, `${USER}@example.test`, "2027-01-01", "2027-01-01")
  ensureDefaults(USER)
  db.query(
    "INSERT INTO wallets (id, user_id, name, type, balance) VALUES ('adj-w', ?, 'BCA', 'daily', 100000)",
  ).run(USER)
})

const balance = () =>
  (db.query("SELECT balance FROM wallets WHERE id = 'adj-w'").get() as { balance: number }).balance
const recorded = () =>
  db
    .query(
      "SELECT t.type, t.amount, c.name AS category FROM transactions t JOIN categories c ON c.id = t.category_id WHERE t.user_id = ? ORDER BY t.rowid",
    )
    .all(USER)

describe("adjustWalletBalance", () => {
  test("records the difference in both directions", () => {
    adjustWalletBalance(USER, "adj-w", 70_000, true)
    adjustWalletBalance(USER, "adj-w", 90_000, true)

    expect(balance()).toBe(90_000)
    expect(recorded()).toEqual([
      { type: "expense", amount: 30_000, category: "Penyesuaian saldo" },
      { type: "income", amount: 20_000, category: "Penyesuaian saldo" },
    ])
  })

  test("can correct the number without a transaction, including to zero", () => {
    adjustWalletBalance(USER, "adj-w", 0, false)

    expect(balance()).toBe(0)
    expect(recorded()).toEqual([])
  })

  test("does nothing when equal and rejects bad values or a foreign wallet", () => {
    adjustWalletBalance(USER, "adj-w", 100_000, true)

    expect(recorded()).toEqual([])
    expect(() => adjustWalletBalance(USER, "adj-w", -1, true)).toThrow()
    expect(() => adjustWalletBalance(USER, "adj-w", 1.5, true)).toThrow()
    expect(() => adjustWalletBalance("orang-lain", "adj-w", 5, true)).toThrow("tidak ditemukan")
    expect(balance()).toBe(100_000)
  })
})
