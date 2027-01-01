const CACHE = "dompetku-shell-v1"
const OFFLINE = "/offline.html"

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)))
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)))
    return
  }
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return
  if (!["style", "script", "font", "image"].includes(event.request.destination)) return
  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ||
        fetch(event.request).then((response) => {
          if (response.ok) caches.open(CACHE).then((cache) => cache.put(event.request, response.clone()))
          return response
        }),
    ),
  )
})

self.addEventListener("push", (event) => {
  event.waitUntil(
    fetch("/api/due", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : undefined))
      .catch(() => undefined)
      .then((due) => {
        const fallback =
          due === null ? "Belum ada yang jatuh tempo." : "Cek jatuh tempo di DompetKu."
        return self.registration.showNotification(due?.title ?? "Pengingat DompetKu", {
          body: due?.body ?? fallback,
          icon: "/icons/icon-192.png",
          tag: "dompetku-due",
        })
      }),
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow("/app/planning"))
})
