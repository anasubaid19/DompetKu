import { Database } from "bun:sqlite"
import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs"
import { join } from "node:path"

const BACKUP_NAME = /^dompetku-\d{4}-\d{2}-\d{2}\.sqlite$/

/** Writes one consistent copy per day and keeps the newest `keep` of them. */
export function backupDatabase(source: string, dir: string, date: string, keep = 30) {
  if (!existsSync(source)) throw new Error(`Database ${source} tidak ditemukan`)
  // The copy holds password hashes, so only the owner may read it.
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const target = join(dir, `dompetku-${date}.sqlite`)
  const partial = `${target}.tmp`
  rmSync(partial, { force: true })

  const db = new Database(source)
  try {
    db.query("VACUUM INTO ?").run(partial)
  } finally {
    db.close()
  }
  chmodSync(partial, 0o600)
  renameSync(partial, target)

  const old = readdirSync(dir)
    .filter((name) => BACKUP_NAME.test(name))
    .sort()
    .slice(0, -keep)
  for (const name of old) rmSync(join(dir, name))
  return target
}
