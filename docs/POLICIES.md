# Policies

How a vault decides whether a payment is allowed. The code is [contracts/wallet/src/policy.rs](../contracts/wallet/src/policy.rs), which is pure: it reads no storage and calls nothing. The app runs the same rules in [apps/web/src/lib/policy.ts](../apps/web/src/lib/policy.ts) to preview a payment, and both are tested with the same [37 cases](../packages/test-vectors/policy-vectors.json). The contract decides.

Amounts are in base units: 1 USDC = 10,000,000. Nothing is rounded.

## Order of checks

`transfer(to, amount)` first requires the owner's authorization. It then runs these checks in this order and stops at the first failure.

| # | Check | Error |
|---|---|---|
| 1 | The amount is above zero | 1 `InvalidAmount` |
| 2 | The vault is not paying itself | 6 `SelfTransfer` |
| 3 | The amount is at most the per-payment limit | 2 `ExceedsTxLimit` |
| 4 | Spent today plus the amount is at most the daily limit | 3 `ExceedsDailyLimit` |
| 5 | The recipient is on the list, if the list is on | 4 `RecipientNotApproved` |
| 6 | The vault holds enough USDC | 5 `InsufficientBalance` |

## Transaction limit

A payment equal to the limit is allowed. One base unit more is not: with a limit of 50, `50.0000000` passes and `50.0000001` fails. The limit must be above zero and cannot be above the daily limit.

## Daily limit

The vault stores one record: a UTC day number and the amount spent on that day.

```
today      = ledger timestamp / 86,400        (whole number)
spent      = stored.day == today ? stored.spent : 0
remaining  = max(0, daily_limit - spent)
allowed    = spent + amount <= daily_limit
```

Example with a daily limit of 100:

| Time (UTC) | Payment | Spent today | Result |
|---|---|---|---|
| 09:00 | 30 | 30 | sent |
| 14:00 | 50 | 80 | sent |
| 14:05 | 25 | 80 | refused, 20 left |
| 23:59:59 | 20 | 100 | sent |
| 00:00:00 | 25 | 25 | sent, new day |

- All recipients share one daily total.
- Deposits are not spending.
- Lowering the daily limit below what was already spent leaves 0, never a negative amount.
- A failed payment adds nothing. The spending record is written before the USDC call, and if anything fails the whole transaction is undone, the record included.

## UTC calendar-day reset

There is no scheduled reset and nothing to trigger. Each payment compares the stored day with the ledger's current day. If they differ, the stored amount counts as zero.

- The day changes at 00:00:00 UTC for everyone, not 24 hours after the first payment.
- The clock is the ledger's close time. No one's device is trusted.
- Days can be skipped. A vault unused for a week starts from zero.
- Reading the allowance after midnight gives the new day's value without writing anything.
- Limit of this rule: a full daily amount can be sent just before midnight and another just after.

## Approved recipients

With the list on, payments can only go to addresses on it. With it off, anyone can be paid within the limits. Limits apply either way.

| Action | In the app | Contract call | Takes effect |
|---|---|---|---|
| Turn the list on | Rules, "Only pay people on my list" | `set_restriction(true)` | now |
| Turn the list off | the same switch | `set_restriction(false)` | after the wait |
| Add someone | Rules, "Add someone" | `add_recipient(addr)` | after the wait |
| Remove someone | Rules, "Remove" | `remove_recipient(addr)` | now |
| Cancel a waiting change | Home or Rules, "Cancel change" | `cancel_pending(kind)` | now |

A vault can hold 20 recipients, and 5 can be waiting at once. Recipients chosen when the vault is created are approved immediately. Names such as "Mum" stay in the browser and are never on the ledger.

With the list on and nobody on it, every payment is refused.

## Tightening and loosening

Making a rule stricter applies in the same transaction. Making it looser waits out a delay of 60 seconds to 7 days, chosen when the vault is created and fixed after that. The wait gives the owner time to see and cancel a change they did not make.

A request that lowers one limit and raises the other lowers now and raises later. A new limits request replaces one that is waiting and starts the wait again. A change comes into force by itself when the wait is over.
