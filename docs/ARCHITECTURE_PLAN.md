# SpendGuard — Architecture Plan

> Status: planning draft · 2026-11-27 · companion to [DESIGN_PLAN.md](DESIGN_PLAN.md)

This plan covers the contracts, the authorization model, policy semantics, the web app, history, deployment, testing, the schedule, and a critique of the plan at the end.

---

## 0. Facts this plan depends on (checked 2026-11-27)

| Fact | Value | Source |
|---|---|---|
| Testnet USDC (classic asset) | `USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` | Circle docs, USDC contract addresses |
| Testnet USDC SAC (Soroban contract) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` | Stellar docs, CCTP page |
| USDC precision on Stellar | 7 decimals → `1 USDC = 10_000_000` base units (`i128`) | Stellar asset model |
| Constructors | `__constructor` runs once at creation, atomically with deploy (CAP-58, Protocol 22+) | CAP-0058 |
| Factory deploy | `env.deployer().with_current_contract(salt)` then `.deploy_v2(wasm_hash, args)` (SDK 22) or `.deploy_contract(ContractExecutable::Wasm(hash), args)` (newer SDKs), giving a deterministic address. Check against the pinned SDK version. | soroban-sdk docs, Stellar deployer example |
| RPC event retention | default 120,960 ledgers ≈ **7 days** | Stellar RPC `getEvents` docs |
| **Testnet reset** | **2026-12-16, 17:00 UTC**. It wipes all contracts, balances and history | Stellar networks docs |
| Testnet funding | Stellar Lab can fund an account **or a contract ID** with XLM/USDC | lab.stellar.org/account/fund |
| Prior art | OpenZeppelin `stellar-accounts` has a `spending_limit` policy, but it uses a **rolling** ledger window, not a UTC calendar day | OZ docs |

**Decided: the submission is before the 16 Dec reset.** Everything is deployed, demonstrated and recorded on the current testnet, and the evidence is archived in the repo because the chain copy disappears at 17:00 UTC on 16 Dec. See §11 and §13.

**Realignment (2026-11-27).** Four weaknesses of the first draft were reworked against common practice. The changes are in the sections named here:

| Weakness in the first draft | What changed | Section |
|---|---|---|
| Limits don't stop a stolen key | The delay on loosening policy is now part of the MVP: tighten instantly, loosen after a delay, cancel any time | §8 |
| No upgrade function | The contract stays immutable (that is the practice for a contract whose promise is "no bypass"). A fixed-time migration path through the policy itself replaces the need for one | §8.4 |
| History from three sources | On-chain events are the one canonical source. The browser journal is only a cache for things that can never be events, and its statuses are always re-checked on-chain. Raw evidence is archived in the repo | §7 |
| Staged on-chain rejections | The argument-swap technique is removed. Rejections now come from ordinary transactions that fail because state changed before they executed | §9.4 |

---

## 1. System overview

```
 ┌──────────────────────────── Browser ────────────────────────────┐
 │  SpendGuard web app (Vite + React + TS)                          │
 │   ├─ Wallet layer: Stellar Wallets Kit (Freighter, xBull, …)     │
 │   ├─ Chain layer: @stellar/stellar-sdk rpc.Server + TS bindings  │
 │   ├─ Tx pipeline: build → simulate → sign → send → poll → verify │
 │   └─ Local journal (localStorage): submitted + blocked attempts  │
 └──────────────┬──────────────────────────────┬────────────────────┘
                │ JSON-RPC                      │ signTransaction
                ▼                               ▼
        Stellar RPC (testnet)            User's wallet (G… signer)
                │
                ▼
 ┌──────────────────────── Soroban (testnet) ───────────────────────┐
 │  SpendGuardFactory  ── deploy_v2 ──►  SpendGuardWallet (one per   │
 │   • pinned USDC SAC                    owner, holds USDC)         │
 │   • wallet wasm hash                   • policy engine            │
 │   • owner → wallet registry            • only outflow: transfer() │
 │                                              │                    │
 │                                              ▼                    │
 │                                   USDC SAC  CBIELTK6…DAMA         │
 └──────────────────────────────────────────────────────────────────┘
