# Setup and deployment

## Use the app

1. Open https://usespendguard.xyz and connect a Stellar wallet set to Testnet. Albedo needs no install.
2. Pick limits and create your vault. If your wallet is new, the app gets free test XLM for fees first.
3. Add test USDC inside the app and send a payment.

## Run the app locally

You need Node 22 or newer and pnpm. There is no `.env`. The contract addresses are in [apps/web/src/config/deployment.gen.json](../apps/web/src/config/deployment.gen.json).

```sh
git clone https://github.com/Timi16/spendguard.git
cd spendguard
pnpm install
pnpm dev            # http://localhost:5173
```

## Build and test

Contracts need Rust 1.84 or newer, `rustup target add wasm32v1-none`, and Stellar CLI 30.

```sh
make check          # format, clippy, build and all contract tests
pnpm -C apps/web test
pnpm -C apps/web lint
pnpm test:e2e       # against live Testnet
pnpm -C apps/web build
```

## Current deployment

| | |
|---|---|
| Network | Stellar Testnet, `Test SDF Network ; September 2015` |
| RPC | https://soroban-testnet.stellar.org |
| Factory | `CAAV34GXRIMDYUGDRC5XEOPE4TESGCXU2OLDOIDLFEE2KGO52VWPUKBX` |
| Factory code (SHA-256) | `c4834ba1fc669fc6c4144e2b6748b6ca987b3ac0922bc9c0c4315afcab507f8c` |
| Vault code (SHA-256) | `fa8dc0630d7cbbd524dca258d655c83a90801f2e83b68bd516e79102ae44f720` |
| USDC asset | `USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` (Circle) |
| USDC contract | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Deployed | 27 November 2026, ledger 5951649 |
| Tools | soroban-sdk 30.0.0, Stellar CLI 30.0.1 |

`make build` on this repository gives the two code hashes above, so the deployed code can be checked against the source.

## Deploy your own

```sh
scripts/deploy.sh   # builds, uploads the vault code, deploys the factory, writes deployments/testnet.json
pnpm gen            # copies the addresses and contract interface into the app
```

The script uses a Stellar CLI identity named `spendguard-deployer` and creates and funds it if it is missing. The deployer has no power over the factory or any vault afterwards.

Deploy the site from `apps/web` with `pnpm build` and the output folder `dist`. [vercel.json](../apps/web/vercel.json) holds the routes and security headers.

## Use the contract without the app

```sh
stellar contract invoke --network testnet --source-account me --id CAAV34GXRIMDYUGDRC5XEOPE4TESGCXU2OLDOIDLFEE2KGO52VWPUKBX \
  -- create_wallet --owner me --tx_limit 500000000 --daily_limit 2000000000 --restrict false --recipients '[]' --delay_secs 86400

stellar contract invoke --network testnet --source-account me --id <vault> -- transfer --to <address> --amount 300000000
stellar contract invoke --network testnet --source-account me --id <vault> -- get_state
```

## Testnet resets

Stellar Testnet resets on 16 December 2026 and removes every contract and transaction. Deploy again, run `pnpm gen`, and push. Links in EVIDENCE.md stop working after a reset, so the raw record, screenshots and video are kept in the repository.
