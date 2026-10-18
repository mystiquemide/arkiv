import { createHash } from "node:crypto"

const SCRIPT_SRC = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi
const PRELOAD_HREF = /<link\b(?=[^>]*\brel\s*=\s*["']?modulepreload)[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi
const INLINE_SCRIPT = /<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi

export const sha256 = (data) => createHash("sha256").update(data).digest("hex")

export function normalizeDomain(input) {
  const raw = String(input).trim()
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  return url.hostname.toLowerCase()
}

// Every script reference a page loads, resolved against the page URL.
export function extractScriptRefs(html, pageUrl) {
  const refs = new Set()
  for (const re of [SCRIPT_SRC, PRELOAD_HREF]) {
    for (const m of html.matchAll(re)) refs.add(new URL(m[1], pageUrl).href)
  }
  return [...refs]
}

// Inline scripts are hashed too, since an injected inline loader is the cheapest attack.
export function extractInlineScripts(html) {
  return [...html.matchAll(INLINE_SCRIPT)].map((m) => m[1].trim()).filter(Boolean)
}

// Same-origin assets are keyed by path so a pin survives a move between mirrors.
function assetId(href, origin) {
  const u = new URL(href)
  return u.origin === origin ? `${u.pathname}${u.search}` : u.href
}

export function rootOf(assets) {
  const lines = assets.map((a) => `${a.id} ${a.sha256}`).sort()
  return sha256(lines.join("\n"))
}

export async function buildManifest(domainOrUrl, { fetchImpl = fetch, timeoutMs = 10_000 } = {}) {
  const raw = String(domainOrUrl).trim()
  const pageUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}/`
  const origin = new URL(pageUrl).origin
  const get = async (url) => {
    const res = await fetchImpl(url, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) throw new Error(`GET ${url} returned ${res.status}`)
    return new Uint8Array(await res.arrayBuffer())
  }

  const html = new TextDecoder().decode(await get(pageUrl))
  const assets = []
  for (const href of extractScriptRefs(html, pageUrl)) {
    assets.push({ id: assetId(href, origin), sha256: sha256(await get(href)) })
  }
  extractInlineScripts(html).forEach((body, i) => assets.push({ id: `inline#${i}`, sha256: sha256(body) }))
  assets.sort((a, b) => a.id.localeCompare(b.id))

  return { domain: normalizeDomain(pageUrl), url: pageUrl, assets, root: rootOf(assets) }
}

// Which assets were added, removed or changed between a pinned and a live manifest.
export function diffAssets(pinned, live) {
  const before = new Map(pinned.map((a) => [a.id, a.sha256]))
  const after = new Map(live.map((a) => [a.id, a.sha256]))
  const changes = []
  for (const [id, hash] of after) {
    if (!before.has(id)) changes.push({ id, change: "added" })
    else if (before.get(id) !== hash) changes.push({ id, change: "modified" })
  }
  for (const id of before.keys()) if (!after.has(id)) changes.push({ id, change: "removed" })
  return changes
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:)/i

// The public checker fetches user-supplied URLs, so it refuses anything that isn't a public http(s) host.
export function assertPublicUrl(input) {
  const raw = String(input).trim()
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("only http and https URLs can be checked")
  if (PRIVATE_HOST.test(url.hostname) || url.hostname.endsWith(".internal")) throw new Error("private hosts can't be checked")
  return url.href
}
