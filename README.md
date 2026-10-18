# FrontPin

FrontPin checks that a dApp serves the exact scripts its maintainer pinned on Arkiv, and lets the maintainer raise a compromise beacon that still works after they've lost their DNS, hosting and social accounts.

## Why

The contracts are often fine, and users get drained through the frontend anyway:

- **Bybit, February 2025:** $1.5B lost through a tampered Safe UI.
- **Curve, 2022:** the registrar was hijacked and about $570K drained.
- **Squarespace sweep, July 2024:** 120+ protocols exposed.
- **Aerodrome and Velodrome, November 2025:** DNS records were rewritten and $700K to $1M+ drained within an hour. The teams had to post on X telling users to switch to `aero.drome.eth.limo`.

Today's defenses are reactive. Threat-intel feeds label a domain malicious after victims start losing funds. FrontPin is the positive signal instead: it shows whether this is the code the team shipped, before anyone signs.

## How it works

1. **Pin a release.** The maintainer runs `npm run pin` on release. FrontPin fetches the site, hashes every external script, modulepreload and inline script with SHA-256, and writes a `pin` entity to Arkiv owned by the maintainer key.
2. **Check the live site.** A checker fetches the live site, hashes what it actually serves and compares that to the newest pin owned by that maintainer. The result is one of:
   - `VERIFIED`: every script matches the pin.
   - `MISMATCH`: scripts differ, and FrontPin lists which ones.
   - `UNPINNED`: the maintainer has no live pin for this domain.
   - `COMPROMISED`: the maintainer has published a compromise beacon.
3. **Raise a beacon.** In an incident, the same key runs `npm run beacon -- <domain> compromised <safeUrl>`. Every checker shows it ahead of any pin.

## Why Arkiv

- **Postgres or your own API:** the registry would sit behind the same DNS and hosting the attacker just took over.
- **IPFS:** it addresses content, but it can't answer "the newest pin owned by key X for domain Y."
- **A subgraph:** it needs a contract, an indexer and someone to keep both running.
- **Arkiv:** it gives us owner-scoped queries (`ownedBy`), indexed attributes for the lookup, and expiry as a protocol feature. A pin lasts 30 days unless renewed, so an abandoned frontend stops reading as verified on its own.

The full entity design is in [`arkiv/schema.md`](arkiv/schema.md), and the build notes are in [`arkiv/friction.md`](arkiv/friction.md).

## Run it

```bash
npm install
npm test                      # manifest hashing, diffing and URL guard
npm run dev                   # landing on http://localhost:3000, checker on /check
```

Check a site from the CLI (read-only, no gas needed):

```bash
npm run check -- https://app.example.org 0xMaintainerAddress
```

Publishing needs a funded Tiramisu key in `.env`:

```bash
echo "ARKIV_PRIVATE_KEY=0x..." > .env
npm run pin -- https://app.example.org v1.4.0
npm run beacon -- app.example.org compromised https://app.example.eth.limo "DNS hijacked, don't sign"
```

Pages: `/` explains the problem, `/check` is the checker, `/demo/` is an untouched test target and `/demo/hijacked.html` is the same page with one injected script. Pin the first and check both.

Running locally, the checker refuses `localhost` targets like any public deployment would. Start with `ALLOW_PRIVATE_HOSTS=1 npm run dev` to check the local demo pages.

## Network

- Arkiv Tiramisu testnet, chain ID `7738577`
- Maintainer wallet: `0xB43dd9770030509163bDC96bAC88e144309ADf9c`
- Explorer: https://tiramisu.explorer.arkiv.network

## Limits

- A pin catches tampering after the pin was published. It trusts the maintainer key, so keep the pin key separate from your DNS, CDN and deploy credentials.
- The maintainer address is an input today, the way a wallet would ship a list of known maintainers. Binding it to the domain through ENS or DNSSEC is next.
- Sites that serve different scripts per user or per A/B bucket give unstable roots. FrontPin pins what the entry page loads.
- The public checker refuses private and link-local hosts. It doesn't yet re-check redirect targets, which a hardened deployment should.

## License

MIT
