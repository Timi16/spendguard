// Writes docs/EVIDENCE.md from the recorded runs in evidence/.   node evidence/write-doc.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const read = (f) => JSON.parse(readFileSync(resolve(ROOT, "evidence", f), "utf8"));
const run = read("testnet-run.json");
const reset = existsSync(resolve(ROOT, "evidence/utc-reset.json")) ? read("utc-reset.json") : null;
const early = read("utc-reset-earlier.json");
const resetDone = reset?.entries.some((e) => e.id === "R6");
const deploy = JSON.parse(readFileSync(resolve(ROOT, "deployments/testnet.json"), "utf8"));
const X = "https://stellar.expert/explorer/testnet";
const by = (id) => run.entries.find((e) => e.id === id);
const tx = (e) => (e.hash ? `[\`${e.hash.slice(0, 12)}…\`](${e.link})` : "");
const refs = (...ids) => ids.map((id) => (by(id).hash ? `[${id}](${by(id).link})` : `${id}`)).join(", ");
const c = (a) => `[\`${a}\`](${X}/contract/${a})`;
const acc = (a) => `[\`${a}\`](${X}/account/${a})`;

const rows = [
  ["The smart wallet initializes successfully on Stellar Testnet", `${refs("1")} created the vault and ${"1r"} read it back`, "`init`"],
  ["An authorized user can execute a permitted USDC transfer", refs("3"), "`limits`, `auth`"],
  ["An unauthorized user cannot execute a transfer", refs("4"), "`auth`"],
  ["Transfers exceeding the transaction limit are rejected", `${refs("8b")} on the ledger, 7 in simulation`, "`limits`"],
  ["Transfers exceeding the remaining daily allowance are rejected", `${refs("14b")} on the ledger, 13 in simulation`, "`daily`"],
  ["The daily spending counter resets correctly at the UTC calendar-day boundary", resetDone ? "Section 3, on both sides of midnight" : "Section 3: 120.00 spent one day, 0.00 on a later day", "`daily`, `vectors`"],
  ["Transfers to unapproved addresses are rejected when recipient restrictions are enabled", `${refs("12b")} on the ledger, 10 and 11b in simulation`, "`recipients`"],
  ["Transfers to approved addresses can proceed when other policies are satisfied", refs("3", "11c"), "`recipients`"],
  ["Unauthorized policy modifications are rejected", refs("5a", "5b", "5c", "5d"), "`auth`"],
  ["Failed transactions do not incorrectly increase recorded spending", "The \"spent\" columns below never change on a failure, and 15 adds up the day", "`daily`, `props`"],
  ["Policy enforcement cannot be bypassed through supported contract-interaction paths", `${refs("6a", "6b", "6c", "6e")} on the ledger, 6d, 6f and 6g in simulation, 16 lists every function`, "`bypass`"],
  ["At least one successful Testnet transfer is independently verifiable", `${refs("3")}: 30 USDC, open it on stellar.expert`, ""],
  ["The demonstration includes both successful and rejected transactions", `${run.entries.filter((e) => e.result === "SUCCESS").length} successful, ${run.entries.filter((e) => e.result.startsWith("FAILED")).length} failed on the ledger, ${run.entries.filter((e) => e.result.startsWith("REJECTED")).length} rejected in simulation`, ""],
];

const table = (entries) =>
  ["| # | What happened | Result | Reason | Spent before → after | Transaction |", "|---|---|---|---|---|---|",
    ...entries.map((e) => `| ${e.id} | ${e.what} | ${e.result} | ${e.reason ?? ""} | ${e.spentBefore !== undefined ? `${e.spentBefore} → ${e.spentAfter}` : (e.spentAfter ?? "")} | ${tx(e)} |`)].join("\n");

