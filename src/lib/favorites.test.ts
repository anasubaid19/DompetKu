import { beforeEach, describe, expect, test } from "bun:test"
import "@/lib/auth.server"
import { db, ensureDefaults } from "@/lib/db"
import { deleteFavorite, listFavorites, saveFavorite } from "@/lib/favorites.server"

const USER = "fav-user"
const OTHER = "fav-other"

beforeEach(() => {
  if (db.filename !== ":memory:") throw new Error("Tes harus memakai database memori")
  db.query("DELETE FROM transaction_favorites").run()
  db.query("DELETE FROM wallets WHERE user_id IN (?, ?)").run(USER, OTHER)
  for (const user of [USER, OTHER]) {
    db.query(
      "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING",
    ).run(user, user, `${user}@example.test`, "2027-01-01", "2027-01-01")
    ensureDefaults(user)
  }
  const wallet = db.query(
    "INSERT INTO wallets (id, user_id, name, type, balance) VALUES (?, ?, ?, 'daily', 1000)",
  )
  wallet.run("fav-w", USER, "Tunai")
  wallet.run("fav-other-w", OTHER, "Lain")
})

const lunch = { type: "expense" as const, amount: 25_000, walletId: "fav-w", description: "Makan" }

describe("favorites", () => {
  test("saves a favorite without touching the wallet balance", () => {
    saveFavorite(USER, lunch)

    expect(listFavorites(USER)).toMatchObject([
      { type: "expense", amount: 25_000, wallet_id: "fav-w", description: "Makan", fee: 0 },
    ])
    expect(db.query("SELECT balance FROM wallets WHERE id = 'fav-w'").get()).toEqual({
      balance: 1000,
    })
  })

  test("does not store the same favorite twice", () => {
    saveFavorite(USER, lunch)
    saveFavorite(USER, lunch)

    expect(listFavorites(USER)).toHaveLength(1)
  })

  test("refuses another user's wallet and category", () => {
    const category = db
      .query("SELECT id FROM categories WHERE user_id = ? AND type = 'expense' LIMIT 1")
      .get(OTHER) as { id: string }

    expect(() => saveFavorite(USER, { ...lunch, walletId: "fav-other-w" })).toThrow()
    expect(() => saveFavorite(USER, { ...lunch, categoryId: category.id })).toThrow(
      "Kategori tidak ditemukan",
    )
  })

  test("only lets the owner delete, and stops at twelve", () => {
    for (let index = 1; index <= 12; index += 1) saveFavorite(USER, { ...lunch, amount: index })
    expect(() => saveFavorite(USER, { ...lunch, amount: 99 })).toThrow("Favorit sudah 12")

    const [first] = listFavorites(USER)
    deleteFavorite(OTHER, first.id)
    expect(listFavorites(USER)).toHaveLength(12)
    deleteFavorite(USER, first.id)
    expect(listFavorites(USER)).toHaveLength(11)
  })
})
