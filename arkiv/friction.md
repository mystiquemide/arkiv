# Friction report

Built on `@arkiv-network/sdk` 0.8.1 against Tiramisu, Node 22, on 18 October 2026. Each item has the steps to reproduce it.

## 1. The Tiramisu faucet can't pay out (blocking)

Requesting test GLM at hub.arkiv.network/faucet for `0xB43dd9770030509163bDC96bAC88e144309ADf9c` failed with:

```
Could not send tokens: The total cost (gas * gas fee + value) of executing this transaction exceeds the balance of the account.
from: 0x815Ad950ae49102952C10ceBB18901E9e28AC712
to: 0xB43dd9770030509163bDC96bAC88e144309ADf9c
value: 10 ETH
insufficient funds for gas * price + value: have 9995400999990802000 want 10000000000000000000
Version: viem@2.51.3
```

`eth_getBalance` on the faucet wallet returned `0x8ab6cc4068093650` (about 9.9954 GLM), which confirms it. The faucet sends a fixed 10 GLM drip, so once its balance drops under 10 GLM plus gas, every request fails for every user, even though it still holds almost 10 GLM.

Impact: on deadline night no new builder can write a single entity. Our write path (`npm run pin`, `npm run beacon`) is finished and type-checked against the SDK, but it couldn't be exercised on-chain while the faucet was dry.

Suggested fix: send `min(drip, balance - gasReserve)`, or alert operators when the balance drops below a few drips. The faucet page shows the viem error text to end users, which leaks the faucet's internals without telling them what to do next.

## 2. `exists()` is exported by the SDK but rejected by the node

```ts
import { exists } from "@arkiv-network/sdk/query"
await client.select({ key: true }).where(exists("domain")).fetch()
```

fails with:

```
QueryError kind=type code=-32002
Query rejected (type, -32002): Requested resource not available.. Query: EXISTS(domain)
data: {"message":"exists(…) is not supported — the index has no per-attribute presence set in this version","position":0}
```

The SDK exports and documents `exists` with no warning, and the query only fails at runtime. A JSDoc note or a client-side `UnsupportedOperatorError` would have saved the round trip. The `data.message` from the node is clear, but the top-level message ("Requested resource not available") is misleading.

## 3. Queries need a filter, and the docs page for the network doesn't say so

`client.select("*").limit(2).fetch()` throws `InvalidPredicateError: A query needs at least one filter`. The error is good and explains what to do. But the Tiramisu network page shows only how to construct `createPublicClient`, with no `createEntity` or query example, so the first thing a new builder tries to run fails. A five-line "write one entity, read it back" snippet on that page would fix it.

## 4. What worked well

- The 0.8 type definitions are the best documentation. `createEntity`, `ExpirationTime`, the attribute constructors and `SelectQueryBuilder` all carry runnable examples in their JSDoc.
- `ownedBy()` on the query builder is exactly the primitive this project needed. Ownership as a query filter makes "only trust what this key wrote" a single line.
- A filtered read (`app`, `kind`, `domain`, `ownedBy`) against Tiramisu returned in about 550 ms from a cloud container, which is fast enough to run on page load.
