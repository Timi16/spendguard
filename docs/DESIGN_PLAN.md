# SpendGuard — Design Plan

> Status: planning draft · 2026-11-27 · realigned the same day for a submission before 16 Dec and the delay on loosening rules · companion to [ARCHITECTURE_PLAN.md](ARCHITECTURE_PLAN.md)

This is the product and UI plan for the SpendGuard web app. It covers what we take from the best wallets, the design principles, every screen and state, the visual system, the copy, and a critique of this plan at the end.

---

## 0. The one-sentence product

**SpendGuard is a USDC wallet that tells you no when it should, explains why, and proves the rule lives on-chain.**

Every design decision below serves one of three jobs:

1. **Show the guardrails.** At any moment the user can see how much they can still spend, the largest single payment allowed, and who they can pay.
2. **Explain a "no".** A blocked payment is a normal result here, not an error. It needs a clear reason and a next step.
3. **Prove it.** Policy state is read from the contract, transfers are confirmed on-ledger, and every result links to the explorer.

Generic wallet features (token lists, NFTs, swaps, a dApp browser) are **out of scope** and should not appear, not even as greyed-out tabs.

---

## 1. What we take from the best wallets

I looked at Backpack and Zerion as you asked, plus the wallets that solved the specific problems SpendGuard has.

| Wallet | What it does well | What SpendGuard takes | What we leave |
|---|---|---|---|
| **Backpack** | Near-black dark UI (`#0E0F14` background), Plus Jakarta Sans, 12 px button radius, high-contrast white primary buttons, one large balance, a row of round quick actions, tabbed body (Tokens / Collectibles / Activity), and an account-switcher chip at the top. | The calm dark layout, a single large balance, the row of quick actions, and the header chip that becomes our **Signer / Vault** identity pair. | Exchange and trading features, and the red brand colour. In SpendGuard, red means "blocked". |
| **Zerion** | Light UI, bold blue (`#3232DC`), Aeonik type. **Transaction simulation before signing** ("preview how transactions will behave on-chain") and a readable history ("Sent 30 USDC to …"). Wallets can be personalised with a name, colour and emoji. | **Simulate before signing** becomes a core rule. History reads as plain sentences. The user can give the vault a name and emoji (stored locally). | Multi-chain portfolio views and the heavy marketing look. |
| **Rabby** | A pre-sign **security check list**: each rule shows a pass, warning or forbidden result before you sign. | **This is the core of our send flow.** The Policy Check panel shows every on-chain rule as ✓ / ⚠ / ✕ against the exact payment. | Rabby's long risk taxonomy. We have four or five rules, not forty. |
| **Phantom** | Clear review sheet showing estimated balance changes. Blocking warnings in plain language. Friendly microcopy. | The review sheet layout ("You send / They receive / Fee"). Plain-language blocked banners. | The playful purple branding. |
| **Safe{Wallet}** | Spending limits shown as spent-of-total with a reset period. Every settings change goes through a review step before execution. | The limit card ("Spent 40 of 200 USDC · resets in 6 h 12 m"). **Every policy change gets a before/after review** before signing. | Multisig owners, modules and the queue UI. They are out of scope. |
| **Argent** | Daily transfer limit, trusted contacts, and a **security period** for risky changes (locking starts a multi-day period). | "Approved recipients" works like Trusted Contacts. The security period becomes SpendGuard's delay on loosening a rule: stricter changes are instant, looser ones wait and can be cancelled (architecture §8, part of the MVP). | Guardians and social recovery (out of scope). |
| **Freighter / LOBSTR** (Stellar-native) | Obvious network badge, `GABC…WXYZ` truncation, stellar.expert links. | A permanent **TESTNET** badge, Stellar address formatting, and stellar.expert links everywhere. | — |
| **Banking apps** (Revolut, Monzo) | Card limits as progress bars, "resets at midnight", and a one-tap **freeze card**. | Allowance meter and reset countdown. (A one-tap freeze is left out of the MVP; see critique §12.) | — |

**Why borrow patterns instead of inventing them:** SpendGuard has to be learnable in the few minutes a reviewer spends with it. Every pattern above is one users already know from a wallet they use, so the effort goes into what is new: limits, enforcement and proof.

