import { test } from "node:test"
import assert from "node:assert/strict"
import { buildManifest, diffAssets, extractScriptRefs, normalizeDomain, rootOf, assertPublicUrl } from "../lib/manifest.js"

const site = {
  "https://app.example.org/": `<html><script src="/a.js"></script><link rel="modulepreload" href="/b.js"><script>boot()</script></html>`,
  "https://app.example.org/a.js": "console.log('a')",
  "https://app.example.org/b.js": "console.log('b')",
}
const fakeFetch = async (url) => {
  if (!(url in site)) return new Response("missing", { status: 404 })
  return new Response(site[url])
}

test("extracts script and modulepreload refs", () => {
  const refs = extractScriptRefs(site["https://app.example.org/"], "https://app.example.org/")
  assert.deepEqual(refs, ["https://app.example.org/a.js", "https://app.example.org/b.js"])
})

test("manifest root is stable and order-independent", async () => {
  const m = await buildManifest("app.example.org", { fetchImpl: fakeFetch })
  assert.equal(m.domain, "app.example.org")
  assert.equal(m.assets.length, 3)
  assert.equal(m.root, rootOf([...m.assets].reverse()))
})

test("an injected script changes the root and shows up in the diff", async () => {
  const clean = await buildManifest("app.example.org", { fetchImpl: fakeFetch })
  site["https://app.example.org/b.js"] = "drain()"
  const tampered = await buildManifest("app.example.org", { fetchImpl: fakeFetch })
  assert.notEqual(clean.root, tampered.root)
  assert.deepEqual(diffAssets(clean.assets, tampered.assets), [{ id: "/b.js", change: "modified" }])
})

test("normalizes domains", () => {
  assert.equal(normalizeDomain("HTTPS://App.Example.org/path"), "app.example.org")
})

test("refuses private and non-http targets", () => {
  for (const bad of ["http://localhost:3000", "http://169.254.169.254/", "10.0.0.1", "http://[::1]/"]) {
    assert.throws(() => assertPublicUrl(bad))
  }
  assert.equal(assertPublicUrl("app.example.org"), "https://app.example.org/")
})
