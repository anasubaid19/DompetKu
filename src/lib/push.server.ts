import { db } from "@/lib/db"
import { requiredText } from "@/lib/finance-types"
import { dateKey, today } from "@/lib/utils"

// The server posts to these URLs, so anything else would let a user aim it at private hosts.
const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/
const CURVE = { name: "ECDSA", namedCurve: "P-256" }

export function isPushEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint)
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.test(url.hostname)
  } catch {
    return false
  }
}

export function savePushSubscription(userId: string, endpoint: string) {
  const value = requiredText(endpoint, "Alamat notifikasi", 1000)
  if (!isPushEndpoint(value)) throw new Error("Layanan notifikasi browser ini tidak didukung")
  db.query(
    "INSERT INTO push_subscriptions (endpoint, user_id) VALUES (?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id",
  ).run(value, userId)
}

export function deletePushSubscription(userId: string, endpoint: string) {
  db.query("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?").run(
    endpoint,
    userId,
  )
}

type Jwk = { private: JsonWebKey; public: string }

async function vapidKeys(): Promise<Jwk> {
  const read = () =>
    db.query("SELECT value FROM app_secrets WHERE key = 'vapid'").get() as { value: string } | null
  const stored = read()
  if (stored) return JSON.parse(stored.value) as Jwk

  const pair = await crypto.subtle.generateKey(CURVE, true, ["sign", "verify"])
  const keys = {
    private: await crypto.subtle.exportKey("jwk", pair.privateKey),
    public: Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url"),
  }
  db.query("INSERT OR IGNORE INTO app_secrets (key, value) VALUES ('vapid', ?)").run(
    JSON.stringify(keys),
  )
  return JSON.parse((read() as { value: string }).value) as Jwk
}

export async function getPublicKey() {
  return (await vapidKeys()).public
}

// Apple rejects a subject that is not a real mailto: or https: address.
function subject() {
  const url = process.env.BETTER_AUTH_URL
  return process.env.VAPID_SUBJECT ?? (url?.startsWith("https:") ? url : "mailto:admin@example.com")
}

export async function vapidAuthorization(endpoint: string) {
  const keys = await vapidKeys()
  const encode = (data: object) => Buffer.from(JSON.stringify(data)).toString("base64url")
  const unsigned = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: subject(),
  })}`
  const key = await crypto.subtle.importKey("jwk", keys.private, CURVE, false, ["sign"])
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(unsigned),
  )
  return `vapid t=${unsigned}.${Buffer.from(signature).toString("base64url")}, k=${keys.public}`
}

/** Names only: the text can show on a locked screen. */
export function dueReminder(userId: string, date = today()) {
  const [year, month, day] = date.split("-").map(Number)
  const until = dateKey(new Date(year, month - 1, day + 1))
  const rows = db
    .query(
      `SELECT due, label FROM (
        SELECT next_due_date AS due,
          CASE direction WHEN 'income' THEN 'Pemasukan ' ELSE 'Tagihan ' END || name AS label
        FROM subscriptions WHERE user_id = ?1 AND active = 1
        UNION ALL
        SELECT due_date AS due,
          CASE type WHEN 'hutang' THEN 'Hutang ke ' ELSE 'Piutang dari ' END || contact AS label
        FROM debts WHERE user_id = ?1 AND status = 'active' AND due_date <> ''
      ) WHERE due <= ?2 ORDER BY due, label`,
    )
    .all(userId, until) as { due: string; label: string }[]
  if (rows.length === 0) return null

  const names = rows.slice(0, 4).map((row) => row.label)
  if (rows.length > names.length) names.push(`${rows.length - names.length} lainnya`)
  return { title: `${rows.length} jatuh tempo`, body: names.join(", ") }
}

type Post = (url: string, init: RequestInit) => Promise<Response>

/** The push carries no data; the service worker asks /api/due what to show. */
export async function sendReminders({
  userId,
  always = false,
  today: date = today(),
  post = fetch,
}: {
  userId?: string
  always?: boolean
  today?: string
  post?: Post
} = {}) {
  const targets = db
    .query("SELECT endpoint, user_id FROM push_subscriptions WHERE ?1 IS NULL OR user_id = ?1")
    .all(userId ?? null) as { endpoint: string; user_id: string }[]
  const result = { sent: 0, removed: 0, failed: 0 }

  for (const target of targets) {
    if (!always && !dueReminder(target.user_id, date)) continue
    try {
      const response = await post(target.endpoint, {
        method: "POST",
        headers: { Authorization: await vapidAuthorization(target.endpoint), TTL: "86400" },
        signal: AbortSignal.timeout(10_000),
      })
      if (response.status === 404 || response.status === 410) {
        deletePushSubscription(target.user_id, target.endpoint)
        result.removed += 1
      } else if (response.ok) result.sent += 1
      else {
        console.error(`Push ditolak: ${response.status} ${await response.text()}`)
        result.failed += 1
      }
    } catch (error) {
      console.error("Push gagal dikirim", error)
      result.failed += 1
    }
  }
  return result
}
