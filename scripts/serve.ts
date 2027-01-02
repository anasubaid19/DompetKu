import { resolve, sep } from "node:path"

const server = (await import(resolve(import.meta.dir, "../dist/server/server.js"))).default
const root = resolve(import.meta.dir, "../dist/client")

async function staticFile(request: Request) {
  if (request.method !== "GET" && request.method !== "HEAD") return null
  const { pathname } = new URL(request.url)
  let path: string
  try {
    path = resolve(root, `.${decodeURIComponent(pathname)}`)
  } catch {
    return null
  }
  if (!path.startsWith(root + sep)) return null
  const file = Bun.file(path)
  if (!(await file.exists())) return null
  // Only files under /assets carry a content hash in their name.
  const cache = pathname.startsWith("/assets/")
    ? "public, max-age=31536000, immutable"
    : "no-cache"
  return new Response(file, { headers: { "Cache-Control": cache } })
}

const { url } = Bun.serve({
  hostname: process.env.HOST ?? "0.0.0.0",
  port: Number(process.env.PORT ?? 9026),
  fetch: async (request) => (await staticFile(request)) ?? server.fetch(request),
})
console.log(`DompetKu berjalan di ${url}`)