```

There is no backend in the MVP; everything is either on-chain or in the browser. §7 covers what that costs.

---

## 2. The key decision: what kind of "smart wallet"?

There are three real options:

| | **A. Policy vault** (recommended) | B. Custom account (`__check_auth`) | C. OpenZeppelin smart account + custom policy |
|---|---|---|---|
| What it is | A contract that holds USDC. Its only outflow is `transfer(to, amount)`, which requires owner auth and runs every policy. | The contract *is* an account. Any `usdc.transfer(from=wallet, …)` from anywhere triggers `__check_auth`, which inspects the auth contexts and enforces policy. | OZ framework: context rules + signers + policy contracts. We write a "UTC-day spending limit" policy. |
| Bypass surface | **Small and listable**: we export ~10 functions and can check each one (§5.6). | Large: we must reject *every* other context (`approve`, `burn`, other tokens, calls to other contracts…). Missing one, such as `approve` followed by `transfer_from`, means funds are drained. | Medium. The OZ audit itself found a spending-limit policy issue with the Default rule counting other tokens. Composition is subtle. |
| Signing UX | Ordinary transaction; owner is the tx source. Freighter `signTransaction` just works. | The owner must sign Soroban **auth entries** for the contract account. Wallet support for `signAuthEntry` is uneven. | Needs OZ's smart-account-kit and an auth-digest scheme that has changed between versions (v0.7 → v0.8). |
| Works with other dApps | No (funds leave only via `transfer`) | Yes | Yes |
| Build and test effort | **Low** | High | Medium–high, plus a dependency on a fast-moving library |
| Fit to spec | Meets every bullet: USDC-only, transfers-only, on-chain enforcement, no bypass. | Over-delivers. | Over-delivers, but its rolling window doesn't match the UTC-day spec. |

**Decision: A, the policy vault.**
**Why:** the spec asks for USDC transfers with policies that "must not be bypassed through another contract-interaction path". With option A, *proving* no bypass is a short, complete list of exported functions plus one host guarantee (§5.6). With B, proving it means reasoning about every possible auth context. Under time pressure that is where bugs hide. A also gives the simplest signing path with Freighter, which is what reviewers will use.
**Upgrade path:** the policy engine is written as a pure module (`policy.rs`) that does not depend on how auth works. A v2 can wrap it in `__check_auth` (option B) without rewriting the rules.

---

## 3. Repository layout

```
spendguard/
├─ contracts/
│  ├─ wallet/                 # SpendGuardWallet
│  │  ├─ src/lib.rs           # contract entrypoints (thin)
│  │  ├─ src/policy.rs        # PURE policy evaluation (no Env side effects)
│  │  ├─ src/storage.rs       # keys, getters/setters, TTL bumps
│  │  ├─ src/errors.rs        # #[contracterror] enum
│  │  ├─ src/events.rs        # event helpers
│  │  └─ src/test/            # unit + integration tests, snapshots
│  └─ factory/                # SpendGuardFactory
├─ packages/
│  ├─ bindings-wallet/        # `stellar contract bindings typescript` output
│  ├─ bindings-factory/
│  └─ test-vectors/           # policy-vectors.json shared by Rust + TS tests
├─ apps/web/                  # Vite + React app
├─ scripts/
│  ├─ deploy.sh               # build, upload, deploy factory → deployments/testnet.json
│  ├─ seed-demo.ts            # create demo vault, fund, set policies
│  ├─ demo-run.ts             # produces verifiable success + on-chain-failure hashes
│  └─ utc-boundary.ts         # transfers either side of 00:00 UTC (live proof)
├─ deployments/testnet.json   # contract IDs, wasm hashes, ledger, date, network
├─ docs/                      # this plan + final docs (§12)
└─ .github/workflows/ci.yml
```

Tooling: Rust stable + `wasm32v1-none` target, `stellar` CLI (latest), the latest `soroban-sdk` that supports the current testnet protocol (pin the exact version during Phase 0), Node 20+, pnpm.

---

## 4. Contracts

### 4.1 SpendGuardFactory

**Why a factory:** the spec asks for "Initialize *or access* their SpendGuard wallet". A factory gives (1) a **registry**, so the app can find a user's vault from their signer address with no backend, (2) a **pinned USDC address**, so nobody can create a "SpendGuard" pointing at a fake token, and (3) **deterministic addresses**.

```rust
// constructor
fn __constructor(env, usdc: Address, wallet_wasm_hash: BytesN<32>)

// owner must sign; salt = sha256(owner.to_xdr()) → one vault per owner (MVP)
fn create_wallet(env, owner: Address, tx_limit: i128, daily_limit: i128,
                 restrict: bool, recipients: Vec<Address>,
                 delay_secs: u64) -> Result<Address, FactoryError>   // MIN_DELAY ≤ delay_secs ≤ MAX_DELAY

fn wallet_of(env, owner: Address) -> Option<Address>
fn usdc(env) -> Address
fn wallet_wasm_hash(env) -> BytesN<32>
```

- `owner.require_auth()` in `create_wallet` is required. Without it, an attacker could deploy a vault for *your* address at *your* deterministic salt with bad settings and squat on it.
- A duplicate `create_wallet` fails (`WalletExists`). Deploying to an existing address would also fail at the host level.
- The factory stores `owner → wallet` in persistent storage and emits `("sg_factory","created", owner) → wallet`.

### 4.2 SpendGuardWallet: storage

| Key | Storage | Type | Notes |
|---|---|---|---|
| `Config` | instance | `{ owner, token, tx_limit, daily_limit, restrict, delay_secs }` | read on every call; `owner`, `token` and `delay_secs` never change |
| `Daily` | persistent | `{ day: u64, spent: i128 }` | one entry; reset lazily |
| `Recipients` | persistent | `Vec<Address>` (max **20**) | small cap means O(n) contains is cheap |
| `PendingLimits` | persistent | `Option<{ tx_limit, daily_limit, effective_at }>` | one slot; a new request replaces it and restarts the clock (§8) |
| `PendingUnrestrict` | persistent | `Option<{ effective_at }>` | one slot |
| `PendingRecipients` | persistent | `Vec<(Address, effective_at)>` (max **5**) | additions waiting out the delay |

TTL: every mutating call extends instance and persistent TTLs. There is also a public `bump()` that anyone can call; it is harmless and keeps a demo vault alive. The deploy script extends TTLs to the network maximum.

### 4.3 SpendGuardWallet: interface

```rust
// creation (only via factory or direct deploy; host guarantees exactly once)
fn __constructor(env, owner: Address, token: Address,
                 tx_limit: i128, daily_limit: i128,
                 restrict: bool, recipients: Vec<Address>,
                 delay_secs: u64)                            // validates, panics → deploy rolls back

// the ONLY function that moves funds
fn transfer(env, to: Address, amount: i128) -> Result<(), Error>

// owner-only policy management — tightening applies now, loosening is queued (§8)
fn set_limits(env, tx_limit: i128, daily_limit: i128) -> Result<(), Error>   // lowered fields now, raised fields queued
fn set_restriction(env, enabled: bool) -> Result<(), Error>                  // true: now · false: queued
fn add_recipient(env, addr: Address) -> Result<(), Error>                    // queued
fn remove_recipient(env, addr: Address) -> Result<(), Error>                 // now (also drops it from the queue)
fn cancel_pending(env, kind: PendingKind) -> Result<(), Error>               // now; Limits | Unrestrict | Recipient(addr)

