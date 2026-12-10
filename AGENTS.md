# AGENTS.md

Operating notes for AI coding agents working in this repository. Everything here comes from the files in the tree, so trust it over guesses and update it when the facts change.

## What this repository is

hoodchain is a TypeScript SDK, built on viem, for Robinhood Chain (mainnet chain ID 4663, testnet 46630). It is published on npm as `hoodchain` (this repo is `robinhood-chain-sdk`). Peer dependency: `viem` (`ws` is an optional peer used only when the runtime has no global `WebSocket`).

- Docs site: https://nirholas.github.io/robinhood-chain-sdk/ (static files in `docs/`, served by GitHub Pages from `main` and `/docs`)
- License: proprietary, see `LICENSE`

## Layout

- `src/client.ts`: `createHoodClient` (mainnet or testnet, viem public and wallet clients).
- `src/addresses.ts`: mainnet and testnet contract addresses, testnet Stock Tokens, feed and explorer URLs, decimals.
- `src/registry/`: `stock-tokens.json` (generated, checked in) and its lookup helpers.
- `src/stocks.ts`: `getQuote`, `getMultiplier`, `getPosition`, `getPortfolio`.
- `src/swap.ts`: Uniswap v3 `quoteSwap`, `buildSwapTx`, `executeSwap`, `ensureApproval`.
- `src/usdg.ts`, `src/launchpads.ts`, `src/feed.ts`, `src/errors.ts`, `src/abis.ts`: USDG helpers, NOXA and The Odyssey watchers, the sequencer firehose, the `HoodchainError` hierarchy, ABIs.
- `src/index.ts`: the public export list. A new public function must be exported here.
- `scripts/refresh-registry.mjs`: regenerates `src/registry/stock-tokens.json` from Blockscout, the chain and Chainlink's feed directory. `scripts/copy-registry.mjs` copies it into `dist/` on build.
- `tests/unit/`: offline tests. `tests/live/`: tests that hit the public RPC (`mainnet.test.ts`) or need a funded testnet key (`testnet-swap.test.ts`).
- `examples/`: five runnable scripts that import the built package by name.
- `plugins/hoodchain/`, `.claude-plugin/`: the Claude Code plugin packaging.

## Commands

| Task | Command |
|---|---|
| install | `npm install` |
| build (tsup, then copy registry) | `npm run build` |
| unit tests | `npm test` |
| live tests (public RPC) | `npm run test:live` |
| typecheck | `npm run typecheck` |
| regenerate the registry | `npm run refresh-registry` |
| API reference | `npm run docs:api` |

Node must satisfy `^22.20.0 || >=24.5.0` (`engines`).

## Rules

- Never hand-edit `src/registry/stock-tokens.json`; rerun `npm run refresh-registry`, which verifies every entry on-chain and refuses to write on a mismatch.
- USD value is `balance x feed price`. The Chainlink feeds are already multiplier-adjusted, so never multiply by `uiMultiplier()` again; the multiplier only produces `shareEquivalent`.
- Keys come from environment variables (`ROBINHOOD_CHAIN_PRIVATE_KEY`); never commit them. `.env` is gitignored.
- Keep `README.md` accurate in the same commit as any change to behavior, commands or exports.
- TypeScript is strict; do not loosen `tsconfig.json` to silence an error.

## Where to raise things

- Bugs and feature requests: https://github.com/nirholas/robinhood-chain-sdk/issues
- Security issues: private report at https://github.com/nirholas/robinhood-chain-sdk/security/advisories/new
