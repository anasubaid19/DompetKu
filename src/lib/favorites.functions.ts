import { createServerFn } from "@tanstack/react-start"
import { requireUser } from "@/lib/auth.server"
import type { FavoriteDraft } from "@/lib/favorites.server"
import * as favorites from "@/lib/favorites.server"

export const saveFavorite = createServerFn({ method: "POST" })
  .validator((data: FavoriteDraft) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    favorites.saveFavorite(user.id, data)
  })

export const deleteFavorite = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    favorites.deleteFavorite(user.id, data.id)
  })
