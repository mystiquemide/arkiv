import { buildManifest, assertPublicUrl } from "../lib/manifest.js"
import { publicClient, check, parseMaintainer } from "../lib/arkiv.js"

export default async function handler(req, res) {
  const url = new URL(req.url, "http://localhost")
  const target = url.searchParams.get("url")
  res.setHeader("content-type", "application/json")
  res.setHeader("cache-control", "no-store")
  try {
    if (!target) throw new Error("url is required")
    const maintainer = parseMaintainer(url.searchParams.get("maintainer"))
    const live = await buildManifest(process.env.ALLOW_PRIVATE_HOSTS ? target : assertPublicUrl(target))
    res.statusCode = 200
    res.end(JSON.stringify(await check(publicClient(), live, maintainer)))
  } catch (err) {
    res.statusCode = 400
    res.end(JSON.stringify({ error: err.message }))
  }
}
