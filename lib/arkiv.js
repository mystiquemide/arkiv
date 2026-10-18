import { createPublicClient, createWalletClient, ExpirationTime, jsonToPayload } from "@arkiv-network/sdk"
import { i32 } from "@arkiv-network/sdk/attr"
import { tiramisu } from "@arkiv-network/sdk/chains"
import { eq } from "@arkiv-network/sdk/query"
import { http, isAddress, getAddress } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { diffAssets } from "./manifest.js"

export const APP = "frontpin"
export const EXPLORER = "https://tiramisu.explorer.arkiv.network"
// A pin that is not renewed lapses, so an abandoned frontend stops reading as verified.
export const PIN_LIFETIME = ExpirationTime.fromDays(30)
// A beacon must outlive the incident response, not the news cycle.
export const BEACON_LIFETIME = ExpirationTime.fromDays(90)

export const publicClient = () => createPublicClient({ chain: tiramisu, transport: http() })

export function walletClient(privateKey = process.env.ARKIV_PRIVATE_KEY) {
  if (!privateKey) throw new Error("ARKIV_PRIVATE_KEY is not set")
  return createWalletClient({ account: privateKeyToAccount(privateKey), chain: tiramisu, transport: http() })
}

export function parseMaintainer(input) {
  if (!isAddress(String(input ?? "").trim())) throw new Error("maintainer must be a 0x address")
  return getAddress(String(input).trim())
}

const attr = (entity, name) => entity.attributes?.[name]?.value

export async function publishPin(client, manifest, version) {
  return client.createEntity({
    attributes: {
      app: APP,
      kind: "pin",
      domain: manifest.domain,
      version: String(version),
      root: manifest.root,
      assetCount: i32(manifest.assets.length),
    },
    payload: jsonToPayload({ domain: manifest.domain, url: manifest.url, version: String(version), assets: manifest.assets }),
    contentType: "application/json",
    expires: PIN_LIFETIME,
  })
}

export async function publishBeacon(client, { domain, status, safeUrl = "", note = "" }) {
  if (!["compromised", "clear"].includes(status)) throw new Error("status must be compromised or clear")
  return client.createEntity({
    attributes: { app: APP, kind: "beacon", domain, status, safeUrl },
    payload: jsonToPayload({ domain, status, safeUrl, note, issuedAt: new Date().toISOString() }),
    contentType: "application/json",
    expires: BEACON_LIFETIME,
  })
}

// Newest entity of a kind for a domain, owned by the maintainer. Ownership is the trust root:
// DNS, hosting and socials can be hijacked, but only the maintainer key can write here.
export async function latest(client, kind, domain, maintainer) {
  const page = await client
    .select("*")
    .where(eq("app", APP), eq("kind", kind), eq("domain", domain))
    .ownedBy(maintainer)
    .limit(50)
    .fetch()
  return [...page.entities].sort((a, b) => Number(b.createdAt - a.createdAt))[0]
}

export async function check(client, live, maintainer) {
  const [pin, beacon] = await Promise.all([
    latest(client, "pin", live.domain, maintainer),
    latest(client, "beacon", live.domain, maintainer),
  ])

  const result = { domain: live.domain, maintainer, liveRoot: live.root, liveAssets: live.assets.length }

  if (beacon && attr(beacon, "status") === "compromised") {
    return {
      ...result,
      verdict: "COMPROMISED",
      reason: "The maintainer published a compromise beacon for this domain.",
      beacon: describe(beacon),
      safeUrl: attr(beacon, "safeUrl") || null,
    }
  }
  if (!pin) {
    return { ...result, verdict: "UNPINNED", reason: "This maintainer has no live pin for this domain." }
  }

  const pinned = pin.toJson()
  const changes = diffAssets(pinned.assets, live.assets)
  return {
    ...result,
    verdict: attr(pin, "root") === live.root ? "VERIFIED" : "MISMATCH",
    reason:
      attr(pin, "root") === live.root
        ? "Every script the site serves matches the maintainer's pin."
        : `${changes.length} script(s) differ from what the maintainer pinned.`,
    pin: { ...describe(pin), version: attr(pin, "version"), root: attr(pin, "root") },
    changes,
  }
}

function describe(entity) {
  return {
    key: entity.key,
    owner: entity.owner,
    createdAtBlock: entity.createdAt?.toString(),
    expiresAtBlock: entity.expiresAt?.toString(),
    explorer: `${EXPLORER}/entity/${entity.key}`,
  }
}
