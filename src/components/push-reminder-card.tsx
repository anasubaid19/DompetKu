import { Notification03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  deletePushSubscription,
  getPushKey,
  savePushSubscription,
  sendTestReminder,
} from "@/lib/push.functions"

type Status = "loading" | "unsupported" | "blocked" | "off" | "on"

const MESSAGES: Record<Status, string> = {
  loading: "Memeriksa perangkat ini…",
  unsupported:
    "Browser ini belum mendukung notifikasi. Di iPhone, tambahkan DompetKu ke Layar Utama lalu buka dari ikonnya.",
  blocked: "Notifikasi diblokir. Izinkan lewat pengaturan browser, lalu muat ulang halaman.",
  off: "Pengingat belum aktif di perangkat ini.",
  on: "Pengingat aktif di perangkat ini.",
}

const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0))

const currentSubscription = async () =>
  (await navigator.serviceWorker.ready).pushManager.getSubscription()

export function PushReminderCard() {
  const [status, setStatus] = useState<Status>("loading")
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
      setStatus("unsupported")
    } else if (Notification.permission === "denied") setStatus("blocked")
    else {
      currentSubscription()
        .then((subscription) => setStatus(subscription ? "on" : "off"))
        .catch(() => setStatus("unsupported"))
    }
  }, [])

  async function run(task: () => Promise<void>) {
    setPending(true)
    try {
      await task()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Pengingat gagal diatur")
    } finally {
      setPending(false)
    }
  }

  const enable = () =>
    run(async () => {
      if ((await Notification.requestPermission()) !== "granted") {
        setStatus(Notification.permission === "denied" ? "blocked" : "off")
        return
      }
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(await getPushKey()),
      })
      await savePushSubscription({ data: { endpoint: subscription.endpoint } })
      setStatus("on")
      toast.success("Pengingat diaktifkan")
    })

  const disable = () =>
    run(async () => {
      const subscription = await currentSubscription()
      if (subscription) {
        await deletePushSubscription({ data: { endpoint: subscription.endpoint } })
        await subscription.unsubscribe()
      }
      setStatus("off")
      toast.success("Pengingat dimatikan")
    })

  const test = () =>
    run(async () => {
      const result = await sendTestReminder()
      if (result.sent > 0) toast.success("Notifikasi uji dikirim")
      else toast.error("Notifikasi uji gagal dikirim, matikan lalu aktifkan lagi")
    })

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Pengingat jatuh tempo</CardTitle>
          <CardDescription>
            Notifikasi untuk tagihan, hutang, dan piutang yang jatuh tempo besok atau sudah lewat.
          </CardDescription>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <HugeiconsIcon icon={Notification03Icon} />
        </span>
      </CardHeader>
      <CardContent className="grid gap-3 pt-4 sm:pt-5">
        <p aria-live="polite" className="text-sm">
          {MESSAGES[status]}
        </p>
        {status === "off" && (
          <Button disabled={pending} onClick={enable}>
            Aktifkan pengingat
          </Button>
        )}
        {status === "on" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Button disabled={pending} onClick={test} variant="outline">
              Kirim notifikasi uji
            </Button>
            <Button disabled={pending} onClick={disable} variant="ghost">
              Matikan pengingat
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