// views (free via simulation)
fn get_state(env) -> WalletState   // effective config + balance + spent_today + remaining + day + resets_at
                                   // + recipients + every pending change with its effective_at
fn remaining_today(env) -> i128
fn is_approved(env, addr: Address) -> bool
fn version(env) -> u32
fn bump(env)
```

`get_state` returns everything in **one** simulation call, so the app does one RPC round trip per refresh.

Deliberately **not** included, with the reason:
- `initialize()`: replaced by the constructor. With no init function there is nothing to front-run and nothing to call twice.
- `withdraw()`, `approve()`, a generic `execute(contract, fn, args)`: each would be a policy bypass.
- `upgrade()`: whoever controls it can swap the code for "send everything to me". That is the ultimate bypass. A bug fix therefore means a new vault version and a migration, which §8.4 makes a fixed-time procedure.
- `set_owner()`: out of MVP scope. Key rotation is listed as v2.

### 4.4 Why `__constructor` instead of `initialize`
The spec says "prevent unauthorized or duplicate initialization". With a constructor, both properties come from the host, not our code: the constructor runs **only** at creation, in the **same** transaction, and can never be invoked again (CAP-58). The classic `initialize` + "already initialized" flag pattern is open to front-running between the deploy and init transactions. That is the attack Stellar's Protocol 22 announcement says constructors prevent.

---

## 5. Policy engine

### 5.1 Units
All amounts are `i128` base units with 7 decimals. `30 USDC = 300_000_000`. The contract never sees decimals. The web app parses user input **as a string** into a bigint (no floats, at most 7 fractional digits) and formats back the same way. Tests cover `0.0000001` (1 unit), `50`, `50.0000001`, and the maximum i128 values.

### 5.2 UTC calendar day
```
day(t)       = t / 86_400              // t = env.ledger().timestamp(), Unix seconds (UTC, no leap seconds)
resets_at(t) = (day(t) + 1) * 86_400
```
- The stored `Daily { day, spent }` is reset **lazily**: when `stored.day != day(now)`, treat `spent = 0`. There are no cron jobs and nothing to keep in sync.
- Views compute `remaining` with the same lazy rule but **don't write**, so reading never changes state.
- **Why calendar day and not rolling:** the spec requires it, and it is easier to explain ("resets at midnight UTC"). The cost: someone can spend the full limit at 23:59 and again at 00:00. That is documented as expected behaviour, not a bug.
- Ledger timestamps come from validator consensus close time and advance roughly every 5 s. A payment submitted at 23:59:58 can land in a ledger stamped 00:00:03 and count toward the *new* day. The UI copy says "resets at about 00:00 UTC". Tests pin both sides with `env.ledger().set_timestamp()`.

### 5.3 Evaluation (pure function in `policy.rs`)

```rust
pub fn evaluate(cfg: &Config, daily: &Daily, now: u64, to: &Address, self_addr: &Address,
                amount: i128, balance: i128, approved: impl Fn(&Address) -> bool)
    -> Result<Daily /* new state */, Error>
```

Checks run in a **fixed, documented order**; the first failure is returned:

1. `amount <= 0` → `InvalidAmount`
2. `to == self_addr` → `SelfTransfer`
3. `amount > cfg.tx_limit` → `ExceedsTxLimit` (equal is allowed)
4. `spent_today.checked_add(amount)` overflow → `Overflow`; `> cfg.daily_limit` → `ExceedsDailyLimit`
5. `cfg.restrict && !approved(to)` → `RecipientNotApproved`
6. `amount > balance` → `InsufficientBalance` (a clean error instead of a SAC trap)

Owner auth (`cfg.owner.require_auth()`) runs **before** `evaluate`, in `transfer`.

### 5.4 `transfer` flow (checks → effects → interaction)

```
require_auth(owner)
resolve(now)                        // apply any pending change whose delay has passed (§8.2)
load cfg, daily, balance
new_daily = evaluate(...)?          // pure
write Daily(new_daily)              // effect
usdc.transfer(self → to, amount)    // interaction
emit ("sg","transfer", to) → (amount, new_daily.day, new_daily.spent)
extend TTLs
```

**Failed transactions never count as spending:** Soroban transactions are atomic. If anything after the `Daily` write traps (for example a SAC error), the whole transaction reverts, including the write. A test forces a trap after the write and asserts `spent` is unchanged.

### 5.5 Errors (`#[contracterror]`, stable codes; the UI maps them, see design §8)

