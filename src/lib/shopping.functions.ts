import { createServerFn } from "@tanstack/react-start"
import { requireUser } from "@/lib/auth.server"
import type { ShoppingDraft, ShoppingEdit, ShoppingPurchase } from "@/lib/shopping.server"
import * as shopping from "@/lib/shopping.server"

export const createShoppingItem = createServerFn({ method: "POST" })
  .validator((data: ShoppingDraft) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    shopping.createShoppingItem(user.id, data)
  })

export const updateShoppingItem = createServerFn({ method: "POST" })
  .validator((data: ShoppingEdit) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    shopping.updateShoppingItem(user.id, data)
  })

export const buyShoppingItem = createServerFn({ method: "POST" })
  .validator((data: ShoppingPurchase) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    shopping.buyShoppingItem(user.id, data)
  })

export const unbuyShoppingItem = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    shopping.unbuyShoppingItem(user.id, data.id)
  })

export const deleteShoppingItem = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    shopping.deleteShoppingItem(user.id, data.id)
  })

export const clearBoughtItems = createServerFn({ method: "POST" }).handler(async () => {
  const user = await requireUser()
  shopping.clearBoughtItems(user.id)
})
