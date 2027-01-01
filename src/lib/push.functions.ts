import { createServerFn } from "@tanstack/react-start"
import { requireUser } from "@/lib/auth.server"
import * as push from "@/lib/push.server"

export const getPushKey = createServerFn({ method: "GET" }).handler(async () => {
  await requireUser()
  return push.getPublicKey()
})

export const savePushSubscription = createServerFn({ method: "POST" })
  .validator((data: { endpoint: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    push.savePushSubscription(user.id, data.endpoint)
  })

export const deletePushSubscription = createServerFn({ method: "POST" })
  .validator((data: { endpoint: string }) => data)
  .handler(async ({ data }) => {
    const user = await requireUser()
    push.deletePushSubscription(user.id, data.endpoint)
  })

export const sendTestReminder = createServerFn({ method: "POST" }).handler(async () => {
  const user = await requireUser()
  return push.sendReminders({ userId: user.id, always: true })
})