| Code | Name | Raised by |
|---|---|---|
| 1 | `InvalidAmount` | transfer |
| 2 | `ExceedsTxLimit` | transfer |
| 3 | `ExceedsDailyLimit` | transfer |
| 4 | `RecipientNotApproved` | transfer |
| 5 | `InsufficientBalance` | transfer |
| 6 | `SelfTransfer` | transfer |
| 7 | `InvalidLimits` | constructor, set_limits (≤ 0, or tx > daily) |
| 8 | `RecipientExists` | add_recipient, constructor (duplicates) |
| 9 | `RecipientNotFound` | remove_recipient |
| 10 | `RecipientListFull` | add_recipient, constructor (> 20) |
| 11 | `Overflow` | transfer |
| 12 | `PendingListFull` | add_recipient (> 5 waiting) |
| 13 | `NothingPending` | cancel_pending |
| 14 | `InvalidDelay` | constructor (outside the factory's allowed range) |

Unauthorized calls fail with the **host's** auth error (`Error(Auth, InvalidAction)`), not a contract code. The UI maps that separately.

Policy-update semantics:
- `set_limits` requires `0 < tx_limit ≤ daily_limit` for the requested target. Lowering the daily limit below today's spend is allowed; `remaining` saturates at 0.
- `set_restriction(true)` with an empty list is allowed. It blocks every payment until a recipient is active.
- Whether a change applies now or is queued is defined in §8.
- Every setter emits an event that carries everything history needs: `("sg","limits") → (tx, daily, effective_at)`, `("sg","restrict") → (enabled, effective_at)`, `("sg","rcpt_add", addr) → effective_at`, `("sg","rcpt_rm", addr)`, `("sg","cancel") → kind`. For a change that applies now, `effective_at` equals the ledger time.

### 5.6 Proof of no bypass (goes into AUTHORIZATION.md)

The USDC in the vault can move only if `usdc.transfer(from = vault, …)` (or `transfer_from` / `burn` with `from = vault`) gets **the vault's** authorization. The vault is a regular contract, not a custom account: it has **no** `__check_auth`. The Soroban host therefore grants the vault's authorization **only** when the vault itself makes the call. So the vault's own code is the only path, and the full list of its exported functions is:

| Function | Can it make the vault call the token? | Guard |
|---|---|---|
| `__constructor` | No | host: runs once at creation |
| `transfer` | **Yes**: `usdc.transfer(self → to)` | owner auth + full `evaluate` |
| `set_limits`, `set_restriction`, `add_recipient`, `remove_recipient`, `cancel_pending` | No | owner auth + validation; loosening waits out the delay |
| `get_state`, `remaining_today`, `is_approved`, `version`, `bump` | No | read-only / TTL only |

There is no `approve`, so `transfer_from` has no allowance to use. There is no upgrade, so the code can't change. There is no generic execute, so the vault can't be made to call anything else.
**Outside our control (documented):** the USDC issuer's asset-level powers (for example clawback, if Circle's testnet asset enables it). Policy can't restrict the issuer.

Tests that prove it (§9): a direct `usdc.transfer(vault → attacker)` with the owner's auth mocked fails; `usdc.approve(vault, attacker)` fails; there is no exported `upgrade`/`initialize` in the contract spec (asserted on the generated spec).

---

## 6. Web application

### 6.1 Stack and why

| Choice | Why | Rejected alternative |
|---|---|---|
| **Vite + React 18 + TypeScript** | Static output (deploy anywhere), fast dev loop, no server needed | Next.js: adds SSR and routing we don't need, and wallet code has to be client-only anyway |
| **Tailwind CSS** + CSS variable tokens | The design tokens (design §7) map directly; light/dark via `[data-theme]` | CSS-in-JS: extra runtime |
| **@stellar/stellar-sdk** (`rpc.Server`) | Official; simulate, prepare, send, poll | — |
| **Generated TS bindings** (`stellar contract bindings typescript`) | Typed clients that match the contract spec; regenerated in CI | Hand-written `Contract.call` wrappers that can drift |
| **@creit.tech/stellar-wallets-kit** | One API for Freighter, xBull, Albedo, LOBSTR, Hana, Ledger; listed in Stellar's wallet-integration docs | Freighter API only: locks out other wallets |
| **TanStack Query** | Caching, polling, invalidate-after-tx, focus refetch | Hand-rolled `useEffect` fetching |
| **Zustand** (small) | Wallet session + send-flow state machine | Redux: too heavy |
| **Vercel / Netlify** | Free static hosting with a demo URL | — |

### 6.2 Module layout (`apps/web/src`)
```
config/network.ts        RPC URL, passphrase, contract IDs (from deployments/testnet.json)
lib/amount.ts            parse/format 7-dp strings ⇄ bigint (unit-tested)
lib/policyPreview.ts     TS mirror of policy.rs evaluate() — ADVISORY ONLY
lib/decodeError.ts       simulation/tx result → {code, name} → copy (design §8)
lib/tx.ts                the pipeline (§6.3)
lib/history.ts           merge events + journal (§7)
wallet/kit.ts            Stellar Wallets Kit setup, network guard
hooks/useWalletState.ts  get_state() via simulation, poll 10 s + on focus
features/{onboard,send,policies,activity,settings}/
components/              AllowanceMeter, IdentityChip, PolicyCheck, BlockedCard, TxStatus…
```

### 6.3 Transaction pipeline (one function, used by every write)

```
build(op)                    → Transaction
simulate                     → ok? footprint + fee  |  error → decodeError → BLOCKED (stop, nothing signed)
assemble (prepareTransaction)
wallet.signTransaction       → user may reject → CANCELLED
rpc.sendTransaction          → status PENDING | ERROR (→ FAILED with reason)
poll getTransaction(hash)    → SUCCESS | FAILED | NOT_FOUND until timeout (~30 s) → TIMED_OUT (keep polling in bg)
verify (read-back)           → transfers:  refetch get_state, check spent increased by amount
                               tightening: refetch get_state, check new values == requested → ACTIVE
                               loosening:  refetch get_state, check the pending entry exists → SCHEDULED (effective_at)
                               → only now: CONFIRMED / ACTIVE / SCHEDULED
journal.write(every terminal state)
```

States, as a typed union, drive the UI (design §5.3.4): `idle → simulating → ready | blocked → signing → submitted → confirmed | failed | timed_out | cancelled`.
This covers two spec rules: *"must not report a transfer as successful merely because it has been submitted"* and *"policy changes must be confirmed by the contract before the interface treats them as active"*.

