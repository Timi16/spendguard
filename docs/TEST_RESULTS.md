# Test results

Run on 29 November 2026. Full output is in [evidence/test-results](../evidence/test-results).

| Suite | Result | Command | Output |
|---|---|---|---|
| Contracts | 88 passed, 0 failed (77 vault, 11 factory) | `make check` | [contracts.txt](../evidence/test-results/contracts.txt) |
| App | 85 passed, 0 failed | `pnpm -C apps/web test` | [web.txt](../evidence/test-results/web.txt) |
| App code against live Testnet | 13 passed, 0 failed | `pnpm test:e2e` | [testnet-e2e.txt](../evidence/test-results/testnet-e2e.txt) |

`make check` also runs formatting and clippy with warnings as errors, and both are clean. So are the app's type-check and lint.

## Contract tests

| File | What it covers | Tests |
|---|---|---|
| `auth` | Only the owner, for exactly this call | 7 |
| `bypass` | No way around the rules | 5 |
| `daily` | Daily limit and UTC day reset | 9 |
| `delay` | Loosening waits, tightening is instant, cancelling | 17 |
| `events` | What each event says | 4 |
| `init` | Creation and its limits | 13 |
| `limits` | Per-payment limit, amounts, balance | 9 |
| `props` | Property tests with random inputs | 4 |
| `recipients` | Approved recipients | 8 |
| `vectors` | The 37 policy cases shared with the app | 1 |
| factory | One vault per owner, nothing without their authorization | 11 |

## Deployed code

`make build` gives the same SHA-256 hashes as the deployed contracts:

| Contract | SHA-256 |
|---|---|
| Vault | `fa8dc0630d7cbbd524dca258d655c83a90801f2e83b68bd516e79102ae44f720` |
| Factory | `c4834ba1fc669fc6c4144e2b6748b6ca987b3ac0922bc9c0c4315afcab507f8c` |

The evidence run compares the code the vault actually runs with the first hash.

## A note on the Testnet suite

It depends on public Testnet. On 29 November one run failed 2 of 13 because the network and the test machine were slow: the test vault's one-minute wait ended before the test cancelled the change. The test vault now waits 150 seconds, and the run recorded here passed.
