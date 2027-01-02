import { Database } from "bun:sqlite"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { backupDatabase } from "@/lib/backup"

const dir = mkdtempSync(join(tmpdir(), "dompetku-backup-"))
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe("backupDatabase", () => {
  test("copies data still in the WAL, keeps the newest files and leaves others alone", () => {
    const source = join(dir, "app.sqlite")
    const out = join(dir, "backups")
    rmSync(dir, { recursive: true, force: true })
    const db = new Database(join(mkdtempSync(dir), "app.sqlite"), { create: true })
    db.exec("PRAGMA journal_mode = WAL; CREATE TABLE t (n INTEGER); INSERT INTO t VALUES (7)")

    for (const date of ["2027-01-01", "2027-01-02", "2027-01-03"]) {
      backupDatabase(db.filename, out, date, 2)
      if (date === "2027-01-01") writeFileSync(join(out, "catatan.txt"), "x")
    }
    backupDatabase(db.filename, out, "2027-01-03", 2)

    expect(readdirSync(out).sort()).toEqual([
      "catatan.txt",
      "dompetku-2027-01-02.sqlite",
      "dompetku-2027-01-03.sqlite",
    ])
    const copy = new Database(join(out, "dompetku-2027-01-03.sqlite"))
    expect(copy.query("SELECT n FROM t").all()).toEqual([{ n: 7 }])
    expect(statSync(copy.filename).mode & 0o777).toBe(0o600)
    copy.close()
    db.close()
    expect(() => backupDatabase(source, out, "2027-01-04")).toThrow("tidak ditemukan")
  })
})
