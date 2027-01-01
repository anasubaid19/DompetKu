import { createServerFn } from "@tanstack/react-start"
import { requireUser } from "@/lib/auth.server"
import type { ImportRequest } from "@/lib/import.server"
import * as importer from "@/lib/import.server"

export const importBankTransactions = createServerFn({ method: "POST" })
  .validator((data: ImportRequest) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    return importer.importTransactions(user.id, data)
  })
