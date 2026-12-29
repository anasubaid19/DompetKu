import { beforeEach, describe, expect, test } from "bun:test"
import { db, ensureDefaults } from "@/lib/db"
import { parseBackupJson } from "@/lib/finance.functions"
import { restoreFinanceData } from "@/lib/finance.server"
import type { FinanceData } from "@/lib/finance-types"
import {
  buyShoppingItem,
  clearBoughtItems,
  createShoppingItem,
  deleteShoppingItem,
  linkShoppingItem,
  listShoppingItems,
  unbuyShoppingItem,
  updateShoppingItem,
} from "@/lib/shopping.server"

const USER = "user-a"
const OTHER = "user-b"
const DATE = "2026-12-29"

function balance(walletId = "bca") {
  return (db.query("SELECT balance FROM wallets WHERE id = ?").get(walletId) as { balance: number })
    .balance
}

function transactions(userId = USER) {
  return db
    .query("SELECT id, type, amount, wallet_id, description FROM transactions WHERE user_id = ?")
    .all(userId) as {
    id: string
    type: string
    amount: number
    wallet_id: string
    description: string
  }[]
}

function item(id: string) {
  const found = listShoppingItems(USER).find((entry) => entry.id === id)
  if (!found) throw new Error(`Barang ${id} tidak ada`)
  return found
}

beforeEach(() => {
  if (db.filename !== ":memory:") throw new Error("Tes harus memakai database memori")
  for (const table of ["shopping_items", "transactions", "categories", "wallets", "user_settings"])
    db.exec(`DELETE FROM ${table}`)
  for (const user of [USER, OTHER]) {
    db.query(
      "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING",
    ).run(user, user, `${user}@example.test`, DATE, DATE)
    ensureDefaults(user)
  }
  const wallet = db.query(
    "INSERT INTO wallets (id, user_id, name, type, balance, color, icon) VALUES (?, ?, ?, 'daily', ?, 'violet', 'wallet')",
  )
  wallet.run("bca", USER, "BCA", 100_000)
  wallet.run("tunai", USER, "Tunai", 50_000)
  wallet.run("milik-b", OTHER, "Milik B", 100_000)
})

describe("membeli barang", () => {
  test("memotong dompet sumber dan mencatat satu pengeluaran", () => {
    const id = createShoppingItem(USER, { name: "Telur", plannedAmount: 30_000, walletId: "bca" })
    buyShoppingItem(USER, { id, amount: 28_000, walletId: "bca", date: DATE })

    expect(balance()).toBe(72_000)
    expect(transactions()).toMatchObject([
      { type: "expense", amount: 28_000, wallet_id: "bca", description: "Telur" },
    ])
    expect(item(id)).toMatchObject({ amount: 28_000, planned_amount: 30_000 })
  })

  test("saldo kurang ditolak tanpa meninggalkan perubahan", () => {
    const id = createShoppingItem(USER, { name: "Kulkas" })
    expect(() =>
      buyShoppingItem(USER, { id, amount: 100_001, walletId: "bca", date: DATE }),
    ).toThrow("Saldo dompet tidak mencukupi")
    expect(balance()).toBe(100_000)
    expect(transactions()).toHaveLength(0)
    expect(item(id).transaction_id).toBeNull()
  })

  test("ketukan ganda hanya memotong sekali", () => {
    const id = createShoppingItem(USER, { name: "Sabun" })
    const purchase = { id, amount: 10_000, walletId: "bca", date: DATE }
    buyShoppingItem(USER, purchase)
    expect(() => buyShoppingItem(USER, purchase)).toThrow("Barang ini sudah dibeli")
    expect(balance()).toBe(90_000)
    expect(transactions()).toHaveLength(1)
  })

  test("nominal atau dompet kosong ditolak", () => {
    const id = createShoppingItem(USER, { name: "Sabun" })
    expect(() => buyShoppingItem(USER, { id, amount: 0, walletId: "bca", date: DATE })).toThrow()
    expect(() => buyShoppingItem(USER, { id, amount: 1_000, walletId: "", date: DATE })).toThrow()
    expect(balance()).toBe(100_000)
  })
})

test("batal centang mengembalikan saldo dan menghapus transaksi", () => {
  const id = createShoppingItem(USER, { name: "Beras" })
  buyShoppingItem(USER, { id, amount: 73_000, walletId: "bca", date: DATE })
  unbuyShoppingItem(USER, id)
  expect(balance()).toBe(100_000)
  expect(transactions()).toHaveLength(0)
  expect(item(id)).toMatchObject({ transaction_id: null, planned_amount: 73_000 })
  expect(() => unbuyShoppingItem(USER, id)).toThrow("Barang ini belum dibeli")
})

test("mengedit barang yang sudah dibeli menghitung ulang kedua dompet", () => {
  const id = createShoppingItem(USER, { name: "Beras" })
  buyShoppingItem(USER, { id, amount: 70_000, walletId: "bca", date: DATE })
  updateShoppingItem(USER, { id, name: "Beras 5 kg", amount: 40_000, walletId: "tunai" })
  expect(balance("bca")).toBe(100_000)
  expect(balance("tunai")).toBe(10_000)
  expect(transactions()).toMatchObject([{ amount: 40_000, description: "Beras 5 kg" }])
})