---

## 2. Design principles (ranked; if two conflict, the higher one wins)

1. **The contract is the source of truth; the UI only reports it.** Policy values on screen come from contract reads. A pending change is labelled *Pending* until the contract read-back matches. A transfer shows *Sent* only after `getTransaction` returns `SUCCESS`.
2. **Status colour means something.** Green, amber and red are used **only** for policy and transaction state: green = within policy / confirmed, amber = close to a limit (≥ 80 % of the daily limit used) or scheduled, red = blocked / failed. Brand colours (cobalt, sky, lilac) never carry a status. Colour is never the only signal: every state also has an icon and a word.
3. **Never let the user sign a payment we already know will fail.** Simulation runs before the wallet prompt. If it fails, the Sign button is replaced by the reason.
4. **Two identities, never confused.** The signer (the user's Freighter key, a `G…` account) and the vault (the SpendGuard contract, a `C…` address) look different: different icon, chip shape and label, every time they appear.
5. **Show the number that matters.** We show the maximum the user can send right now, `min(balance, per-tx limit, remaining today)`, rather than making them work it out from three values.
6. **Show the times.** The reset time is shown in UTC and in the user's local time ("00:00 UTC · 1:00 AM your time").

---

## 3. Information architecture

```
/                      Landing + Connect  (not connected)
/onboard               Create vault wizard (connected, no vault found)
/app                   Home (overview)
/app/send              Send flow (recipient → amount → review → status)
/app/policies          Policies (limits, recipients, scheduled changes)
/app/activity          Activity (history) + detail drawer
/app/settings          Vault info, contract IDs, network, disconnect
```

Navigation: four primary destinations, **Home · Send · Policies · Activity**. On mobile they are a bottom tab bar. On desktop the sticky left column carries the identity and allowance, and the right column carries the content (§4.2). Settings sits behind the vault chip menu.

---

## 4. Layout

### 4.1 Mobile (< 1024 px): wallet column
One column, max 480 px, centred, 16 px gutters, bottom tab bar. It feels like Backpack or Phantom on a phone.

### 4.2 Desktop (≥ 1024 px): two panes
Left pane (360 px, sticky): identity chips, balance, **allowance meter**, quick actions.
Right pane (fluid, max 720 px): the current route's content.

Why: the allowance meter is the product's main element, and it should stay visible while you send or edit policies. A single 480 px column on a laptop wastes the screen reviewers will use.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ◆ SpendGuard                                   [TESTNET]  🔑 GDX4…7KQ2 ▾      │
├──────────────────────────────┬───────────────────────────────────────────────┤
│  🛡 Vault  CBQ2…M3XA  ⧉ ↗    │  Home   Send   Policies   Activity             │
│                              │ ───────────────────────────────────────────── │
│  1,240.50 USDC               │                                               │
│  in your SpendGuard vault    │   (route content)                             │
│                              │                                               │
│  TODAY'S ALLOWANCE           │                                               │
│  ████████████░░░░░░  140/200 │                                               │
│  60.00 USDC left             │                                               │
│  Resets 00:00 UTC · in 6h12m │                                               │
│                              │                                               │
│  Max per payment   50 USDC   │                                               │
│  Recipients        Approved  │                                               │
│                    only (3)  │                                               │
│                              │                                               │
│  [ ↑ Send ]  [ ↓ Deposit ]   │                                               │
│  [ ⚙ Policies ]              │                                               │
└──────────────────────────────┴───────────────────────────────────────────────┘
```

---

## 5. Screens

### 5.1 Landing / Connect (not connected)

> Changed 2026-11-27: the landing page is now a long page, like webhookdev.xyz. Sections in order: hero with a blocked-payment receipt; four fact cards; How it works (three steps plus a table of checked payments); The wallet (a framed preview with a spending chart); The rules (four cards); Under the hood (the `transfer` function); What it protects and what it doesn't, with the contract addresses; a closing call to action; footer. The short version below describes the hero only.

Goal: explain the product in five seconds and get the user connected.

```
            ◆ SpendGuard                                   [TESTNET]

            Spending limits your wallet can't ignore.

            Set a per-payment cap, a daily budget and an
            approved-recipient list. A Soroban contract on
            Stellar enforces them, not this website.

                     [  Connect wallet  ]

            ✓ Per-payment limit   ✓ Daily limit (UTC)   ✓ Approved recipients
            Testnet only · USDC · Open source ↗
```

- **Connect wallet** opens the Stellar Wallets Kit modal (Freighter first, then xBull, Albedo, LOBSTR, Hana).
- After connecting, the app asks the factory whether this signer has a vault. If yes → `/app`. If no → `/onboard`.
- Edge states:
  - **Wallet on the wrong network.** Show a full-screen blocker: "Your wallet is on Mainnet. Switch Freighter to Testnet to continue." Never let a Mainnet-configured wallet sign.
  - **Signer account not funded** (the `G…` account doesn't exist on testnet). Show: "Your account needs testnet XLM for fees", with a **Fund with Friendbot** button.
  - **No wallet extension found.** Link to install Freighter.

### 5.2 Onboarding: create your vault (three steps plus funding)

Why a wizard: creating a vault deploys a contract with its first policies set in one signed transaction (architecture §4). Policies set at creation are better than "deploy now, configure later", because a vault never exists without limits.

**Step 1: Limits.** Three preset cards plus Custom:

| Preset | Per payment | Daily |
|---|---|---|
| Careful | 25 USDC | 100 USDC |
| **Everyday** (default) | 50 USDC | 200 USDC |
| Generous | 250 USDC | 1,000 USDC |
| Custom | input | input |

Inline validation mirrors the contract: both > 0, per-payment ≤ daily, at most 7 decimal places. A note under the inputs: "The daily limit resets at 00:00 UTC (1:00 AM your time), not 24 hours after your first payment."

Below the limits, **"How long should loosening a rule take?"** with three choices: 1 minute (demo), 1 hour, **24 hours (recommended)**. Helper text: "Making your rules stricter is always instant. Raising a limit, adding a recipient or turning off approved-only mode waits this long, and you can cancel during the wait. This protects you if someone gets hold of your key. It can't be changed later."

**Step 2: Recipients.** Toggle "Only allow payments to approved addresses" (off by default; a "Recommended for security" tag explains that with it on, a thief can't pay a new address without waiting out the delay). If on, the user can paste addresses (`G…` or `C…`), each with an optional local label ("Rent", "Mum"). A note says: "Recipients you add now are active straight away. Recipients you add later wait {delay}." Labels stay in this browser and are not stored on-chain.

**Step 3: Review and create.** A summary card with every value, plus: "You're deploying a contract you own. Only your signer `GDX4…7KQ2` can move funds or change these rules." Then **Create vault** → wallet prompt → status (§5.3.4) → success shows the new `C…` address.

**Step 4: Fund your vault.** This step is required and must be explained clearly, because new users don't know a contract can hold USDC.
- Vault address with copy and QR.
- Option A: **Move USDC from my signer**. Calls `usdc.transfer(signer → vault)`. It needs a USDC trustline on the signer, so if there is none, offer **Add USDC trustline** first.
- Option B: **Get testnet USDC**. Link to the Circle faucet or Stellar Lab's "Fund account or contract" page, which accepts contract IDs.
- The balance updates live (polling); continue when > 0, or **Skip for now**.

### 5.3 Send (the core flow)

A modal sheet on mobile; the right pane on desktop. It follows a strict state machine (architecture §6.3), and every state has a designed screen.

**5.3.1 Recipient**
- Address input with paste button. Validates the Stellar strkey (`G…` / `C…`) as you type.
- Approved recipients appear as chips above the input (label plus truncated address).
- If **restriction is ON** and the typed address is not approved, show an inline red banner right away: "This address isn't on your approved list. SpendGuard will block this payment." Two buttons: **Add to approved list** (goes to the policy-change flow; the button says how long it takes, e.g. "active in 24h") and **Choose another**. Continue is disabled. If the address is already waiting to become active, the banner says "This recipient becomes active at 14:05 UTC (in 3h 20m)" instead.
- If the recipient is the vault itself, show "That's your vault's own address." and disable Continue.

**5.3.2 Amount**
- A large centred amount in USDC (tabular mono figures).
- Under it, the most useful line in the app: **"You can send up to 50.00 USDC right now"**, with a tappable **Max** that fills `min(balance, tx limit, remaining today)`.
- The live **Policy Check** list updates as you type (client-side preview):

```
  POLICY CHECK                                    (enforced on-chain)
  ✓  Per-payment limit        30.00 of 50.00 USDC
  ⚠  Daily allowance          30.00 of 60.00 left today  → 30.00 left after
  ✓  Recipient                Approved · "Rent"
  ✓  Vault balance            1,240.50 USDC
```

- Amounts with more than 7 decimals, zero, negative or empty values are rejected in the input ("USDC supports up to 7 decimal places").

**5.3.3 Review** (the Rabby/Phantom moment)

```
  Review payment
  ─────────────────────────────────────────
  You send        30.00 USDC
  From            🛡 Vault CBQ2…M3XA
  To              GBRT…99LA  "Rent"  ✓ approved
  Network fee     ~0.0123 XLM  (paid by your signer 🔑 GDX4…7KQ2)
  ─────────────────────────────────────────
  POLICY CHECK — simulated against the live contract ✓
  ✓ Per-payment   ✓ Daily allowance   ✓ Recipient   ✓ Balance
  After this payment: 30.00 USDC left today
  ─────────────────────────────────────────
  [        Sign & send in Freighter        ]
  These rules are checked by contract CBQ2…M3XA ↗, not by this app.
```

- **Simulation is the gate.** The review screen runs `simulateTransaction`. The Policy Check header changes from "preview" to "simulated against the live contract ✓". If simulation fails with a contract error, the sign button is replaced by a **Blocked** card (§5.3.5).
- The fee row says **who pays**: the signer pays XLM, the vault pays USDC. This makes the two identities concrete.

**5.3.4 Status** (an honest progress display)

| State | What the user sees |
|---|---|
| Awaiting signature | "Confirm in Freighter…" with wallet icon; Cancel |
| Submitted | "Submitted to Stellar · waiting for the ledger" + hash (copy) — **not** a success state; the chip is neutral grey |
| Confirmed | Green check, "30.00 USDC sent", new remaining allowance, **View on stellar.expert ↗**, Done |
| Failed on-chain | Red ✕, "The network rejected this payment", the decoded reason if one is available, hash + explorer link, "Nothing was spent. Your allowance is unchanged." |
| Signature rejected | "You cancelled in your wallet. Nothing was sent." Back to review |
| Timed out | "We couldn't confirm this yet." Hash + link + **Check again**. Never shown as success or failure. |

`aria-live="polite"` announces each change.

**5.3.5 Blocked by policy** (a normal outcome, designed as such)

```
  ✕  Blocked by your daily limit
  This payment is 75.00 USDC. You have 60.00 USDC left today.
  Your allowance resets at 00:00 UTC (in 6h 12m).

  [ Send 60.00 instead ]   [ Change daily limit ]   [ Back ]

  Checked by contract CBQ2…M3XA · nothing was submitted
```

Every blocked reason has its own copy and a next step (§8). Blocked attempts are added to Activity, labelled **"Blocked before submission · not on-chain"**, so the history stays honest.

### 5.4 Policies

Three cards, each showing the **on-chain** value, an **Edit** button, and a "Last changed" line with an explorer link.

1. **Per-payment limit**: value, plus "Any single payment above this is blocked."
2. **Daily limit**: value, spent today, remaining, a progress bar, the reset time in UTC and local time.
3. **Approved recipients**: toggle, list (label · address · copy · remove), **Add recipient**. Recipients still waiting out the delay appear in the same list with a "Active in 3h 20m" chip and a **Cancel** button. When the toggle is on and no recipient is active, show an amber notice: "All outgoing payments are blocked until a recipient is active."

A fourth, read-only line shows the vault's delay: "Loosening a rule takes 24 hours · set at creation, can't be changed."

**The policy-change flow** (copied from Safe's review step). Every change is tagged **Tightens** or **Loosens**, and the review states when it takes effect:

```
  Review policy change                              Review policy change
  Daily limit    200.00 → 100.00 USDC  ▼ Tightens   Daily limit    200.00 → 500.00 USDC  ▲ Loosens
  Takes effect   immediately                        Takes effect   Sat 28 Nov, 14:05 UTC (in 24h)
  Today so far   140.00 spent → 0.00 left today     Until then     your limit stays 200.00 USDC
                                                    You can cancel this any time before then.
  [ Sign change in Freighter ]                      [ Schedule change in Freighter ]
```

After the transaction confirms, the card shows **"Confirming on contract…"** until a fresh contract read agrees:
- A tightening shows the new value as **Active** once the contract returns it. Only then does the old value disappear.
- A loosening shows **Scheduled**: the current value stays as the active one, with the new value beneath it and a countdown. It becomes **Active** only when the contract's own read returns it as in force.

This meets the spec rule "Policy changes must be confirmed by the contract before the interface treats them as active."

**Scheduled changes banner.** Whenever a loosening is waiting, an amber banner sits at the top of Home and Policies, on every visit:

```
  ⏳ Scheduled: daily limit 200 → 500 USDC at 14:05 UTC (in 23h 12m)
     Didn't request this? [ Cancel change ]        [ View ]
```

The delay only protects the user if they see the pending change, and the app has no way to send alerts. This banner is therefore never dismissible while a change is pending.

### 5.5 Activity

A list in sentence form (Zerion style), grouped by **UTC day**, because that is the unit the daily limit uses. Each day header shows that day's total spend against the limit, e.g. "Thu 26 Nov (UTC) · 140 / 200 spent".

| Row type | Example | Status chip |
|---|---|---|
| Sent | "Sent **30.00 USDC** to Rent `GBRT…99LA`" | Confirmed (green) |
| Deposit | "Received **500.00 USDC** from `GDX4…7KQ2`" | Confirmed |
| Failed on-chain | "Payment of **75.00 USDC** to `GC5Z…` failed: exceeds per-payment limit" | Failed (red) |
| Blocked pre-submit | "Blocked **75.00 USDC** to `GC5Z…`: exceeds per-payment limit" | Blocked · not on-chain (red outline) |
| Policy change (stricter) | "Daily limit lowered 200 → 100 USDC" | Confirmed |
| Policy change (looser) | "Daily limit raise 200 → 500 USDC scheduled for 28 Nov 14:05 UTC" | Scheduled (amber), later Active |
| Change cancelled | "Cancelled scheduled daily limit raise" | Confirmed |

Each row shows the amount, recipient, timestamp (local, with a UTC tooltip), status and a short hash ↗. A detail drawer adds the full hash, ledger number, fee, the decoded contract error, and the stellar.expert link.
Filters: All · Payments · Deposits · Blocked & failed · Policy changes.
Empty state: "No activity yet. Your first payment will appear here with a link to verify it on-chain."
Status rule: the app never shows a status it has not just read from the chain. A failed row is re-checked by hash each time; if the network no longer has it, the chip reads "Not verifiable any more".
Footer note: "On-chain history available since {date} (read from Stellar RPC). Blocked attempts and failed payments from other devices aren't listed here." (See architecture §7 for why.)

### 5.6 Settings / About
- Vault name and emoji (local).
- Contract IDs: Vault, Factory, USDC SAC, each with copy and explorer link.
- Network: Testnet · RPC URL · passphrase.
- "How enforcement works" (links to the docs).
- Disconnect.

---

## 6. Showing the two identities

This is the spec requirement reviewers are most likely to check, so it gets a dedicated treatment:

| | Signer wallet | SpendGuard vault |
|---|---|---|
| What it is | Your Freighter account (`G…`), holds XLM for fees | Smart contract (`C…`), holds the USDC |
| Icon | 🔑 key | 🛡 shield |
| Chip style | Outline pill, top-right (like Backpack's account chip) | Filled card, top of the left pane |
| Label | "Signer · you" | "Vault · SpendGuard" |
| Shown with | "pays network fees, approves actions" | "holds funds, enforces limits" |

A first-run hint (dismissible) points at both: "Your signer approves. Your vault enforces."

---

## 7. Visual system

> Changed 2026-11-27: the look now follows the live webhookdev.xyz app theme, at the owner's request. The earlier dark, monochrome proposal is dropped. Screen mockups: https://claude.ai/artifact/8EkZBQf3CtJKL2uQqbYxc7

SpendGuard is a sibling of Webhook: the same paper, ink, type and hard shadows, with its own name, logo and **its own colours**. Webhook's orange, yellow and pink are not used; SpendGuard is cobalt blue, with soft blue highlights and one lilac accent. The signature element is the **receipt**: every policy check is printed like a till slip, each rule with PASS or FAIL, and a rubber stamp for the result.

### 7.1 Colour tokens (taken from the live site's stylesheet)

| Token | Value | Use |
|---|---|---|
| `bg` | `#fff4e6` | page (cream paper) |
| `surface` | `#ffffff` | cards, tables, inputs |
| `paper` | `#fffdf8` | the receipt |
| `hover` | `#ffeeda` | row hover |
| `rule` / `rule-strong` | `#eadbc6` / `#cdb9a0` | dashed row dividers |
| `ink` | `#1b1209` | text, every border, every hard shadow, the nav rail |
| `muted` | `#5e5040` | secondary text |
| `primary` (cobalt) | `#2b4bff` | primary button (white text), active nav item, logo tile, testnet banner |
| `hl` (sky) | `#c9d6ff` | highlights: table heads, selected option, allowance card, receipt outcome strip |
| `accent` (lilac) | `#e2d4ff` | one accent card per screen |
| `ok` / `ok-soft` | `#0d6b4c` / `#d7f2e5` | PASS, confirmed, approved |
| `warn` / `warn-soft` | `#7f4c00` / `#ffe7a8` | scheduled, close to a limit |
| `bad` / `bad-soft` | `#b4231a` / `#ffdcd6` | FAIL, blocked, failed |
| `signal` | `#1f38c9` | links |

Principle 2 (colour means something) still holds for **status**: green, amber and red appear only on badges, receipt results and stamps, always with an icon and a word. Cobalt, sky and lilac are brand colours and never carry a status. Amber appears only for "scheduled" and "close to a limit".

### 7.2 Typography (Google Fonts)
- Headings and big numbers: **Bricolage Grotesque 800**, tight letter-spacing (−0.035em to −0.045em).
- Interface: **DM Sans** 400–700, 15px body.
- Data: **DM Mono** with tabular, slashed-zero figures for amounts, addresses, hashes, times and the receipt. Labels are mono, 11px, uppercase, letter-spaced.
- Amounts keep all 7 decimals in tables and on the receipt.

### 7.3 Shape and components
- Every container has a **2px ink border and a hard offset shadow** with no blur: cards 22px radius and `5px 5px 0`, buttons `3px 3px 0`, alerts 18px radius and `4px 4px 0`.
- **Buttons are pills.** Primary is cobalt with white text; secondary is white; ghost has no border or shadow. Hover lifts by 1px, press sinks by 2px.
- **Tables** have a sky-blue mono header, 52px mono rows and dashed dividers.
- **Badges** are pills with a 1.5px ink border: icon plus the status word. "Blocked · not on-chain" uses a dashed border so it never looks like an on-chain result.
- **Nav rail** (desktop): ink background, rounded on the right side, active item is a cobalt pill. On phones it becomes a bottom pill bar.
- **Network label**: there is no full-width testnet banner (removed at the owner's request on 2026-11-27). The network shows as a small `testnet` tag beside the logo in the app, and as the "Live on Stellar Testnet" pill on the landing page.
- **Logo**: a cobalt tile with an ink outline holding a shield that is part full (white top, ink bottom): the guard, and the allowance it keeps. Wordmark: lowercase `spendguard` in Bricolage Grotesque 800.
- **Receipt**: paper background, mono text, dashed rules, a double rule above the total, a zig-zag bottom edge, a sky-blue strip for the outcome line and a rotated stamp (green PASS, red BLOCKED).
- Inputs are 44px high with a 2px ink border and 12px radius. Segmented controls are pills with the selected segment in sky blue.
- Icons: Lucide, 16px, inheriting the text colour. No emoji.

### 7.3a Motion

Everything moves once, to explain a change, and ends exactly where the static design shows. Easing is `cubic-bezier(0.2, 0, 0, 1)`; the two "landing" moments (stamp, highlighted word) overshoot slightly with `cubic-bezier(0.2, 0.9, 0.3, 1.4)`. The reference implementation is the `Motion` block at the end of the mockups' stylesheet (`sg.css`).

| What | Motion | Timing |
|---|---|---|
| Buttons | Lift 1px on hover with a longer shadow, sink 2px on press; the arrow nudges 3px right | 120ms |
| App screens | Content blocks rise 24px and fade in, one after another | 550ms each, 70ms apart |
| Table rows | Arrive one at a time; hover tints the row | 400ms each, 60ms apart |
| Allowance bar | Fills from empty to today's spending; refills from the old value after a confirmed payment | 900ms |
| Receipt (review screens) | Prints downward from the top, each rule is ticked PASS or FAIL in turn, then the stamp lands and the outcome strip appears | print 900ms, ticks 160ms apart, stamp 500ms at about 1.8s |
| Blocked card | Shakes sideways once | 450ms |
| Scheduled-change banner | The clock icon ticks twice | 1.2s × 2 |
| Landing hero | Eyebrow, headline, text, buttons and note rise in order; the highlighted word pops; the receipt prints, is stamped, then floats gently | 90ms apart; float 6s loop |
| Landing "live" dot | Soft pulse | 1.6s loop |
| Landing sections | Rise into place as they scroll into view; chart bars grow from the floor | tied to scroll |
| Cards on the landing page | Lift on hover | 150ms |

Rules:
- Only two things loop: the hero receipt's float and the live dot. Nothing else moves without a cause.
- Scroll-tied motion needs scroll-driven animations (Chrome, Edge, recent Safari). Other browsers show the sections without it.
- With `prefers-reduced-motion`, nothing animates and nothing transitions.
- No count-up numbers: amounts are exact strings and must never show a value that was not real.

### 7.4 Formatting rules
- USDC: up to 2 decimals in summaries and the full 7 in the detail drawer and on review if non-zero beyond 2 ("30.0000001 USDC"). We never round a value the user is about to sign.
- Addresses: `GDX4…7KQ2` (4 + 4), full on hover/copy. Hash: `a1b2c3…9f0e` (6 + 4).
- Time: local in lists, UTC in tooltips; the reset is always shown in **both**.

---

## 8. Copy: policy rejection messages

Each contract error code (architecture §5.5) maps to a title, a body with real numbers, and up to two actions.

| Code | Title | Body | Actions |
|---|---|---|---|
| `ExceedsTxLimit` | Over your per-payment limit | "This payment is {amt}. Your limit per payment is {limit}." | Send {limit} instead · Change limit |
| `ExceedsDailyLimit` | Blocked by your daily limit | "You have {remaining} left today. Resets 00:00 UTC (in {countdown})." | Send {remaining} instead · Change daily limit |
| `RecipientNotApproved` | Recipient not approved | "Approved-recipients mode is on and {addr} isn't on your list." (or "…becomes active in {countdown}" if it is waiting) | Add recipient (active in {delay}) · Choose another |
| `InsufficientBalance` | Not enough USDC in your vault | "Vault balance is {bal}." | Deposit |
| `InvalidAmount` | Enter an amount above zero | — | — |
| `SelfTransfer` | That's your vault's own address | — | — |
| Host auth error | Only the vault's signer can do this | "This vault is controlled by {owner}. You're connected as {signer}." | Switch account |
| Unknown | Stellar rejected this transaction | "We couldn't match the error to a policy. Raw: {code}." | View details |

Voice: plain, specific, calm. We say "blocked", not "error". We never blame the user.

---

## 9. States checklist (every screen must design these)

Loading (skeletons; never a spinner on a blank page), empty, stale data (a "Last updated 12 s ago" indicator, refreshed on focus), offline or RPC down ("Can't reach Stellar RPC. Retrying."), wrong network, unfunded signer, no vault, vault archived or not found after a testnet reset ("This vault doesn't exist on the current testnet. Testnet was reset on 16 Dec. Create a new one."), wallet locked, signature rejected.

---

## 10. Accessibility
- WCAG 2.1 AA contrast. Every status has an icon, text and colour.
- Full keyboard path through Send with a visible focus ring (2 px `--info`).
- `aria-live` on transaction status and policy-check updates. Addresses have `aria-label`s with the full value.
- 44 × 44 px minimum touch targets. Respect `prefers-reduced-motion` and `prefers-color-scheme`.

---

## 11. Demo-critical moments (what the recording must show)

The UI must make each of these visible in under 10 seconds:

1. Connect → the two identities are visible.
2. A permitted transfer → the allowance bar animates down → explorer link opens.
3. Over the per-payment limit → Blocked card with real numbers.
4. Over the daily remaining → Blocked card plus "Send {remaining} instead".
5. Recipient restriction on → unapproved address blocked at the recipient step → add it → "Active in 1m" → after the wait, the payment goes through. (The demo vault uses a 1-minute delay so this fits in the recording.)
6. Lower a limit → "Confirming on contract…" → Active at once. Raise it → Scheduled, with the banner and countdown → Cancel it.
7. A payment that fails on-chain because a limit was lowered just before it executed, shown as Failed with its explorer link.
8. Activity view showing confirmed, scheduled, failed on-chain, and blocked rows, each with the right label.

---

## 12. Critique of this design plan

Plainly, where this plan is weak:

1. **The look is borrowed from Webhook, so SpendGuard may read as "the same product".** That is intended (they are siblings), but a reviewer who has seen Webhook could think it is a reskin. The shield mark, the receipt used as a policy check and the allowance card have to carry SpendGuard's own identity.
2. **Hard shadows and bright cards can crowd dense screens.** Yellow, pink, orange and thick borders all compete on Home and Policies. The rule of one yellow and one pink element per screen must be kept, or status colours stop standing out. There is also only a light theme in the mockups; a dark theme exists on the reference site and would need its own pass.
3. **The client-side Policy Check could disagree with the contract.** The preview runs TypeScript logic that duplicates Rust logic, and they can drift. A ✓ preview followed by an on-chain ✕ destroys trust. *Mitigation:* the preview is labelled "preview" until simulation confirms it, simulation is mandatory before Sign, and shared test vectors run in both Rust and TS CI (architecture §9.3). Still a real risk.
4. **Error explanations depend on parsing simulation errors.** Matching `Error(Contract, #3)` out of RPC diagnostics is fragile across SDK versions. *Mitigation:* one `decodeContractError()` module with unit tests against captured real responses, and a generic fallback copy.
5. **The two-pane desktop layout costs extra work.** It is roughly 20–30 % more layout work than a single column. If the schedule slips, the fallback is the 480 px column on all sizes; it looks fine, just less impressive.
6. **The delay makes the app slower to use, and the UI has to carry that.** "Add recipient" no longer means "pay them now". A user who needs to pay someone new today, with a 24 h delay, is stuck, and will blame the app. The copy must say the wait before they commit (onboarding, the add button, the review sheet), and the 1-minute demo setting must be labelled as a demo setting so nobody thinks it is safe. There is also no one-tap freeze: stopping all payments means lowering limits or removing recipients, which is more steps in an emergency. A dedicated `frozen` flag would fix that and is the first thing to add after the MVP.
7. **The scheduled-change banner is the only alert.** With no backend there is no email or push. A user who doesn't open the app during the delay never sees a change an attacker scheduled. The design can only make the banner impossible to miss when they do open it.
8. **Local recipient labels and the blocked-attempt history don't follow the user across devices.** Acceptable for an MVP, but a reviewer on a second machine sees no labels and no blocked rows. It must be documented, not hidden.
9. **Onboarding funding is the weakest step.** Trustlines, faucets and "a contract can hold USDC" are three new ideas at once. Expect drop-off here; the demo should use a pre-funded signer.
10. **Copying patterns is safe but not memorable.** The parts that are new to SpendGuard (the allowance meter, the Blocked card and the two identities) need the most polish. If time is short, polish those and leave the rest plain.
11. **No user research.** These choices are reasoned, not tested. A 15-minute session with two or three people unfamiliar with Stellar would quickly show whether "Signer vs Vault" makes sense.
