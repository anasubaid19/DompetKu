import { Database } from "bun:sqlite"
import { expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

test("opens a database made before categories had a parent", () => {
  const dir = mkdtempSync(join(tmpdir(), "dompetku-old-"))
  const path = join(dir, "old.sqlite")
  const old = new Database(path, { create: true })
  old.exec(
    "CREATE TABLE categories (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, color TEXT NOT NULL DEFAULT 'violet', icon TEXT NOT NULL DEFAULT 'receipt', created_at TEXT, UNIQUE(user_id, name, type))",
  )
  old.close()

  const run = Bun.spawnSync([process.execPath, "-e", 'await import("@/lib/db")'], {
    cwd: join(import.meta.dir, "../.."),
    env: { ...process.env, DATABASE_PATH: path },
  })
  const migrated = new Database(path)
  const indexes = migrated.query("PRAGMA index_list(categories)").all() as { name: string }[]
  migrated.close()
  rmSync(dir, { recursive: true, force: true })

  expect(run.stderr.toString()).toBe("")
  expect(indexes.map((index) => index.name)).toContain("categories_parent_idx")
})