const md = `# Evidence

Everything here happened on Stellar Testnet and can be checked by opening the links. The raw record, with full hashes, ledgers and close times, is in [evidence/testnet-run.json](../evidence/testnet-run.json). This page is written from it by \`node apps/web/evidence/write-doc.mjs\`.

| | |
|---|---|
| Live app | https://usespendguard.xyz |
| Source | https://github.com/Timi16/spendguard |
| Demo video | [docs/evidence/spendguard-demo.mp4](evidence/spendguard-demo.mp4) |
| Screenshots | [docs/evidence/screenshots](evidence/screenshots) |
| Vault used for this evidence | ${c(run.contracts.vault)} |
| Factory | ${c(deploy.factory)} |
| Testnet USDC | ${c(deploy.usdcSac)} |
| Vault code (SHA-256) | \`${deploy.walletWasmHash}\` |
| Test results | [docs/TEST_RESULTS.md](TEST_RESULTS.md) |

## 1. Each requirement and its proof

The numbers refer to the table in section 2. "Contract tests" are the test files in [contracts/wallet/src/test](../contracts/wallet/src/test).

| Requirement | On Testnet | Contract tests |
|---|---|---|
${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}

## 2. The run

Run on ${run.startedAt.slice(0, 10)}. The vault started with 50 USDC per payment, 100 per day, only people on the list, and a 60 second wait for loosening.

| Account | Address |
|---|---|
| Owner | ${acc(run.accounts.owner)} |
| Approved recipient | ${acc(run.accounts.approvedRecipient)} |
| Second recipient | ${acc(run.accounts.secondRecipient)} |
| Stranger | ${acc(run.accounts.stranger)} |

${table(run.entries)}

### How the failures got onto the ledger

A payment that breaks a rule is stopped in simulation, so normally it is never sent. That is what the app shows as Blocked. To show that the ledger refuses too:

- **8b, 12b and 14b** were simulated and signed while they were still allowed. The owner's previous transaction then changed the vault, and the payment failed when it executed. Nothing was altered after simulation.
- **4, 5a to 5d and 6a to 6e** were sent without the authorization they need. 6d was refused in simulation, so there is no transaction for it.

A failed transaction still appears on the ledger and pays a network fee. It changes nothing else.

## 3. The UTC day boundary

${resetDone ? `${table(reset.entries.map((e) => ({ ...e, what: `${e.what}${e.at ? ` (ledger time ${e.at.replace(".000", "")})` : ""}` })))}

Raw record: [evidence/utc-reset.json](../evidence/utc-reset.json).` : "Recorded by `pnpm evidence:reset`, which spends on the vault above on both sides of a real 00:00 UTC. The results appear here once it has run."}

### An earlier vault, on two different days

Vault ${c(early.vault)} spent up to its recorded total on one UTC day. Read on a later day, with nothing sent in between, its counter is zero. This vault only serves as a reading: nobody reset it.

| Ledger time | Payment | Recorded spent that day | UTC day | Transaction |
|---|---|---|---|---|
${early.payments.map((p) => `| ${p.at} | ${p.amount} | ${p.recordedSpentThatDay} | ${p.utcDay} | [\`${p.hash.slice(0, 12)}…\`](${p.link}) |`).join("\n")}
| ${early.readLater.ledgerTime.replace(".000", "")} | none, \`get_state\` | **${early.readLater.spentToday}**, ${early.readLater.remainingToday} of ${early.readLater.dailyLimit} left | ${early.readLater.utcDay} | |

Raw record: [evidence/utc-reset-earlier.json](../evidence/utc-reset-earlier.json).

The rule itself is \`day = ledger timestamp / 86,400\`, described in [POLICIES.md](POLICIES.md). The contract tests move the clock to the last second of a day and the first of the next.

## 4. The video

[docs/evidence/spendguard-demo.mp4](evidence/spendguard-demo.mp4), 5 minutes 26 seconds, with captions naming the requirement on screen. It was recorded from the production build running locally, against the deployed Testnet contracts. A throwaway test key stands in for the wallet extension, so the extension's own approval window is not shown. Waiting time is cut out. Nothing else is staged: the transactions are real, and the ones on stellar.expert are opened on screen.

| Time | What it shows |
|---|---|
| 0:06 | The landing page |
| 0:18 | Connecting and creating a vault, with limits and an approved recipient |
| 0:54 | Getting test USDC and funding the vault |
| 1:34 | A permitted payment, then its page on stellar.expert at 1:59 |
| 2:06 | Over the transaction limit, rejected |
| 2:42 | Over the remaining daily allowance, rejected |
| 2:56 | An unapproved address, rejected |
| 3:08 | Adding that address, waiting, then paying it at 3:47 |
| 4:10 | Activity, and spending that counts only the successful payments |
| 4:24 | Transactions rejected on the ledger, opened on stellar.expert |
| 4:58 | The daily counter on a later day |
| 5:11 | Test results and addresses |

## 5. Run it again

\`\`\`sh
pnpm evidence         # sections 1 and 2. Uses Stellar CLI identities named spendguard-demo-*
pnpm evidence:reset   # section 3. Start it before midnight UTC
\`\`\`

The first command needs an owner identity that has no vault yet. Secrets stay in the Stellar CLI and are never printed or saved here.
`;
writeFileSync(resolve(ROOT, "docs/EVIDENCE.md"), md);
console.log("docs/EVIDENCE.md", resetDone ? "with" : "without", "the midnight run");