test("transaksi yang dihapus melepas barang, lalu bisa ditautkan kembali sekali", () => {
  const id = createShoppingItem(USER, { name: "Beras" })
  buyShoppingItem(USER, { id, amount: 10_000, walletId: "bca", date: DATE })
  db.query("DELETE FROM transactions WHERE user_id = ?").run(USER)
  expect(item(id).transaction_id).toBeNull()

  buyShoppingItem(USER, { id, amount: 10_000, walletId: "bca", date: DATE })
  expect(() => linkShoppingItem(USER, id, "transaksi-lain")).toThrow("Barang ini sudah dibeli")
})

test("menghapus barang yang sudah dibeli tidak mengubah saldo atau transaksi", () => {
  const bought = createShoppingItem(USER, { name: "Beras" })
  const waiting = createShoppingItem(USER, { name: "Gula" })
  buyShoppingItem(USER, { id: bought, amount: 10_000, walletId: "bca", date: DATE })
  clearBoughtItems(USER)
  expect(listShoppingItems(USER).map((entry) => entry.id)).toEqual([waiting])
  deleteShoppingItem(USER, waiting)
  expect(listShoppingItems(USER)).toHaveLength(0)
  expect(balance()).toBe(90_000)
  expect(transactions()).toHaveLength(1)
})

test("dompet yang dihapus mengosongkan sumber, bukan menghapus barang", () => {
  const id = createShoppingItem(USER, { name: "Gula", walletId: "tunai" })
  db.query("DELETE FROM wallets WHERE id = 'tunai'").run()
  expect(item(id).wallet_id).toBeNull()
})

test("data pengguna lain tidak bisa dipakai", () => {
  const id = createShoppingItem(USER, { name: "Gula" })
  const purchase = { id, amount: 1_000, date: DATE }
  expect(() => buyShoppingItem(USER, { ...purchase, walletId: "milik-b" })).toThrow()
  expect(() => buyShoppingItem(OTHER, { ...purchase, walletId: "milik-b" })).toThrow()
  expect(() => deleteShoppingItem(OTHER, id)).toThrow("Barang tidak ditemukan")
  expect(() => createShoppingItem(USER, { name: "X", walletId: "milik-b" })).toThrow()
  expect(balance("milik-b")).toBe(100_000)
})

describe("backup", () => {
  function snapshot(): Partial<FinanceData> {
    return {
      wallets: db.query("SELECT * FROM wallets WHERE user_id = ?").all(USER),
      categories: db.query("SELECT * FROM categories WHERE user_id = ?").all(USER),
      transactions: db.query("SELECT * FROM transactions WHERE user_id = ?").all(USER),
      shoppingItems: listShoppingItems(USER),
    } as Partial<FinanceData>
  }

  test("memulihkan daftar beserta tautan transaksinya", () => {
    const bought = createShoppingItem(USER, { name: "Beras" })
    createShoppingItem(USER, { name: "Gula", plannedAmount: 15_000, walletId: "tunai" })
    buyShoppingItem(USER, { id: bought, amount: 10_000, walletId: "bca", date: DATE })
    const summary = restoreFinanceData(USER, parseBackupJson(JSON.stringify(snapshot())))

    expect(summary.imported.shoppingItems).toBe(2)
    const [beras, gula] = listShoppingItems(USER)
    expect(beras).toMatchObject({ name: "Beras", amount: 10_000 })
    expect(beras.transaction_id).toBe(transactions()[0].id)
    expect(gula).toMatchObject({ name: "Gula", planned_amount: 15_000, transaction_id: null })
    expect(gula.wallet_id).not.toBeNull()

    unbuyShoppingItem(USER, beras.id)
    expect(balance(beras.wallet_id ?? "")).toBe(100_000)
  })

  test("mengabaikan tautan ganda dan tautan ke transaksi bukan pengeluaran", () => {
    const id = createShoppingItem(USER, { name: "Beras" })
    buyShoppingItem(USER, { id, amount: 10_000, walletId: "bca", date: DATE })
    const data = snapshot()
    const entry = listShoppingItems(USER)[0]
    restoreFinanceData(USER, { ...data, shoppingItems: [entry, { ...entry, id: "salinan" }] })
    expect(listShoppingItems(USER).map((row) => row.transaction_id !== null)).toEqual([true, false])

    const income = (data.transactions ?? []).map((row) => ({ ...row, type: "income" as const }))
    restoreFinanceData(USER, { ...data, transactions: income })
    expect(listShoppingItems(USER)[0].transaction_id).toBeNull()
  })

  test("file lama tanpa daftar belanja tetap dipulihkan", () => {
    createShoppingItem(USER, { name: "Gula" })
    const { shoppingItems: _, ...old } = snapshot()
    expect(restoreFinanceData(USER, old).imported.shoppingItems).toBe(0)
    expect(listShoppingItems(USER)).toHaveLength(0)
    expect(() => parseBackupJson(JSON.stringify({ shoppingItems: {} }))).toThrow(
      "Struktur backup tidak valid",
    )
  })
})
