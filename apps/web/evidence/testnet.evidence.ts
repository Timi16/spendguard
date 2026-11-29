// Produces the Testnet evidence: one vault, taken through every rule, with each
// result recorded from the ledger. Writes evidence/testnet-run.json.
//
// A payment that breaks a rule is normally stopped in simulation, so it never
// reaches the ledger. To put real failures on the ledger without altering a
// transaction after it was simulated, payments are signed while they are still
// allowed, and the vault changes before they execute.

import { type Keypair, Operation, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
import { expect, it } from "vitest";

import { NETWORK } from "../src/config/network";
import { formatUsdc, usdc } from "../src/lib/amount";
import { type Call, addressVal, factoryCall, fetchUsdcBalance, fetchVaultAddress, fetchVaultState, i128Val, server, tokenCall, walletCall } from "../src/lib/chain";
import { USDC, accountExists, fundWithFriendbot, getTestUsdcOps, hasUsdcTrustline } from "../src/lib/classic";
import { runClassic } from "../src/lib/tx";
import { type Entry, type Landed, type Report, contractUrl, identity, land, functionsOf, refusedInSimulation, save, signNow, sleep, spent, txUrl } from "./lib";

const who = {
  owner: identity("spendguard-demo-owner"),
  friend: identity("spendguard-demo-friend"),
  second: identity("spendguard-demo-second"),
  stranger: identity("spendguard-demo-stranger"),
};
const id = (kp: Keypair) => kp.publicKey();
const signer = (kp: Keypair) => async (xdr: string) => {
  const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
  tx.sign(kp);
  return tx.toXDR();
};

const report: Report = {
  network: "Stellar Testnet",
  startedAt: new Date().toISOString(),
  contracts: { factory: NETWORK.factory, usdc: NETWORK.usdc, vault: "" },
  accounts: { owner: id(who.owner), approvedRecipient: id(who.friend), secondRecipient: id(who.second), stranger: id(who.stranger) },
  entries: [],
};
let vault = "";

function add(e: Entry): void {
  report.entries.push(e);
  save("testnet-run.json", report);
  console.log(`${e.id.padEnd(5)} ${e.result.padEnd(22)} ${e.reason ?? ""} ${e.what}`);
}
const fromLanded = (l: Landed) => ({ hash: l.hash, link: txUrl(l.hash), ledger: l.ledger, at: l.at, reason: l.reason, result: l.ok ? ("SUCCESS" as const) : ("FAILED on the ledger" as const) });

/** Sends a call and records the result. */
async function send(n: string, requirement: string, what: string, kp: Keypair, call: Call, wantOk: boolean, note?: string): Promise<void> {
  const before = vault ? await spent(vault) : undefined;
  const l = await land(await signNow(kp, call));
  expect(l.ok, `${n} ${l.reason ?? ""}`).toBe(wantOk);
  add({ id: n, requirement, what, ...fromLanded(l), signedBy: id(kp), spentBefore: before, spentAfter: vault ? await spent(vault) : undefined, note });
}

/** Signs `first` and `second` while both are allowed, lands `first`, then shows `second` failing. */
async function race(n: string, requirement: string, first: { what: string; call: Call }, second: { what: string; call: Call; reason: string }): Promise<void> {
  const a = await signNow(who.owner, first.call, 0);
  const b = await signNow(who.owner, second.call, 1);
  let before = await spent(vault);
  const la = await land(a);
  expect(la.ok).toBe(true);
  add({ id: `${n}a`, requirement: `Sets up ${n}b`, what: first.what, ...fromLanded(la), signedBy: id(who.owner), spentBefore: before, spentAfter: await spent(vault) });
  before = await spent(vault);
  const lb = await land(b);
  expect(lb.ok).toBe(false);
  expect(lb.reason).toContain(second.reason);
  const after = await spent(vault);
  expect(after).toBe(before);
  add({ id: `${n}b`, requirement, what: second.what, ...fromLanded(lb), signedBy: id(who.owner), spentBefore: before, spentAfter: after, note: "Signed while it was still allowed. The vault checked again when it executed." });
}

/** An outsider sends a call that needs the owner's authorization, without having it. */
async function outsider(n: string, requirement: string, what: string, call: Call): Promise<void> {
  const before = await spent(vault);
  const rulesBefore = JSON.stringify(await rules());
  const l = await land(await signNow(who.stranger, call));
  expect(l.ok).toBe(false);
  expect(JSON.stringify(await rules())).toBe(rulesBefore);
  const after = await spent(vault);
  expect(after).toBe(before);
  add({ id: n, requirement, what, ...fromLanded(l), reason: l.reason?.startsWith("rejected") ? "owner's authorization missing" : l.reason, signedBy: id(who.stranger), spentBefore: before, spentAfter: after, note: "Signed by a stranger. The owner's authorization was asked for and not there." });
}

async function rules() {
  const s = await fetchVaultState(vault);
  return { tx: s.tx_limit.toString(), daily: s.daily_limit.toString(), restrict: s.restrict, recipients: s.recipients, pending: [s.pending_limits.length, s.pending_recipients.length], balance: s.balance.toString() };
}

async function blocked(n: string, requirement: string, what: string, source: Keypair, call: Call, want?: string): Promise<void> {
  const reason = await refusedInSimulation(call, id(source));
  expect(reason, n).not.toBeNull();
  if (want) expect(reason).toContain(want);
  const s = await spent(vault);
  add({ id: n, requirement, what, result: "REJECTED in simulation", reason: reason!, signedBy: "nobody: refused before signing", spentBefore: s, spentAfter: s, note: "What the app shows as Blocked. Nothing was signed or sent." });
}

const pay = (to: Keypair, n: number) => walletCall(vault, "transfer", { to: id(to), amount: usdc(n) });

it("takes a vault through every rule on Testnet", async () => {
  // Accounts
  for (const kp of Object.values(who)) if (!(await accountExists(id(kp)))) await fundWithFriendbot(id(kp));
  for (const kp of [who.friend, who.second]) {
    if (!(await hasUsdcTrustline(id(kp)))) {
      const t = await runClassic([Operation.changeTrust({ asset: USDC })], { source: id(kp), sign: signer(kp) });
      expect(t.kind).toBe("confirmed");
    }
  }
  if ((await hasUsdcTrustline(id(who.owner))) === false || (await fetchUsdcBalance(id(who.owner))) < usdc(400)) {
    const o = await runClassic(getTestUsdcOps(id(who.owner), usdc(400), !(await hasUsdcTrustline(id(who.owner)))), { source: id(who.owner), sign: signer(who.owner) });
    expect(o.kind).toBe("confirmed");
  }
  expect(await fetchVaultAddress(id(who.owner)), "the demo owner already has a vault; use a new identity").toBeNull();

  // Initialization
  const created = await land(await signNow(who.owner, factoryCall("create_wallet", { owner: id(who.owner), tx_limit: usdc(50), daily_limit: usdc(100), restrict: true, recipients: [id(who.friend)], delay_secs: 60n })));
  expect(created.ok).toBe(true);
  vault = (await fetchVaultAddress(id(who.owner)))!;
  report.contracts.vault = vault;
  add({ id: "1", requirement: "The smart wallet initializes successfully on Stellar Testnet", what: `create_wallet: 50 per payment, 100 per day, list only, 60 s delay. Vault ${vault}`, ...fromLanded(created), signedBy: id(who.owner) });
  const s0 = await fetchVaultState(vault);
  expect([s0.owner, s0.token, s0.tx_limit, s0.daily_limit, s0.restrict]).toEqual([id(who.owner), NETWORK.usdc, usdc(50), usdc(100), true]);
  add({ id: "1r", requirement: "The smart wallet initializes successfully on Stellar Testnet", what: `get_state: owner, USDC token and limits read back from the contract at ${contractUrl(vault)}`, result: "READ" });
  await send("2", "Deposits are not spending", "The owner moves 300 USDC into the vault", who.owner, tokenCall("transfer", [addressVal(id(who.owner)), addressVal(vault), i128Val(usdc(300))]), true);

  // Authorized payment
  const had = await fetchUsdcBalance(id(who.friend));
  await send("3", "An authorized user can execute a permitted USDC transfer; transfers to approved addresses can proceed; at least one transfer is independently verifiable", "The owner sends 30 USDC to the approved recipient", who.owner, pay(who.friend, 30), true);
  expect((await fetchUsdcBalance(id(who.friend))) - had).toBe(usdc(30));

  // Outsiders
  await outsider("4", "An unauthorized user cannot execute a transfer", "A stranger tries to send 10 USDC from the vault", pay(who.friend, 10));
  await outsider("5a", "Unauthorized policy modifications are rejected", "A stranger tries set_limits(1000, 10000)", walletCall(vault, "set_limits", { tx_limit: usdc(1000), daily_limit: usdc(10000) }));
  await outsider("5b", "Unauthorized policy modifications are rejected", "A stranger tries to turn the recipient list off", walletCall(vault, "set_restriction", { enabled: false }));
  await outsider("5c", "Unauthorized policy modifications are rejected", "A stranger tries to add themselves to the list", walletCall(vault, "add_recipient", { addr: id(who.stranger) }));
  await outsider("5d", "Unauthorized policy modifications are rejected", "A stranger tries to remove the approved recipient", walletCall(vault, "remove_recipient", { addr: id(who.friend) }));

  // Around the rules
  for (const [n, what, kp, call] of [
    ["6a", "The owner calls USDC transfer directly, taking 200 from the vault", who.owner, tokenCall("transfer", [addressVal(vault), addressVal(id(who.owner)), i128Val(usdc(200))])],
    ["6b", "A stranger calls USDC transfer directly, sending 200 from the vault to the approved recipient", who.stranger, tokenCall("transfer", [addressVal(vault), addressVal(id(who.friend)), i128Val(usdc(200))])],
    ["6c", "The owner tries to give themselves a USDC allowance over the vault", who.owner, tokenCall("approve", [addressVal(vault), addressVal(id(who.owner)), i128Val(usdc(200)), nativeToScVal((await server.getLatestLedger()).sequence + 1000, { type: "u32" })])],
    ["6d", "The owner spends through transfer_from without an allowance", who.owner, tokenCall("transfer_from", [addressVal(id(who.owner)), addressVal(vault), addressVal(id(who.owner)), i128Val(usdc(200))])],
    ["6e", "The owner tries to burn the vault's USDC", who.owner, tokenCall("burn", [addressVal(vault), i128Val(usdc(200))])],
  ] as [string, string, Keypair, Call][]) {
    const req = "Policy enforcement cannot be bypassed through supported contract-interaction paths";
    const balance = (await fetchVaultState(vault)).balance;
    let sent: Landed | null = null;
    try {
      sent = await land(await signNow(kp, call));
    } catch (e) {
      if (!String(e).includes("refused in simulation") && !String(e).includes("not accepted")) throw e;
    }
    if (sent) {
      expect(sent.ok, n).toBe(false);
      add({ id: n, requirement: req, what, ...fromLanded(sent), reason: sent.reason?.startsWith("rejected") ? "the vault's authorization missing" : sent.reason, signedBy: id(kp), note: "The vault never authorizes a token call outside its own transfer." });
    } else {
      await blocked(n, req, what, kp, call);
    }
    expect((await fetchVaultState(vault)).balance).toBe(balance);
  }
  await blocked("6f", "Policy enforcement cannot be bypassed through supported contract-interaction paths", "Calling the vault's constructor again to replace its owner and rules", who.stranger, walletCall(vault, "__constructor", { owner: id(who.stranger), token: NETWORK.usdc, tx_limit: usdc(1000), daily_limit: usdc(1000), restrict: false, recipients: [], delay_secs: 60n }));
  await blocked("6g", "Policy enforcement cannot be bypassed through supported contract-interaction paths", "Creating a second vault for the same owner, with looser rules", who.owner, factoryCall("create_wallet", { owner: id(who.owner), tx_limit: usdc(1000), daily_limit: usdc(1000), restrict: false, recipients: [], delay_secs: 60n }));

  // Per-payment limit
  await blocked("7", "Transfers exceeding the transaction limit are rejected", "60 USDC with a limit of 50 per payment", who.owner, pay(who.friend, 60), "ExceedsTxLimit");
  await race("8", "Transfers exceeding the transaction limit are rejected", { what: "The owner lowers the per-payment limit to 20. It applies at once", call: walletCall(vault, "set_limits", { tx_limit: usdc(20), daily_limit: usdc(100) }) }, { what: "25 USDC, signed while the limit was 50", call: pay(who.friend, 25), reason: "ExceedsTxLimit" });

  // Loosening waits
  await send("9a", "Loosening a rule waits out the delay", "The owner raises the per-payment limit back to 50. It waits 60 s", who.owner, walletCall(vault, "set_limits", { tx_limit: usdc(50), daily_limit: usdc(100) }), true);
  await blocked("9b", "Loosening a rule waits out the delay", "25 USDC before the raise takes effect", who.owner, pay(who.friend, 25), "ExceedsTxLimit");

  // Recipients
  await blocked("10", "Transfers to unapproved addresses are rejected when recipient restrictions are enabled", "5 USDC to an address that is not on the list", who.owner, pay(who.second, 5), "RecipientNotApproved");
  await send("11a", "Approved-recipient management", "The owner adds a second recipient. It waits 60 s", who.owner, walletCall(vault, "add_recipient", { addr: id(who.second) }), true);
  await blocked("11b", "Transfers to unapproved addresses are rejected when recipient restrictions are enabled", "5 USDC to the new recipient before the wait is over", who.owner, pay(who.second, 5), "RecipientNotApproved");
  await sleep(75_000);
  await send("9c", "Loosening a rule waits out the delay", "25 USDC once the raise is in force", who.owner, pay(who.friend, 25), true);
  await send("11c", "Transfers to approved addresses can proceed when other policies are satisfied", "10 USDC to the second recipient, now approved", who.owner, pay(who.second, 10), true);
  await race("12", "Transfers to unapproved addresses are rejected when recipient restrictions are enabled", { what: "The owner removes the second recipient. It applies at once", call: walletCall(vault, "remove_recipient", { addr: id(who.second) }) }, { what: "5 USDC to them, signed while they were still approved", call: pay(who.second, 5), reason: "RecipientNotApproved" });

  // Daily limit: 65 spent, 35 left
  await blocked("13", "Transfers exceeding the remaining daily allowance are rejected", "40 USDC with 35 left today", who.owner, pay(who.friend, 40), "ExceedsDailyLimit");
  await race("14", "Transfers exceeding the remaining daily allowance are rejected", { what: "25 USDC, leaving 10 for today", call: pay(who.friend, 25) }, { what: "15 USDC, signed while 35 was left", call: pay(who.friend, 15), reason: "ExceedsDailyLimit" });

  // Accounting
  const end = await fetchVaultState(vault);
  expect(end.spent_today).toBe(usdc(90));
  expect(end.balance).toBe(usdc(210));
  add({ id: "15", requirement: "Failed transactions do not incorrectly increase recorded spending", what: `Recorded spending is ${formatUsdc(end.spent_today)} USDC: exactly the successful payments (30 + 25 + 10 + 25). The vault holds ${formatUsdc(end.balance)} of the 300 put in`, result: "READ", spentAfter: formatUsdc(end.spent_today) });

  // What anyone can call, read from the deployed code
  add(await functionsOf(vault));
}, 900_000);
