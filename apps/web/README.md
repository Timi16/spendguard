# SpendGuard web app

React, Vite and TypeScript. No server, no database and no `.env`: it reads the vault contract and its events from Stellar RPC.

```sh
pnpm dev         # http://localhost:5173
pnpm test        # unit tests
pnpm e2e         # chain code against live Testnet
pnpm lint
pnpm build
pnpm gen         # copy deployments/testnet.json into the app
```

| Folder | What is in it |
|---|---|
| `src/lib` | Amounts, rules, errors, transactions and history. No React |
| `src/hooks` | Reading the chain and running transactions from React |
| `src/wallet` | Connecting a wallet |
| `src/art` | The illustrations, the guard and their motion |
| `src/components` | The sidebar, money panels and lists |
| `src/landing` | The landing page's playable demo |
| `src/pages` | One file per screen |

Every write goes through `src/lib/tx.ts`: simulate, sign, send, then wait for the ledger. Success is shown only after the ledger confirms it, and an unknown outcome is never shown as a failure.
