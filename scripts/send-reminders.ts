import { sendReminders } from "@/lib/push.server"

const result = await sendReminders()
console.log(
  `Pengingat: ${result.sent} terkirim, ${result.removed} langganan kedaluwarsa dihapus, ${result.failed} gagal`,
)
process.exit(result.failed > 0 ? 1 : 0)
