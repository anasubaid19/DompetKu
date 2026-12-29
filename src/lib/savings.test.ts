import { beforeEach, describe, expect, test } from "bun:test"
// Membuat tabel user lewat migrasi better-auth.
import "@/lib/auth.server"
import { db, ensureDefaults } from "@/lib/db"
import { createSaving, listSavings, moveSavingFunds, updateSaving } from "@/lib/savings.server"

const USER = "saving-user"
const DATE = "2026-12-30"

function balance(walletId: string) {
  return (db.query("SELECT balance FROM wallets WHERE id = ?").get(walletId) as { balance: number })
    .balance
}

function setBalance(walletId: string, amount: number) {
  db.query("UPDATE wallets SET balance = ? WHERE id = ?").run(amount, walletId)
}

function saving(name: string) {
  const found = listSavings(USER).find((entry) => entry.name === name)
  if (!found) throw new Error(`Target ${name} tidak ada`)
  return found
}

function create(name: string, walletId = "jago") {
  createSaving(USER, { name, targetAmount: 1_000_000, walletId })
  return saving(name)
}

// Data lama: dua target pada satu dompet hanya bisa dibuat langsung di database.
function insertShared(name: string, savedAmount: number) {
  db.query(
    "INSERT INTO savings (id, user_id, name, target_amount, saved_amount, wallet_id) VALUES (?, ?, ?, 1000000, ?, 'jago')",
  ).run(name, USER, name, savedAmount)
}

beforeEach(() => {
  if (db.filename !== ":memory:") throw new Error("Tes harus memakai database memori")
  for (const table of ["savings", "shopping_items", "transactions", "categories", "wallets"])
    db.exec(`DELETE FROM ${table}`)
  db.query(
    "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING",
  ).run(USER, USER, `${USER}@example.test`, DATE, DATE)
  ensureDefaults(USER)
  const wallet = db.query(
    "INSERT INTO wallets (id, user_id, name, type, balance, color, icon) VALUES (?, ?, ?, ?, ?, 'violet', 'wallet')",
  )
  wallet.run("jago", USER, "Jago", "saving", 250_000)
  wallet.run("seabank", USER, "SeaBank", "saving", 40_000)
  wallet.run("bca", USER, "BCA", "daily", 500_000)
})

describe("progres tabungan", () => {
  test("memakai saldo dompet yang sudah ada saat target dibuat", () => {
    expect(create("Darurat").saved_amount).toBe(250_000)
    expect(saving("Darurat").follows_wallet).toBe(true)
  })

  test("ikut berubah saat saldo dompet berubah di luar Isi / tarik", () => {
    create("Darurat")
    setBalance("jago", 900_000)
    expect(saving("Darurat").saved_amount).toBe(900_000)
  })

  test("menolak dompet yang sudah dipakai target lain", () => {
    create("Darurat")
    expect(() => create("Liburan")).toThrow("Dompet ini sudah dipakai target lain")
    create("Liburan", "seabank")
    expect(() =>
      updateSaving(USER, {
        id: saving("Liburan").id,
        name: "Liburan",
        targetAmount: 1_000_000,
        walletId: "jago",
      }),
    ).toThrow("Dompet ini sudah dipakai target lain")
  })

  test("data lama yang berbagi dompet tetap memakai catatan sendiri dan masih bisa diedit", () => {
    insertShared("Laptop", 10_000)
    insertShared("Motor", 20_000)
    expect(saving("Laptop")).toMatchObject({ saved_amount: 10_000, follows_wallet: false })
    updateSaving(USER, { id: "Laptop", name: "Laptop baru", targetAmount: 2, walletId: "jago" })
    expect(saving("Laptop baru").saved_amount).toBe(10_000)
  })

  test("angka terakhir disimpan saat dompet dilepas", () => {
    const target = create("Darurat")
    updateSaving(USER, { id: target.id, name: "Darurat", targetAmount: 1_000_000, walletId: "" })
    expect(saving("Darurat")).toMatchObject({ saved_amount: 250_000, follows_wallet: false })
  })
})

describe("isi dan tarik", () => {
  test("boleh menarik saldo yang sudah ada sebelum target dibuat", () => {
    const { id } = create("Darurat")
    moveSavingFunds(USER, { id, walletId: "bca", amount: 200_000, direction: "withdraw" }, DATE)
    expect(balance("jago")).toBe(50_000)
    expect(balance("bca")).toBe(700_000)
    expect(saving("Darurat").saved_amount).toBe(50_000)
  })

  test("menambah progres saat diisi", () => {
    const { id } = create("Darurat")
    moveSavingFunds(USER, { id, walletId: "bca", amount: 100_000, direction: "deposit" }, DATE)
    expect(saving("Darurat").saved_amount).toBe(350_000)
  })

  test("menolak tarik melebihi saldo dompet", () => {
    const { id } = create("Darurat")
    expect(() =>
      moveSavingFunds(USER, { id, walletId: "bca", amount: 300_000, direction: "withdraw" }, DATE),
    ).toThrow("Dana target tabungan tidak mencukupi")
    expect(balance("jago")).toBe(250_000)
  })

  test("data lama yang berbagi dompet hanya bisa menarik sebesar catatannya", () => {
    insertShared("Laptop", 10_000)
    insertShared("Motor", 20_000)
    expect(() =>
      moveSavingFunds(
        USER,
        { id: "Laptop", walletId: "bca", amount: 15_000, direction: "withdraw" },
        DATE,
      ),
    ).toThrow("Dana target tabungan tidak mencukupi")
  })
})
