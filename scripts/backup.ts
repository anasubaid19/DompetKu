import { backupDatabase } from "@/lib/backup"
import { today } from "@/lib/utils"

const target = backupDatabase(
  process.env.DATABASE_PATH ?? "dompetku.sqlite",
  process.env.BACKUP_DIR ?? "backups",
  today(),
)
console.log(`Backup tersimpan: ${target}`)
