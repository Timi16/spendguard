# Architecture and authorization

## The parts

```
Browser (React app)
   │  reads and simulates over Stellar RPC
   │  asks the person's wallet to sign
   ▼
Factory contract ──creates──► Vault contract (one per owner) ──transfer──► USDC contract
```

| Part | What it does | Trusted with |
|---|---|---|
| Vault | Holds USDC, checks every rule, is the only thing that can move that USDC | the funds |
| Factory | Creates one vault per owner with a fixed USDC token and fixed vault code | nothing after creation. It has no power over a vault |
| App | Shows the rules, previews payments, builds transactions | nothing. Anyone can call the contracts without it |
| Wallet | Holds the owner's key and signs | the owner's key |

There is no server, no database and no admin. The fuller design, with reasons, is in [ARCHITECTURE_PLAN.md](ARCHITECTURE_PLAN.md).

## Who can do what

| Action | Owner | Anyone else |
|---|---|---|
| Pay within the rules (`transfer`) | yes | no |
| Change limits, the list or recipients | yes | no |
| Cancel a waiting change | yes | no |
| Move USDC outside the rules | no | no |
| Change the owner, the token, the delay or the code | no | no |
| Read the state, extend the contract's lifetime (`bump`) | yes | yes |
| Deposit USDC | yes | yes |

## How authorization works

- The owner is stored when the vault is created and can't be changed.
- Every action that changes something calls `owner.require_auth()` first. Stellar checks the owner's signature over this exact call and these exact arguments, so a signature can't be reused for another amount, recipient or vault.
- `create_wallet` requires the owner's authorization as well, so nobody can create a vault in someone else's name. The vault's address is derived from the owner, so each owner has exactly one per factory.
- The constructor runs once, when the vault is created. It can't be called again, so there is no window in which a vault exists without its rules.

## Why the rules can't be bypassed

USDC only leaves an address if that address authorizes it. The vault is a contract, and the only place its code authorizes a USDC call is at the end of `transfer`, after every check.

| Attempt | Why it fails | Evidence |
|---|---|---|
| Call USDC `transfer` from the vault directly | The vault did not authorize it | 6a, 6b |
| Get an allowance over the vault's USDC | `approve` needs the vault's authorization | 6c |
| Spend with `transfer_from` | There is no allowance | 6d |
| Burn the vault's USDC | The vault did not authorize it | 6e |
| Run the constructor again | Constructors can't be called | 6f |
| Create a second, looser vault | The factory allows one per owner | 6g |
| Upgrade the code | There is no upgrade function | 16 |

The numbers refer to [EVIDENCE.md](EVIDENCE.md).

## What a stolen key can do

A thief with the owner's key is the owner, as far as the contract can tell. They can pay up to the daily limit each UTC day, and with the list on, only to people already on it. Loosening a rule waits out the delay, during which the real owner can cancel it. SpendGuard does not recover keys or send alerts, and the real owner and the thief can cancel each other's changes.

## What the app adds

These protect the person using the app. None of them is needed for the rules to hold.

- A payment is simulated before the wallet is asked. If the contract would refuse it, nothing is signed.
- Success is shown only after the ledger confirms. An unknown outcome is never shown as a failure.
- Cancelling while the wallet is asking drops any later signature.
- A signature made for mainnet is refused.
- After a rule change, the vault is read back before the change is shown as done.

## Error codes

1 `InvalidAmount`, 2 `ExceedsTxLimit`, 3 `ExceedsDailyLimit`, 4 `RecipientNotApproved`, 5 `InsufficientBalance`, 6 `SelfTransfer`, 7 `InvalidLimits`, 8 `RecipientExists`, 9 `RecipientNotFound`, 10 `RecipientListFull`, 11 `Overflow`, 12 `PendingListFull`, 13 `NothingPending`, 14 `InvalidDelay`.
