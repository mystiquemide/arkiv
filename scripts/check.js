import { buildManifest } from "../lib/manifest.js"
import { publicClient, check, parseMaintainer } from "../lib/arkiv.js"

const [target, maintainer] = process.argv.slice(2)
if (!target || !maintainer) {
  console.error("usage: npm run check -- <url-or-domain> <maintainer-address>")
  process.exit(1)
}

const result = await check(publicClient(), await buildManifest(target), parseMaintainer(maintainer))
console.log(JSON.stringify(result, null, 2))
process.exit(result.verdict === "VERIFIED" ? 0 : 2)