### 6.4 Network safety
- On connect, and before every sign, check that the wallet's network passphrase equals Testnet's; otherwise block.
- Contract IDs come from a committed `deployments/testnet.json`, never from user input or URL params.
- Show the address the wallet will sign for, and refuse if it is not the vault owner (avoids a confusing host auth error).

---

## 7. Transaction history: where the data comes from

The spec wants amounts, recipients, timestamps, statuses and hashes, *including rejected transactions*.

**Rule: the chain is the only source of truth for history. The browser never decides a status.**

| Layer | Role | Contents |
|---|---|---|
| **On-chain events** (canonical) | One RPC `getEvents` call with two filters: the vault's own events, and USDC SAC `transfer` events where `to = vault` | Confirmed payments, deposits, and every policy change (requested, scheduled, cancelled). The events carry every field a history row needs (§5.5), so the confirmed history can be rebuilt from events alone on any device |
| **Local journal** (cache only) | Remembers things that can never be events | Hashes of transactions this browser submitted that **failed on-chain** (a failed transaction reverts and emits nothing), and attempts **blocked at simulation** (never submitted) |

How the two are kept honest:
- A journal row for a submitted transaction stores only the hash. Its status is fetched with `getTransaction(hash)` every time it is shown. If RPC no longer has it, the row says "Not verifiable any more" instead of repeating the old status.
- A blocked attempt has no hash. It is labelled "Blocked before submission · not on-chain" and can never be shown as an on-chain result.
- The window is read from the RPC response (`oldestLedger`), not hard-coded. The Activity footer shows "On-chain history available since {date}". On public testnet RPC this is about 7 days.

**Durable evidence.** Testnet is wiped on 16 Dec, so the chain can't be the long-term record of the demo. `scripts/demo-run.ts` saves the raw `getTransaction` and `getEvents` responses for every demo transaction into `evidence/*.json`, and generates `docs/DEMO.md` from those files. The repo then holds the proof after the reset.

**Why no indexer in the MVP:** an indexer is the standard answer for long history, but it is a backend to build, host and keep running, and it would be wiped with the testnet on 16 Dec anyway. `history.ts` takes its data through one `HistorySource` interface, so an indexer (Mercury, SubQuery, or a small cron using the ingest pattern Stellar documents) can replace the RPC source later without UI changes.

---

## 8. Delay on loosening policy (part of the MVP)

**The problem.** With a single owner key and instant policy changes, an attacker holding that key raises the limits and drains the vault in two transactions. The limits would then protect only against mistakes.

**The practice this follows.** Wallets that offer limits separate changes by direction: making the rules stricter is instant, making them looser waits out a security period and can be cancelled (Argent's security period, Safe's delay module, timelocks in general). SpendGuard does the same.

### 8.1 Which changes wait

| Change | Direction | Applies |
|---|---|---|
| Lower the per-payment or daily limit | tightens | immediately |
| Raise the per-payment or daily limit | loosens | after `delay_secs` |
| Turn the recipient restriction on | tightens | immediately |
| Turn the recipient restriction off | loosens | after `delay_secs` |
| Remove a recipient | tightens | immediately |
| Add a recipient | loosens | after `delay_secs` |
| Cancel a pending change | tightens | immediately |

- `set_limits(tx, daily)` treats each field separately: a lowered field applies now, a raised field is queued. The state in between is always valid (`tx ≤ daily` still holds, because both the old pair and the requested pair satisfy it).
- The policy given at **creation** applies at once. The vault is empty at that point, so there is nothing to protect yet.
- `delay_secs` is set at creation and **can never be changed**. The factory enforces `MIN_DELAY = 60 s` and `MAX_DELAY = 7 days`. Guidance: 24 h for real use; the demo vault uses 60–120 s so the recording can show a change maturing.

### 8.2 How pending changes apply

One function, `resolve(now)`, is called at the start of every entrypoint and every view. It applies any pending change whose `effective_at ≤ now`. Mutating entrypoints save the result; views compute it without writing. The user never signs a second "apply" transaction, and there is exactly one place where "what policy is in force right now" is decided.

A new `set_limits` request replaces the pending one and restarts its clock. `cancel_pending` removes one entry.

### 8.3 What this protects, stated plainly

| Situation | Result with the delay |
|---|---|
| Key stolen, **recipient restriction on** | The thief can pay only addresses already approved. Adding their own address takes `delay_secs`, is shown in the app the whole time, and the owner can cancel it. |
| Key stolen, restriction off | The thief can take at most the daily limit per UTC day and can't raise it for `delay_secs`. |
| Malicious or buggy frontend | It can't loosen anything in the same session in which it tricks a signature out of the user. |
| Mistake (wrong amount, wrong limit) | Bounded by the limits; a mistaken loosening can be cancelled. |

What it does **not** do, and the docs must say so:
- It does not get a stolen key back. The owner and the thief hold the same key, so both can propose and cancel. The delay limits the loss and buys time; it does not end the attack.
- The app has no backend, so there are no alerts. The owner sees a pending change only when they open the app.
- The full answer is a second key (a cold admin or recovery key). Social recovery and multisig are outside this project's scope, so that is listed as v2.

**Recommended secure setup, shown in onboarding:** restriction on, a 24 h delay, limits sized to normal spending.

### 8.4 Bug response and migration (replaces an upgrade function)

The contract stays immutable. For a contract whose promise is "the rules can't be bypassed", an owner-controlled upgrade is itself a bypass, and an upgrade controlled by anyone else is custody. Version changes are handled by moving funds, through the policy, in a fixed amount of time:

1. **Stop outflow if needed** (instant): lower the limits or remove recipients.
2. **Deploy** the fixed wallet code and a new factory version. `version()` tells the app which one a vault runs.
3. **Request the exit** (two requests, sent together): `set_limits(balance, balance)`, and if the restriction is on, `add_recipient(new_vault)`.
4. **After `delay_secs`**: one `transfer(new_vault, balance)`.

