# hoodchain: TypeScript SDK for Robinhood Chain

<!-- three.ws:badges -->
[![GitHub stars](https://img.shields.io/github/stars/nirholas/robinhood-chain-sdk?style=flat&logo=github)](https://github.com/nirholas/robinhood-chain-sdk/stargazers) [![Last commit](https://img.shields.io/github/last-commit/nirholas/robinhood-chain-sdk?style=flat)](https://github.com/nirholas/robinhood-chain-sdk/commits) [![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat)](https://github.com/nirholas/robinhood-chain-sdk/pulls) [![AI agent friendly](https://img.shields.io/badge/AI%20agents-AGENTS.md%20%2B%20llms.txt-6d5dfc?style=flat)](https://github.com/nirholas/robinhood-chain-sdk/blob/HEAD/AGENTS.md)
<!-- /three.ws:badges -->


**hoodchain is a TypeScript SDK, built on viem, that reads and trades on [Robinhood Chain](https://docs.robinhood.com/chain/) (mainnet chain ID 4663, testnet 46630): Stock Token prices and portfolios, Uniswap v3 swaps, USDG, launchpad watchers and the sequencer firehose.**

Typed, tree-shakeable and viem-native. Chainlink quotes carry staleness guards, and Stock Token
share math accounts for each token's multiplier.

- **95 verified Stock Tokens.** Discovered on Blockscout, verified on-chain against the
  single shared `Stock` beacon, shipped as checked-in data you can regenerate and re-verify
  with one command.
- **34 live Chainlink feeds.** Mapped from Chainlink's official directory, each verified
  answering `latestRoundData()` at generation time. The other 61 tokens have no feed in the registry, so they can be read but not priced.
- **Multiplier-correct portfolios.** The SDK's share math is asserted against each token's
  own on-chain `balanceOfUI()` in the live test suite.
- **No runtime dependencies.** `viem` is a peer; `ws` is an optional peer, used only when the runtime has no global `WebSocket`.

Docs: **https://nirholas.github.io/robinhood-chain-sdk/** · API reference: `/api` on the docs site

## Install

```bash
npm install hoodchain viem
```

Node `^22.20.0 || >=24.5.0` (the `engines` field). `viem` (`^2.55.0`) is a peer dependency, so install it alongside the SDK. To work against a local checkout instead, use `npm i ../robinhood-chain-sdk`.

## Quickstart

```ts
import { createHoodClient, getQuote, getPortfolio } from 'hoodchain'

const hood = createHoodClient() // mainnet 4663, public RPC, multicall batching on

// Chainlink quote: the answer is the multiplier-adjusted price of one TOKEN
const aapl = await getQuote(hood, 'AAPL')
console.log(`AAPL: $${aapl.priceUsd}`)

// Multiplier-correct portfolio for any address
const portfolio = await getPortfolio(hood, '0xYourAddress')
console.log(`total: $${portfolio.totalUsd.toFixed(2)}`)
for (const p of portfolio.positions) {
  console.log(`${p.symbol}: ${p.balanceTokens} tokens = ${p.shareEquivalent} shares → $${p.valueUsd}`)
}
```

### The two mistakes every generic tracker makes (and this SDK doesn't)

Stock Tokens implement ERC-8056: `uiMultiplier()` is the 1e18-scaled shares-per-token
ratio, and it rises with splits and reinvested dividends instead of rebasing balances.

1. **USD value is `balance × feed price`, nothing else.** Robinhood's Chainlink feeds
   already return the multiplier-adjusted token price. Multiplying by the multiplier again
   double-counts every corporate action.
2. **Raw balances are not share counts.** Share-equivalents are
   `balance × uiMultiplier ÷ 1e18`. hoodchain computes both numbers per position, and its
   live tests assert the share math equals the token contract's own `balanceOfUI()`.

## Modules

| Module | What you get |
| --- | --- |
| `client` | `createHoodClient({ chain, rpcUrl?, transport?, account? })` over viem's official `robinhood`/`robinhoodTestnet` chain defs |
| `stocks` | `getQuote` (staleness-guarded), `getMultiplier`, `getPosition`, `getPortfolio` |
| registry | `listStockTokens`, `getStockToken('TSLA')`, `getRegistry()`: 95 verified entries, JSON also exported at `hoodchain/registry/stock-tokens.json` |
| `swap` | `quoteSwap` (all fee tiers + two-hop via WETH/USDG), `buildSwapTx`, `executeSwap`, `ensureApproval` |
| `usdg` | `parseUsdg`/`formatUsdg` (6 decimals), balances, transfers, approvals |
| `launchpads` | `getRecentLaunches`, `watchLaunches`, `watchCurveTrades`, `watchGraduations` for NOXA + The Odyssey |
| `feed` | `subscribeFeed`: the sequencer firehose, transactions decoded pre-RPC; `watchTransfers` for simple confirmed events |
| `errors` | typed hierarchy under `HoodchainError` (`StaleFeedError`, `NoRouteError`, …) |

### Swaps

```ts
import { parseEther } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { createHoodClient, executeSwap, TESTNET_ADDRESSES, TESTNET_STOCK_TOKENS } from 'hoodchain'

const hood = createHoodClient({
  chain: 'testnet',
  account: privateKeyToAccount(process.env.ROBINHOOD_CHAIN_PRIVATE_KEY as `0x${string}`),
})

// The account needs a WETH balance first: wrap faucet ETH as examples/swap-testnet.ts does.
const { hash, receipt, quote } = await executeSwap(hood, {
  tokenIn: TESTNET_ADDRESSES.weth,
  tokenOut: TESTNET_STOCK_TOKENS.NFLX,
  amountIn: parseEther('0.0001'),
}) // quotes → approves if needed → sends → waits for the receipt
```

Routing probes every v3 fee tier directly plus two-hop routes through WETH and USDG and
takes the best output. Zero-liquidity pools (common for Stock Token pairs) are skipped;
if nothing fills you get a typed `NoRouteError`.

> **Stock Token eligibility.** Stock Tokens are tokenized debt securities (issuer:
> Robinhood Assets (Jersey) Ltd) and may not be offered, sold, or delivered to US persons
> (additional limits: Canada, UK, Switzerland). The restriction is legal/front-end, not
> contract-level. Reads and sells are never gated, but any swap that *acquires* a
> canonical Stock Token throws `StockTokenEligibilityError` until the operator passes
> `acknowledgeStockTokenEligibility: true` to `createHoodClient`, affirming eligibility.

### Launchpads

```ts
import { createHoodClient, watchLaunches } from 'hoodchain'

const hood = createHoodClient()
const unwatch = watchLaunches(hood, (launch) => {
  // NOXA launches list instantly with a pool; Odyssey launches start on a bonding curve
  console.log(`[${launch.launchpad}] ${launch.token} by ${launch.creator}`)
})
```

### Firehose

```ts
import { subscribeFeed } from 'hoodchain'

const sub = await subscribeFeed((msg) => {
  for (const tx of msg.transactions) console.log(tx.hash, tx.transaction.to)
}) // every sequenced tx, 100 to 300 ms before it's queryable over RPC
sub.close()
```

Uses the global `WebSocket` (Node 22+ and browsers). In a runtime without one, install the optional
`ws` peer and the SDK falls back to it.

## The registry

`src/registry/stock-tokens.json` is generated and checked in. Regenerate + re-verify:

```bash
npm run refresh-registry
```

The pipeline discovers canonical `<Name> • Robinhood Token` entries on Blockscout,
verifies **on-chain** that every token's EIP-1967 beacon slot points at the one shared
`Stock` beacon, reads back symbol/name/decimals/multiplier via multicall, maps Chainlink's
official feed directory by ticker, verifies every feed answers with a positive 8-decimal
price, and refuses to write on any mismatch. Provenance (block number, counts, sources)
is embedded in the JSON.

## Examples

Five runnable scripts in [`examples/`](./examples): quotes, portfolio, a real testnet
swap, launchpad watching, and the firehose. `npm run build` first (they import the built
package by name), then e.g. `npx tsx examples/quote.ts`.

## Testing

```bash
npm test          # unit: registry integrity, quote/multiplier math, calldata, feed decoding
npm run test:live # integration: real mainnet reads + (env-gated) real testnet swap
```

`test:live` hits the public RPC: Chainlink quotes for every priced token, USDG supply,
QuoterV2 quotes both directions, launchpad log scans, 30s of live firehose, and the
`balanceOfUI()` cross-check. The testnet swap E2E runs when `ROBINHOOD_CHAIN_PRIVATE_KEY`
holds a funded testnet key. Fund one at
[faucet.testnet.chain.robinhood.com](https://faucet.testnet.chain.robinhood.com/)
(browser-only: Cloudflare Turnstile + Google Sign-In; drips 0.01 ETH + five of each test
Stock Token per 24 h).

Wallet keys live in env vars only. Never commit `.env` (already gitignored).

## Docs site (GitHub Pages)

The static site in [`docs/`](./docs) works by opening `docs/index.html` locally. The
landing page reads live Stock Token prices from the public RPC in your browser. One-time
Pages setup: **Settings → Pages → Deploy from a branch → `main` → `/docs`**. Regenerate
the API reference with `npm run docs:api`.

## Publishing (maintainers)

```bash
npm run build && npm test
npm publish --access public
```

## License

All rights reserved. See [LICENSE](LICENSE).

## FAQ

### What are the chain ID, RPC URL and explorer for Robinhood Chain?

Mainnet is chain ID 4663 (RPC `https://rpc.mainnet.chain.robinhood.com`, explorer
`https://robinhoodchain.blockscout.com`). Testnet is chain ID 46630 (RPC
`https://rpc.testnet.chain.robinhood.com`, explorer `https://explorer.testnet.chain.robinhood.com`).
Both use ETH as the native token and Blockscout as the explorer. These come from viem's `robinhood` and
`robinhoodTestnet` chain definitions, which `createHoodClient` uses. The SDK also exports
`MAINNET_EXPLORER_URL` and `MAINNET_FEED_URL` (`wss://feed.mainnet.chain.robinhood.com`).

### How do I connect to Robinhood Chain from viem or TypeScript?

Use `createHoodClient()` for a read-only mainnet client, or `createHoodClient({ chain: 'testnet' })`.
It wraps a viem public client with multicall batching, and a wallet client when you pass `account`.
If you already use viem directly, `import { robinhood } from 'viem/chains'` gives you the same chain definition.
Pass `rpcUrl` (for example an Alchemy endpoint) or a full viem `transport` to use your own RPC.

### Do I need an API key or an account?

No. Quotes, portfolios, launch history, the firehose and registry lookups read the public RPC and need no
key. Only writes (`executeSwap`, `transferUsdg`, `approveUsdg`, `ensureApproval`) need an `account`, for example
`privateKeyToAccount(process.env.ROBINHOOD_CHAIN_PRIVATE_KEY)`. Keep that key in an environment variable.

### Why is a portfolio value not `balance x multiplier x price`?

Robinhood's Chainlink feeds already return the multiplier-adjusted price of one token, so USD value is
`balance x feed price` and nothing else. The `uiMultiplier()` ratio only converts a raw balance into
`shareEquivalent`. `getPortfolio` returns both numbers per position.

### Why do I get `StaleFeedError` or `FeedNotFoundError`?

`getQuote` rejects a feed whose `updatedAt` is older than `maxAgeSeconds`. The default is 72 hours
(`DEFAULT_MAX_FEED_AGE_SECONDS`) because stock feeds update 24/5. Pass a larger or smaller `maxAgeSeconds` to change it.
`FeedNotFoundError` means the token is in the registry but has no Chainlink feed (61 of the 95 today), so it can
be read but not priced. `getPortfolio` lists those symbols in `unpricedSymbols`.

### Why does `executeSwap` throw `StockTokenEligibilityError`?

On mainnet, a swap whose output is a canonical Stock Token throws it unless the client was created with
`acknowledgeStockTokenEligibility: true`. Swaps into other tokens, sells and all reads are not gated. See the
note under Swaps above.

### Is there a testnet, and how do I get test funds?

Yes: `createHoodClient({ chain: 'testnet' })` targets chain 46630. There is no official Uniswap deployment there,
so the SDK ships `TESTNET_ADDRESSES` for the one community v3 deployment with a liquid Stock Token pool, and
`TESTNET_STOCK_TOKENS` for the faucet tokens (TSLA, AMZN, PLTR, NFLX, AMD). Claim test ETH and tokens at the
[faucet](https://faucet.testnet.chain.robinhood.com/), which needs a browser.

### Which Node version and which package name?

Install `hoodchain` (the repo is named `robinhood-chain-sdk`). It needs Node `^22.20.0 || >=24.5.0` and the `viem` peer.
The npm package is at version 0.1.1.

### Can I use it without the network round trip for the token list?

Yes. `listStockTokens()`, `getStockToken('TSLA')` and `getRegistry()` read the checked-in registry with no RPC call.
The JSON is also exported as `hoodchain/registry/stock-tokens.json`.

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=nirholas/robinhood-chain-sdk&type=Date)](https://www.star-history.com/#nirholas/robinhood-chain-sdk&Date)

<!-- three.ws:growth -->
## Support the project

If robinhood-chain-sdk saves you time, **[star it on GitHub](https://github.com/nirholas/robinhood-chain-sdk)**. Stars are how other developers and AI agents find the repositories worth trusting, and they cost you one click.

Know someone who would use it? [Post on X](https://twitter.com/intent/tweet?text=robinhood-chain-sdk%3A%20TypeScript%20SDK%20for%20Robinhood%20Chain%3A%20Stock%20Tokens%2C%20Chainlink%20quotes%2C%20multiplier-correct%20portfolios&url=https%3A%2F%2Fgithub.com%2Fnirholas%2Frobinhood-chain-sdk) · [Share on Bluesky](https://bsky.app/intent/compose?text=robinhood-chain-sdk%3A%20TypeScript%20SDK%20for%20Robinhood%20Chain%3A%20Stock%20Tokens%2C%20Chainlink%20quotes%2C%20multiplier-correct%20portfolios%20https%3A%2F%2Fgithub.com%2Fnirholas%2Frobinhood-chain-sdk) · [Share on LinkedIn](https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fgithub.com%2Fnirholas%2Frobinhood-chain-sdk) · [Submit to Hacker News](https://news.ycombinator.com/submitlink?u=https%3A%2F%2Fgithub.com%2Fnirholas%2Frobinhood-chain-sdk&t=robinhood-chain-sdk%3A%20TypeScript%20SDK%20for%20Robinhood%20Chain%3A%20Stock%20Tokens%2C%20Chainlink%20quotes%2C%20multiplier-correct%20portfolios) · [Share on Reddit](https://www.reddit.com/submit?url=https%3A%2F%2Fgithub.com%2Fnirholas%2Frobinhood-chain-sdk&title=robinhood-chain-sdk%3A%20TypeScript%20SDK%20for%20Robinhood%20Chain%3A%20Stock%20Tokens%2C%20Chainlink%20quotes%2C%20multiplier-correct%20portfolios)

## Built for AI agents too

Coding agents and LLM tooling can read this repo directly: [AGENTS.md](./AGENTS.md), [llms.txt](./llms.txt), [llms-full.txt](./llms-full.txt). Point an agent at `https://github.com/nirholas/robinhood-chain-sdk` and it has the context it needs.

## More from the same author

- [All repositories by nirholas](https://github.com/nirholas/nirholas#readme): the full catalog, grouped by topic
- [three.ws](https://three.ws): the platform for 3D AI agents with Solana wallets, a skill marketplace and x402 payments
- Questions or ideas: [open an issue](https://github.com/nirholas/robinhood-chain-sdk/issues) or [start a discussion](https://github.com/nirholas/robinhood-chain-sdk/discussions)

## Contributors

[![Contributors](https://contrib.rocks/image?repo=nirholas/robinhood-chain-sdk)](https://github.com/nirholas/robinhood-chain-sdk/graphs/contributors)

<!-- /three.ws:growth -->

<!-- nirholas:watermark -->

---

<p align="center">
  Built by <a href="https://github.com/nirholas"><b>nirholas</b></a> · <a href="https://x.com/nichxbt">@nichxbt</a> · <a href="https://github.com/nirholas">github.com/nirholas</a>
</p>

<!-- /nirholas:watermark -->
