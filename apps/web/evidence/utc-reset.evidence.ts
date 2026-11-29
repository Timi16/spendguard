// Shows the daily counter resetting at 00:00 UTC, on the vault from
// testnet.evidence.ts. Start it before midnight UTC and leave it running: it
// spends on one side of the boundary and again on the other.
// Writes evidence/utc-reset.json.

import { expect, it } from "vitest";

import { formatUsdc, usdc } from "../src/lib/amount";
import { fetchVaultState, walletCall } from "../src/lib/chain";
import { type Entry, type Report, identity, land, load, refusedInSimulation, save, signNow, sleep, spent, txUrl } from "./lib";

const REQ = "The daily spending counter resets correctly at the UTC calendar-day boundary";

it("resets at 00:00 UTC", async () => {
  const run = load<Report>("testnet-run.json");
  const vault = run.contracts.vault;
  const to = run.accounts.approvedRecipient;
  const owner = identity("spendguard-demo-owner");
  const pay = (n: number) => walletCall(vault, "transfer", { to, amount: usdc(n) });
  const entries: Entry[] = [];
  const out = { network: "Stellar Testnet", contracts: run.contracts, entries };
  const add = (e: Entry) => {
    entries.push(e);
    save("utc-reset.json", out);
    console.log(new Date().toISOString(), e.id, e.result, e.reason ?? "", e.what);
  };
  const state = async (id: string, what: string) => {
    const s = await fetchVaultState(vault);
    add({ id, requirement: REQ, what: `${what}: spent ${formatUsdc(s.spent_today)}, left ${formatUsdc(s.remaining_today)}, UTC day ${s.day}, resets at ${new Date(Number(s.resets_at) * 1000).toISOString()}`, result: "READ", at: new Date(Number(s.ledger_time) * 1000).toISOString() });
    return s;
  };

  const start = await fetchVaultState(vault);
  const midnight = Number(start.resets_at) * 1000;
  const before = start.spent_today;
  // Wake up often: a laptop that slept must not miss the moment by much.
  while (Date.now() < midnight - 120_000) await sleep(Math.min(20_000, midnight - 120_000 - Date.now()));

  if (Date.now() < midnight - 45_000 && before > 0n) {
    await state("R1", "Before midnight");
    const left = (await fetchVaultState(vault)).remaining_today;
    const reason = await refusedInSimulation(pay(40), owner.publicKey());
    expect(reason).toContain("ExceedsDailyLimit");
    add({ id: "R2", requirement: REQ, what: `40 USDC with ${formatUsdc(left)} left is refused`, result: "REJECTED in simulation", reason: reason!, at: new Date().toISOString() });
    const a = await signNow(owner, pay(6), 0);
    const b = await signNow(owner, pay(8), 1);
    const la = await land(a);
    expect(la.ok).toBe(true);
    add({ id: "R3", requirement: REQ, what: "6 USDC, the last of the day", result: "SUCCESS", hash: la.hash, link: txUrl(la.hash), ledger: la.ledger, at: la.at, spentAfter: await spent(vault) });
    const lb = await land(b);
    expect(lb.ok).toBe(false);
    add({ id: "R4", requirement: REQ, what: "8 USDC, signed while 10 was left", result: "FAILED on the ledger", reason: lb.reason, hash: lb.hash, link: txUrl(lb.hash), ledger: lb.ledger, at: lb.at, spentAfter: await spent(vault) });
  }

  // The ledger's clock decides, not this computer's.
  for (;;) {
    if (Date.now() > midnight && Number((await fetchVaultState(vault)).ledger_time) * 1000 >= midnight) break;
    await sleep(1500);
  }
  const s = await state("R5", "After midnight, before any payment");
  expect(s.spent_today).toBe(0n);
  expect(s.remaining_today).toBe(s.daily_limit);
  const l = await land(await signNow(owner, pay(40)));
  expect(l.ok).toBe(true);
  add({ id: "R6", requirement: REQ, what: "40 USDC, refused minutes earlier, now goes through", result: "SUCCESS", hash: l.hash, link: txUrl(l.hash), ledger: l.ledger, at: l.at, spentBefore: "0.00", spentAfter: await spent(vault) });
  const end = await state("R7", "After the payment");
  expect(end.spent_today).toBe(usdc(40));
}, 60_000_000);
