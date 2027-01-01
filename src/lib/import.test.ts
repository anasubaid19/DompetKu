import { beforeEach, describe, expect, test } from "bun:test"
import "@/lib/auth.server"
import type { ImportRow } from "@/lib/csv-import"
import { db, ensureDefaults } from "@/lib/db"
import { importTransactions } from "@/lib/import.server"

const USER = "import-user"

beforeEach(() => {
  if (db.filename !== ":memory:") throw new Error("Tes harus memakai database memori")
  db.query("DELETE FROM transactions WHERE user_id = ?").run(USER)
  db.query("DELETE FROM wallets WHERE user_id = ?").run(USER)
  db.query(
    "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING",
  ).run(USER, USER, `${USER}@example.test`, "2027-01-01", "2027-01-01")
  ensureDefaults(USER)
  db.query(
    "INSERT INTO wallets (id, user_id, name, type, balance) VALUES ('imp-w', ?, 'BCA', 'daily', 100000)",
  ).run(USER)
})

const parkir: ImportRow = {
  date: "2027-01-01",
  description: "Parkir",
  type: "expense",
  amount: 2_000,
}
const gaji: ImportRow = { date: "2027-01-02", description: "Gaji", type: "income", amount: 50_000 }

const balance = () =>
  (db.query("SELECT balance FROM wallets WHERE id = 'imp-w'").get() as { balance: number }).balance
const count = () =>
  (db.query("SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?").get(USER) as { n: number })
    .n

const run = (rows: ImportRow[], adjustBalance = false) =>
  importTransactions(USER, { walletId: "imp-w", rows, adjustBalance })

describe("importTransactions", () => {
  test("records history without moving the balance", () => {
    expect(run([parkir, gaji])).toEqual({ imported: 2, duplicates: 0 })
    expect(balance()).toBe(100_000)
  })

  test("moves the balance when asked", () => {
    run([parkir, gaji], true)

    expect(balance()).toBe(148_000)
  })

  test("skips rows already recorded but keeps real repeats", () => {
    run([parkir])

    expect(run([parkir, parkir, gaji])).toEqual({ imported: 2, duplicates: 1 })
    expect(count()).toBe(3)
  })

  test("saves nothing when the balance would go negative or a row is bad", () => {
    expect(() => run([{ ...parkir, amount: 500_000 }], true)).toThrow()
    expect(() => run([gaji, { ...parkir, date: "kemarin" }])).toThrow("Tanggal tidak valid")
    expect(count()).toBe(0)
    expect(balance()).toBe(100_000)
  })
})
