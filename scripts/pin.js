import { buildManifest } from "../lib/manifest.js"
import { walletClient, publishPin, EXPLORER } from "../lib/arkiv.js"

const [target, version = new Date().toISOString().slice(0, 10)] = process.argv.slice(2)
if (!target) {
  console.error("usage: npm run pin -- <url-or-domain> [version]")
  process.exit(1)
}

const manifest = await buildManifest(target)
console.log(`${manifest.domain}: ${manifest.assets.length} script(s), root ${manifest.root}`)
const client = walletClient()
const { entityKey, txHash } = await publishPin(client, manifest, version)
console.log(`pinned by ${client.account.address}`)
console.log(`entity ${EXPLORER}/entity/${entityKey}`)
console.log(`tx     ${txHash}`)
