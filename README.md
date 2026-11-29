# SpendGuard

The wallet that knows when to say no.

SpendGuard is a smart wallet for USDC on Stellar Testnet. You set your limits once. Every payment has to pass them, even one made with a stolen key, because the rules are checked by a contract and not by this website.

Live app: https://usespendguard.xyz

## The rules

| Rule | What it does |
|---|---|
| Per payment | Nothing bigger than this leaves the vault |
| Per day | A total for each UTC calendar day. It resets at 00:00 UTC |
| Who you pay | Optional. Payments only go to people on your list |
| Wait to loosen | Tightening a rule is instant. Loosening one waits out a delay (1 minute to 7 days) that is fixed when the vault is created, and can be cancelled before then |

`transfer` is the only way USDC leaves a vault. It needs the owner's signature and checks every rule. If any rule fails, the whole transaction is undone.

## What it can't do

- It can't recover a stolen key or send alerts.
- A thief could spend one day's limit just before midnight UTC and another just after.
- It runs on Testnet, has no real money in it, and has not had an outside audit.

## Proof

| | |
|---|---|
| Every requirement with its transactions | [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Demo video and screenshots | [docs/evidence](docs/evidence) |
| Test results | [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md) |
| Limits, daily calculation, UTC reset, recipients | [docs/POLICIES.md](docs/POLICIES.md) |
| Architecture and authorization | [docs/AUTHORIZATION.md](docs/AUTHORIZATION.md) |
| Setup and deployment | [docs/SETUP.md](docs/SETUP.md) |

## How it is built

| Part | Where |
|---|---|
| Vault contract (Soroban, Rust) | [contracts/wallet](contracts/wallet) |
| Factory: one vault per owner, at an address that follows from the owner | [contracts/factory](contracts/factory) |
| Web app (React, Vite) | [apps/web](apps/web) |
| Policy cases shared by the Rust and TypeScript tests | [packages/test-vectors](packages/test-vectors) |
| Design and architecture plans | [docs](docs) |

There is no server and no database. The app reads the contract and its events straight from Stellar RPC.

## Run it

You need Node 22 or newer and pnpm. The app talks to the contracts already deployed on Testnet, so nothing else is required and there is no `.env`.

```sh
pnpm install
pnpm dev
```

## Contracts

You need Rust 1.84 or newer with the `wasm32v1-none` target, and Stellar CLI 30.

```sh
make build            # stellar contract build
make check            # format, clippy and all contract tests
scripts/deploy.sh     # deploy to Testnet and record it in deployments/testnet.json
pnpm gen              # copy the deployment into the app
```

Current Testnet deployment ([deployments/testnet.json](deployments/testnet.json)):

| | Address |
|---|---|
| Factory | [`CAAV34GXRIMDYUGDRC5XEOPE4TESGCXU2OLDOIDLFEE2KGO52VWPUKBX`](https://stellar.expert/explorer/testnet/contract/CAAV34GXRIMDYUGDRC5XEOPE4TESGCXU2OLDOIDLFEE2KGO52VWPUKBX) |
| USDC (Circle, Testnet) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |

Stellar Testnet resets on 16 December 2026. After that, deploy again and run `pnpm gen`.

## Tests

| What | Command |
|---|---|
| Contracts (88 tests, including property tests) | `make test` |
| Web app | `pnpm -C apps/web test` |
| The app's chain code against live Testnet | `pnpm test:e2e` |

## Wallets

Varial (formerly Freighter), xBull, Albedo, Hana and Rabet, among others. Albedo runs in the browser with nothing to install. MetaMask's Stellar support is mainnet-only and LOBSTR ignores the network it is asked to sign for, so neither is offered. Whatever the wallet, the app refuses to send anything that was signed for mainnet.