Total time is `delay_secs` plus two transactions, whatever the balance. No function moves funds outside the policy at any point, so the no-bypass proof in §5.6 is unchanged. A test runs this whole procedure (§9.1 #44).

---

## 9. Testing

### 9.1 Contract tests (Rust, `soroban-sdk` testutils; register a real SAC with `env.register_stellar_asset_contract_v2`)

| # | Area | Test |
|---|---|---|
| 1 | Init | constructor stores config; `get_state` matches |
| 2 | Init | invalid limits (0, negative, tx > daily) → deploy fails |
| 3 | Init | duplicate recipients / > 20 → deploy fails |
| 4 | Init | factory: second `create_wallet` for the same owner → `WalletExists` |
| 5 | Init | factory: `create_wallet` without owner auth → auth error (anti-squat) |
| 6 | Init | contract spec has no `initialize` / `upgrade` / `approve` / `withdraw` |
| 7 | Auth | non-owner `transfer` → auth error, balance and spent unchanged |
| 8 | Auth | non-owner `set_limits` / `set_restriction` / `add_recipient` / `remove_recipient` → auth error |
| 9 | Auth | `env.auths()` shows exactly the owner authorizing `transfer(to, amount)` |
| 10 | Amount | 0 and negative → `InvalidAmount` |
| 11 | Amount | 1 base unit (0.0000001) allowed |
| 12 | Tx limit | 30 with limit 50 → ok; 50 → ok (boundary); 50.0000001 → `ExceedsTxLimit`; 75 → `ExceedsTxLimit` |
| 13 | Daily | 3 × 60 with daily 200 → ok; 4th 60 → `ExceedsDailyLimit`; 20 → ok (exactly at limit) |
| 14 | Daily | `remaining_today` correct after each step |
| 15 | Daily | failed transfer (any reason) leaves `spent` unchanged |
| 16 | Daily | forced trap after the `Daily` write → `spent` unchanged (atomicity) |
| 17 | UTC | spend the full limit at 23:59:59 → blocked at 23:59:59; allowed at 00:00:00 the next day |
| 18 | UTC | `resets_at` = next midnight; view at 00:00:00 shows the full allowance **without** a write |
| 19 | UTC | skipping several days → still resets (day jump > 1) |
| 20 | UTC | a timestamp just before vs. on 86_400·k boundaries (property test over random `k`) |
| 21 | Recipients | restrict on: approved → ok; unapproved → `RecipientNotApproved` |
| 22 | Recipients | restrict off: unapproved → ok, **but tx and daily limits still enforced** |
| 23 | Recipients | add/remove, duplicates → `RecipientExists`, missing → `RecipientNotFound`, cap → `RecipientListFull` |
| 24 | Recipients | restrict on + empty list → all transfers blocked |
| 25 | Policy update | lowering daily below spent → `remaining = 0`, next transfer blocked |
| 26 | Policy update | raising limits takes effect on the next transfer |
| 27 | Balance | amount > balance → `InsufficientBalance` |
| 28 | Self | `to == vault` → `SelfTransfer` |
| 29 | **Bypass** | `usdc.transfer(from=vault, attacker)` with owner auth mocked → fails |
| 30 | **Bypass** | `usdc.approve(vault → attacker)` → fails; `transfer_from` therefore impossible |
| 31 | Events | each mutation emits the documented event and payload |
| 32 | Overflow | `spent + amount` overflow → `Overflow` (i128::MAX limits) |
| 33 | Delay | lowering a limit applies in the same transaction |
| 34 | Delay | raising a limit: old limit enforced at `effective_at − 1`, new limit at `effective_at` |
| 35 | Delay | `set_limits` with one field lowered and one raised: lowered now, raised queued, `tx ≤ daily` holds throughout |
| 36 | Delay | a second raise request replaces the first and restarts the clock |
| 37 | Delay | `add_recipient`: not approved before `effective_at`, approved at it; views show it without a write |
| 38 | Delay | `remove_recipient` applies now and also removes a queued addition of the same address |
| 39 | Delay | restriction on → now; restriction off → queued; turning it on again clears the queued "off" |
| 40 | Delay | `cancel_pending` for each kind; nothing pending → `NothingPending` |
| 41 | Delay | non-owner `cancel_pending` → auth error |
| 42 | Delay | `delay_secs` outside the factory's range → creation fails; no function can change it afterwards |
| 43 | Delay | more than 5 queued recipients → `PendingListFull` |
| 44 | Migration | the §8.4 procedure end to end: request, wait, move the full balance to a new vault |

Plus a `proptest` suite on the pure policy code, with two invariants:
- For random sequences of (time, amount), the sum of successful amounts per UTC day never exceeds the daily limit in force, and no single success exceeds the per-payment limit in force.
- For random sequences of policy requests, no loosening is ever in force earlier than `delay_secs` after it was requested.

These two invariants are the product's core promises.

Commit the soroban test snapshots. `cargo test` output becomes `docs/TEST_RESULTS.md` (generated in CI).

### 9.2 Web tests (Vitest)
`amount.ts` (parsing edge cases), `decodeError.ts` (against real captured simulation errors), the tx state machine (mock RPC: success, failed, timeout, cancelled), and `history.ts` merge/dedupe. One Playwright smoke test with a mocked wallet, if time allows.

### 9.3 Shared policy vectors
`packages/test-vectors/policy-vectors.json` holds about 40 cases `{cfg, daily, now, to, amount, balance} → {ok | error}`. They run against **both** `policy.rs` (Rust test) and `policyPreview.ts` (Vitest), so the UI preview can't silently drift from the contract.

### 9.4 Live testnet demonstrations (`scripts/demo-run.ts` → `docs/DEMO.md` table of hashes)

Three kinds of evidence, in order of weight:

1. **Automated tests** (§9.1) are the authoritative proof that each rule holds.
2. **Rejections in the app** are what a user actually sees: simulation fails, nothing is signed, the Blocked card explains why. The recording shows each one.
3. **On-chain FAILED transactions** let a reviewer verify independently that the ledger itself refuses.

A transaction that would fail is normally stopped at simulation, so on-chain failures only happen when **state changes between simulation and execution**. That is a real situation (a policy tightened in another tab, two payments sent close together), and it shows the property that matters most: the contract checks the rules when the transaction executes, whatever the client believed when it was signed. Every demo failure is produced that way. No transaction is altered after simulation.

| Spec requirement | How it is shown on-chain |
|---|---|
| Wallet initializes | `create_wallet` hash + vault contract page |
| Permitted transfer (verifiable) | `transfer(30)` → SUCCESS hash |
| Exceeds per-payment limit | Sign `set_limits(30, …)` (sequence n+1) and `transfer(40)` (sequence n+2) while the limit is still 50, so both simulate cleanly. Submit in order. The limit drops first, then the transfer is **FAILED** with `ExceedsTxLimit` |
| Exceeds daily remaining | Two payments that each fit the remaining allowance alone, signed together and submitted in order. The second is **FAILED** with `ExceedsDailyLimit` |
| Unapproved recipient | Sign `remove_recipient(R)` (n+1) and `transfer(R, …)` (n+2) while R is approved. The transfer is **FAILED** with `RecipientNotApproved` |
| Unauthorized transfer | A second keypair builds `transfer`. Simulation reports that the owner's authorization is required; the attacker can't produce the owner's signature and submits with their own → **FAILED** (auth) |
| Unauthorized policy change | Same, with `set_limits` → **FAILED** (auth) |
| Approved recipient succeeds | `add_recipient` → wait `delay_secs` → `transfer` → SUCCESS hash |
| Loosening is delayed | Raise the limit; a payment above the old limit is FAILED before `effective_at` and SUCCESS after it |
| Failed tx doesn't add to spending | `get_state` before and after each failure, saved in `evidence/` and printed in DEMO.md |
| UTC reset | `scripts/utc-boundary.ts`, run once at 23:58 and once at 00:02 UTC, recording both hashes and ledger close times |

To confirm in Phase 2: that RPC simulation returns a usable footprint for the two unauthorized cases. If it does not, those two are shown by the app rejection and the unit tests (#7, #8), and DEMO.md says so.

DEMO.md describes how each failure was produced, next to its hash.

---

## 10. CI (`.github/workflows/ci.yml`)
`cargo fmt --check` · `cargo clippy -D warnings` · `cargo test` · `stellar contract build` (wasm-size report) · regenerate bindings and fail on diff · `pnpm -C apps/web typecheck test build`.

---

## 11. Deployment and the 16 Dec testnet reset

1. `scripts/deploy.sh`: build → `stellar contract upload` (wallet wasm) → deploy the factory with constructor `(USDC_SAC, wallet_wasm_hash)` → write `deployments/testnet.json` `{network, factory, wallet_wasm_hash, usdc_sac, deployer, ledger, date}`.
2. `scripts/seed-demo.ts`: create the demo vault, fund it via Stellar Lab or a signer transfer, set policies.
3. `scripts/demo-run.ts`: produce every hash in §9.4 and regenerate `docs/DEMO.md`.
4. Web build reads `deployments/testnet.json` at build time → redeploy the site.

**Reset plan (submission is before 16 Dec):**
- The whole chain (deploy → seed → demo-run → rebuild site) is **one command**, so it can be rerun in minutes.
- The final evidence run happens once, close to submission, so reviewers find the transactions inside the RPC history window. Its raw responses go into `evidence/` and are committed.
- The README says, near the top: "Stellar Testnet resets on 16 Dec 2026, 17:00 UTC. After that, the contract IDs and explorer links below no longer resolve. The archived responses in `evidence/`, the screenshots and the recording are the lasting record. Run `scripts/deploy.sh` to redeploy on the new testnet."
- If reviewers will look after 16 Dec, rerun the one command after the reset and add a second, dated hash table to DEMO.md without removing the first.

---

## 12. Documentation to deliver (`docs/`)

| File | Contents |
|---|---|
| `README.md` (root) | What it is, demo URL, contract IDs, quick start, screenshots, video link |
| `ARCHITECTURE.md` | Final version of §1–§7 of this plan |
| `AUTHORIZATION.md` | Owner model, `require_auth`, the no-bypass proof (§5.6), threat model (§8) |
| `POLICIES.md` | Units, check order, tx limit, daily calculation with a worked timeline, UTC reset, recipient management steps |
| `DEPLOYMENT.md` | Contract IDs, wasm hashes, USDC SAC + issuer, deploy ledger and date, reproduce steps |
| `SETUP.md` | Prerequisites, install, run locally, run tests, environment config |
| `DEMO.md` | Generated hash table with explorer links, screenshots, video link |
| `TEST_RESULTS.md` | Generated `cargo test` + Vitest output |

Worked example for POLICIES.md (tx limit 50, daily 200):

| UTC time | Attempt | Spent before | Result | Spent after |
|---|---|---|---|---|
| Thu 10:00 | 30 | 0 | ✓ | 30 |
| Thu 12:00 | 75 | 30 | ✕ ExceedsTxLimit | 30 |
| Thu 15:00 | 50 ×3 | 30 → 130 | ✓ ✓ then ✕ ExceedsDailyLimit (180 + 50 > 200) | 180 |
| Thu 23:59 | 20 | 180 | ✓ (exactly 200) | 200 |
| Fri 00:00 | 50 | 0 (new day) | ✓ | 50 |

---

## 13. Schedule (submission before 16 Dec; one full-time developer assumed)

The plan aims to be ready to submit on **Fri 11 Dec**, which leaves 12–14 Dec as buffer. Nothing is planned for 15–16 Dec.

| Phase | Dates | Output | Exit criterion |
|---|---|---|---|
| 0. Scaffold | 27–28 Nov | monorepo, every tool version pinned, CI green on empty crates | `cargo test` + `pnpm build` in CI |
| 1. Contracts | 29 Nov – 3 Dec | wallet (with the §8 delay) + factory + all §9.1 tests + vectors | 44 tests + both property invariants green |
| 2. Deploy + scripts | 4–5 Dec | deploy.sh, seed, demo-run with the §9.4 flows, testnet.json | full hash table and `evidence/` produced by one command |
| 3. Web app | 5–10 Dec | all screens in the design plan, pipeline, history | demo checklist (design §11) passes by hand |
| 4. Evidence + docs | 11 Dec | final evidence run, all §12 files, screenshots, recording | a fresh clone follows SETUP.md and works |
| Buffer | 12–14 Dec | fixes, submit | submitted |

**If the work falls behind, cut in this order** (least damage first):
1. Two-pane desktop layout → the single wallet column on every screen size.
2. Light theme → one theme only.
3. Playwright smoke test.
4. Factory registry → direct deploy from the browser, vault address remembered locally.
5. Last resort: the §8 delay. Cutting it brings back the stolen-key weakness, and the docs must then state it.

If the deadline is earlier than about 11 Dec, apply cuts 1–3 from the start.

---

## 14. Critique of this architecture plan

Where it is weak, from most to least important:

1. **It is a vault, not a general smart wallet.** Funds can only leave through `transfer` to an address. The user can't pay a dApp, swap, or use the vault with other protocols. If reviewers read "smart wallet" as account abstraction, option B looks stronger. *Defence:* the spec limits scope to USDC transfers and asks for bypass-proof enforcement. Option A is the one where that proof is tractable. The pure `policy.rs` keeps the move to option B open.
2. **The delay limits a stolen key; it does not defeat one.** The owner and the thief hold the same key, so each can cancel what the other proposes, and the thief can still spend up to the daily limit (to approved recipients only, if the restriction is on). There are no alerts, because there is no backend, so the owner must open the app to notice. A design that ends the attack needs a second key, which the spec's scope excludes. Overclaiming here would be the worst failure, so §8.3 goes into the docs as written.
3. **The delay costs convenience and build time.** Adding a recipient or raising a limit now takes `delay_secs`. Users who pick 24 h will find that annoying; users who pick 60 s get little protection. It also adds about two days of contract work, three storage entries and twelve tests, and `resolve()` is the kind of code where an off-by-one error hides. The property test on "no loosening earlier than the delay" is the main guard.
4. **Immutable code means migration, and migration is manual.** §8.4 makes it a fixed-time procedure, but the user still has to do it, per vault. If a serious bug were found after people held real funds, nothing forces anyone to move. For a testnet MVP that is acceptable.
5. **History beyond the RPC window still needs an indexer.** Confirmed history can be rebuilt from events on any device, but only for about the last 7 days. Failed and blocked rows live in one browser. `evidence/` covers the demo, not ordinary users.
6. **On-chain failures need a state change to exist.** The §9.4 flows are ordinary transactions and show enforcement at execution time, but each one is set up on purpose (a tightening placed just before a payment). DEMO.md must describe the setup so nobody reads them as accidents. The two unauthorized cases depend on simulation behaviour that has to be confirmed in Phase 2.
7. **The factory is extra surface for small gain.** It is one more contract to deploy, test and keep alive. It earns its place through vault discovery and token pinning, but a simpler plan (direct deploy from the browser plus a localStorage address) would ship about a day sooner.
8. **One vault per owner.** The salt comes from the owner alone. Users can't create a "groceries" vault and a "rent" vault. Changing the salt to `sha256(owner ‖ index)` is easy, but discovery then needs enumeration, so it is deferred.
9. **The recipient cap of 20 and the Vec storage are simplifications.** They are fine for the demo. A real address book needs per-address persistent keys plus an index, more code and more TTL handling.
10. **The UTC-day model allows double spending at midnight.** Up to 2× the daily limit can go out within two minutes. This is per spec and documented, but if a reviewer asks "is this safe?", the honest answer is "per calendar day, yes; per rolling 24 h, no".
11. **Dependencies move fast.** SDK, CLI, RPC and wallet kits change between protocol versions (Protocol 30 voted on testnet on 3 Nov 2026). Pin every version in Phase 0 and don't upgrade during the build.
12. **The user pays fees in XLM from the signer.** There is no fee sponsorship, so every user needs a funded `G…` account and that adds an onboarding step. Fee bumps or sponsorship are v2.
13. **The schedule is tight.** Fourteen working days for one developer, with the delay now in scope, leaves three days of buffer. The cut list in §13 exists because something will probably slip.

---

## 15. Open questions for you

1. **What is the exact submission date?** "Before 16 Dec" is planned as ready on 11 Dec. An earlier date triggers cuts 1–3 in §13 from the start.
2. **Team size?** The schedule assumes one full-time developer.
3. **Hosting preference** for the demo URL (Vercel by default)?
4. **Will reviewers look after 16 Dec?** If so, a second evidence run after the reset is needed (§11).
