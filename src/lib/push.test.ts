import { beforeEach, describe, expect, test } from "bun:test"
import "@/lib/auth.server"
import { db, ensureDefaults } from "@/lib/db"
import {
  dueReminder,
  getPublicKey,
  isPushEndpoint,
  savePushSubscription,
  sendReminders,
  vapidAuthorization,
} from "@/lib/push.server"

const USER = "push-user"
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc"

beforeEach(() => {
  if (db.filename !== ":memory:") throw new Error("Tes harus memakai database memori")
  for (const table of ["push_subscriptions", "subscriptions", "debts"]) {
    db.query(`DELETE FROM ${table}`).run()
  }
  db.query(
    "INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (id) DO NOTHING",
  ).run(USER, USER, `${USER}@example.test`, "2027-01-01", "2027-01-01")
  ensureDefaults(USER)
})

function bill(name: string, due: string, direction = "expense", active = 1) {
  db.query(
    "INSERT INTO subscriptions (id, user_id, name, amount, next_due_date, direction, active) VALUES (?, ?, ?, 1000, ?, ?, ?)",
  ).run(crypto.randomUUID(), USER, name, due, direction, active)
}

function debt(contact: string, type: string, due: string | null, status = "active") {
  db.query(
    "INSERT INTO debts (id, user_id, type, contact, amount, due_date, status) VALUES (?, ?, ?, ?, 1000, ?, ?)",
  ).run(crypto.randomUUID(), USER, type, contact, due, status)
}

describe("dueReminder", () => {
  test("lists what is due by tomorrow, including overdue, without amounts", () => {
    bill("Listrik", "2027-01-02")
    bill("Gaji", "2027-01-03", "income")
    bill("Bulan depan", "2027-02-01")
    bill("Nonaktif", "2027-01-02", "expense", 0)
    debt("Budi", "hutang", "2026-12-30")
    debt("Sari", "piutang", "2027-01-02")
    debt("Lunas", "hutang", "2027-01-02", "paid")
    debt("Tanpa tenggat", "hutang", null)

    expect(dueReminder(USER, "2027-01-02")).toEqual({
      title: "4 jatuh tempo",
      body: "Hutang ke Budi, Piutang dari Sari, Tagihan Listrik, Pemasukan Gaji",
    })
  })

  test("is empty when nothing is due", () => {
    expect(dueReminder(USER, "2027-01-02")).toBeNull()
  })
})

describe("push", () => {
  test("accepts only the browser push services over https", () => {
    expect(isPushEndpoint(ENDPOINT)).toBe(true)
    expect(isPushEndpoint("https://web.push.apple.com/QK")).toBe(true)
    expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false)
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.test/x")).toBe(false)
    expect(isPushEndpoint("https://127.0.0.1/x")).toBe(false)
    expect(() => savePushSubscription(USER, "https://evil.test/x")).toThrow()
  })

  test("signs a VAPID token the public key can verify", async () => {
    const header = await vapidAuthorization(ENDPOINT)
    const [, token, key] = /^vapid t=([^,]+), k=(.+)$/.exec(header) ?? []
    const [head, claims, signature] = token.split(".")
    const decode = (text: string) => Buffer.from(text, "base64url")
    const publicKey = await crypto.subtle.importKey(
      "raw",
      decode(key),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    )

    expect(key).toBe(await getPublicKey())
    expect(JSON.parse(decode(claims).toString()).aud).toBe("https://fcm.googleapis.com")
    expect(
      await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        decode(signature),
        new TextEncoder().encode(`${head}.${claims}`),
      ),
    ).toBe(true)
  })

  test("sends only when something is due and drops expired subscriptions", async () => {
    savePushSubscription(USER, ENDPOINT)
    savePushSubscription(USER, ENDPOINT)
    savePushSubscription(USER, `${ENDPOINT}-gone`)
    const calls: string[] = []
    const post = async (url: string) => {
      calls.push(url)
      return new Response(null, { status: url.endsWith("-gone") ? 410 : 201 })
    }

    expect(await sendReminders({ today: "2027-01-02", post })).toEqual({
      sent: 0,
      removed: 0,
      failed: 0,
    })
    bill("Listrik", "2027-01-02")
    expect(await sendReminders({ today: "2027-01-02", post })).toEqual({
      sent: 1,
      removed: 1,
      failed: 0,
    })
    expect(calls).toHaveLength(2)
    expect(db.query("SELECT endpoint FROM push_subscriptions").all()).toEqual([
      { endpoint: ENDPOINT },
    ])
  })
})
