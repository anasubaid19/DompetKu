import { beforeEach, expect, test } from "bun:test"
import "@/lib/auth.server"
import { db, ensureDefaults } from "@/lib/db"
import { parseBackupJson } from "@/lib/finance.functions"
import { restoreFinanceData } from "@/lib/finance.server"

const USER = "restore-user"

beforeEach(() => {
  if (db.filename !== ":memory:") throw new Error("Tes harus memakai database memori")
  db.query(
    "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING",
  ).run(USER, USER, `${USER}@example.test`, "2027-01-01", "2027-01-01")
  ensureDefaults(USER)
})

const category = (id: string, parent_id: string | null = null) => ({
  id,
  name: id,
  type: "expense",
  color: "red",
  icon: "tag",
  parent_id,
})

function restore(extra: Record<string, unknown> = {}) {
  const backup = {
    wallets: [{ id: "w1", name: "Dompet", type: "daily", balance: 1000 }],
    // Child listed before its parent on purpose.
    categories: [category("listrik", "tagihan"), category("tagihan")],
    debts: [{ id: "d1", type: "hutang", contact: "Budi", amount: 500 }],
    savings: [{ id: "s1", name: "Dana", target_amount: 900 }],
    walletBudgets: [{ id: "wb1", wallet_id: "w1", amount: 750 }],
    favorites: [{ id: "f1", type: "expense", amount: 25, wallet_id: "w1", category_id: "listrik" }],
    transactions: [
      {
        id: "t1",
        type: "expense",
        amount: 100,
        wallet_id: "w1",
        category_id: "listrik",
        debt_id: "d1",
        saving_id: "s1",
        transaction_date: "2027-01-01",
      },
    ],
    ...extra,
  }
  return restoreFinanceData(USER, parseBackupJson(JSON.stringify(backup)))
}

const one = (sql: string) => db.query(sql).get(USER) as Record<string, unknown> | null

const parentOf = (name: string) =>
  (
    db
      .query(
        "SELECT p.name AS parent FROM categories c LEFT JOIN categories p ON p.id = c.parent_id WHERE c.user_id = ? AND c.name = ?",
      )
      .get(USER, name) as { parent: string | null }
  ).parent

test("restores the category tree", () => {
  restore()

  expect(parentOf("listrik")).toBe("tagihan")
  expect(parentOf("tagihan")).toBeNull()
})

test("restores wallet budgets onto the new wallet ids", () => {
  const summary = restore()

  expect(summary.imported.walletBudgets).toBe(1)
  expect(
    one(
      "SELECT wb.amount, w.name FROM wallet_budgets wb JOIN wallets w ON w.id = wb.wallet_id WHERE wb.user_id = ?",
    ),
  ).toEqual({ amount: 750, name: "Dompet" })
})

test("keeps transactions linked to their debt and saving", () => {
  restore()

  expect(
    one(
      "SELECT d.contact, s.name FROM transactions t JOIN debts d ON d.id = t.debt_id JOIN savings s ON s.id = t.saving_id WHERE t.user_id = ?",
    ),
  ).toEqual({ contact: "Budi", name: "Dana" })
})

test("restores favorites onto the new ids", () => {
  restore()

  expect(
    one(
      "SELECT f.amount, w.name AS wallet, c.name AS category FROM transaction_favorites f JOIN wallets w ON w.id = f.wallet_id JOIN categories c ON c.id = f.category_id WHERE f.user_id = ?",
    ),
  ).toEqual({ amount: 25, wallet: "Dompet", category: "listrik" })
})

test("drops parents that would form a loop or cross types", () => {
  restore({
    categories: [
      category("a", "b"),
      category("b", "a"),
      category("diri", "diri"),
      { ...category("gaji"), type: "income" },
      category("jajan", "gaji"),
    ],
  })

  expect([parentOf("a"), parentOf("b"), parentOf("diri"), parentOf("jajan")]).toEqual([
    null,
    null,
    null,
    null,
  ])
})
