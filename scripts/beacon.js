import { normalizeDomain } from "../lib/manifest.js"
import { walletClient, publishBeacon, EXPLORER } from "../lib/arkiv.js"

const [target, status, safeUrl = "", ...note] = process.argv.slice(2)
if (!target || !status) {
  console.error('usage: npm run beacon -- <domain> <compromised|clear> [safeUrl] [note]')
  process.exit(1)
}

const client = walletClient()
const { entityKey, txHash } = await publishBeacon(client, {
  domain: normalizeDomain(target),
  status,
  safeUrl,
  note: note.join(" "),
})
console.log(`beacon ${status} by ${client.account.address}`)
console.log(`entity ${EXPLORER}/entity/${entityKey}`)
console.log(`tx     ${txHash}`)
