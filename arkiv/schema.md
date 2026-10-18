# Arkiv schema

FrontPin writes two entity kinds to Arkiv on Tiramisu (chain ID 7738577). Both are owned by the maintainer key that created them, and every read is scoped with `ownedBy(maintainer)`.

## `pin`

One entity per release of a frontend.

| Attribute | Type | Example | Why it's queryable |
|---|---|---|---|
| `app` | str | `frontpin` | Namespaces our entities on a shared network |
| `kind` | str | `pin` | Separates pins from beacons |
| `domain` | str | `app.example.org` | The lookup key a checker starts from |
| `version` | str | `2026-10-18` | Human label for the release |
| `root` | str | `0dd120…8601` | SHA-256 over the sorted `assetId sha256` lines, compared in one step |
| `assetCount` | i32 | `3` | Quick sanity check without decoding the payload |

Payload (`application/json`): `{ domain, url, version, assets: [{ id, sha256 }] }`. The checker decodes it only when the roots differ, to show which scripts changed.

Lifetime: `ExpirationTime.fromDays(30)`. A pin the team doesn't renew with `extendEntity` (or replace with a newer pin) lapses, and the site reads as `UNPINNED` instead of `VERIFIED`.

## `beacon`

A machine-readable incident notice that survives losing DNS, hosting and social accounts.

| Attribute | Type | Example |
|---|---|---|
| `app` | str | `frontpin` |
| `kind` | str | `beacon` |
| `domain` | str | `app.example.org` |
| `status` | str | `compromised` or `clear` |
| `safeUrl` | str | `https://app.example.eth.limo` |

Payload (`application/json`): `{ domain, status, safeUrl, note, issuedAt }`.

Lifetime: `ExpirationTime.fromDays(90)`, longer than a pin because an incident notice has to outlast the response.

## Queries

```ts
client.select("*")
  .where(eq("app", "frontpin"), eq("kind", "pin"), eq("domain", domain))
  .ownedBy(maintainer)
  .limit(50)
  .fetch()
```

The same query with `kind = "beacon"` runs in parallel. The newest entity by `createdAt` wins. A `compromised` beacon overrides any pin.

## What stays off Arkiv

- The site's HTML and JS. Only their hashes go on Arkiv, so nothing a third party wrote is republished.
- The maintainer's private key, which lives in a local `.env` and never touches an entity.
- The maintainer-to-domain mapping. Today the checker takes the maintainer address as input, the way a wallet would ship a list of known maintainers. Binding it on-chain (ENS text record or DNSSEC) is future work.
