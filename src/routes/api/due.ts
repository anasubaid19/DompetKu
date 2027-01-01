import { createFileRoute } from "@tanstack/react-router"
import { currentSession } from "@/lib/auth.server"
import { dueReminder } from "@/lib/push.server"

export const Route = createFileRoute("/api/due")({
  server: {
    handlers: {
      GET: async () => {
        const session = await currentSession()
        if (!session) return new Response(null, { status: 401 })
        return Response.json(dueReminder(session.user.id), {
          headers: { "Cache-Control": "no-store" },
        })
      },
    },
  },
})
