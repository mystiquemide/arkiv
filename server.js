import { createServer } from "node:http"
import { readFile } from "node:fs/promises"
import { extname, join, normalize } from "node:path"
import handler from "./api/check.js"

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" }
const root = join(import.meta.dirname, "public")
const port = Number(process.env.PORT ?? 3000)

createServer(async (req, res) => {
  if (req.url.startsWith("/api/check")) return handler(req, res)
  let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "")
  if (path.endsWith("/")) path += "index.html"
  else if (!extname(path)) path += ".html"
  try {
    const body = await readFile(join(root, path))
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" })
    res.end(body)
  } catch {
    res.writeHead(404).end("not found")
  }
}).listen(port, () => console.log(`http://localhost:${port}`))
