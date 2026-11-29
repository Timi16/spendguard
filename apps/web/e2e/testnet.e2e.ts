// Drives the app's own chain code against the live Testnet contracts, with a
// throwaway account, through the whole life of a vault. No browser involved:
// this proves the layer the screens are built on.

import { setDefaultResultOrder } from "node:dns";

import { Account, Keypair, Operation, TransactionBuilder, rpc } from "@stellar/stellar-sdk";
import { beforeAll, describe, expect, it } from "vitest";

import { NETWORK } from "../src/config/network";
import { usdc } from "../src/lib/amount";
import {
  addressVal,
  buildTx,
  factoryCall,
  fetchUsdcBalance,
  fetchVaultAddress,
  fetchVaultState,
  i128Val,
  server,
  simulate,
  tokenCall,
  walletCall,
} from "../src/lib/chain";
import { USDC, accountExists, fundWithFriendbot, getTestUsdcOps, hasUsdcTrustline } from "../src/lib/classic";
import { loadHistory } from "../src/lib/history";
import { lookupTransaction, runCall, runClassic, type Signer } from "../src/lib/tx";

// Node sometimes fails to reach the RPC server over IPv6.
setDefaultResultOrder("ipv4first");

const owner = Keypair.random();
const stranger = Keypair.random();
const friendKey = Keypair.random();
const friend = friendKey.publicKey();
/** An account that exists but has no USDC trustline. */
const noTrustline = Keypair.random();
/** Long enough that a slow network can't let a change mature before the test cancels it. */
const DELAY = 150n;

const signerFor = (kp: Keypair): Signer => async (xdr) => {
  const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
  tx.sign(kp);
  return tx.toXDR();
};
const sign = signerFor(owner);
const opts = { source: owner.publicKey(), sign };
let vault = "";

beforeAll(async () => {
  await Promise.all([owner, stranger, friendKey, noTrustline].map((kp) => fundWithFriendbot(kp.publicKey())));
  // The recipient needs a USDC trustline to receive USDC.
  const trust = await runClassic([Operation.changeTrust({ asset: USDC })], {
    source: friend,
    sign: signerFor(friendKey),
  });
  expect(trust.kind).toBe("confirmed");
});

describe("a vault on Testnet, start to finish", () => {
  it("funds the signer with test USDC", async () => {
    expect(await accountExists(owner.publicKey())).toBe(true);
    expect(await hasUsdcTrustline(owner.publicKey())).toBe(false);

    const outcome = await runClassic(getTestUsdcOps(owner.publicKey(), usdc(150), true), opts);
    expect(outcome.kind).toBe("confirmed");
    expect(await hasUsdcTrustline(owner.publicKey())).toBe(true);
    expect(await fetchUsdcBalance(owner.publicKey())).toBe(usdc(150));
  });

  it("creates the vault through the factory", async () => {
    expect(await fetchVaultAddress(owner.publicKey())).toBeNull();

    const outcome = await runCall(
      factoryCall("create_wallet", {
        owner: owner.publicKey(),
        tx_limit: usdc(50),
        daily_limit: usdc(100),
        restrict: false,
        recipients: [],
        delay_secs: DELAY,
      }),
      opts,
    );
    expect(outcome.kind).toBe("confirmed");

    const found = await fetchVaultAddress(owner.publicKey());
    expect(found).toMatch(/^C[A-Z2-7]{55}$/);
    vault = found!;

    const s = await fetchVaultState(vault);
    expect(s.owner).toBe(owner.publicKey());
    expect(s.token).toBe(NETWORK.usdc);
    expect(s.tx_limit).toBe(usdc(50));
    expect(s.daily_limit).toBe(usdc(100));
    expect(s.restrict).toBe(false);
    expect(s.delay_secs).toBe(DELAY);
    expect(s.balance).toBe(0n);
    expect(s.pending_limits).toEqual([]);
    expect(s.pending_unrestrict_at).toBeUndefined();
  });

  it("a second vault for the same owner is refused before anything is signed", async () => {
    const outcome = await runCall(
      factoryCall("create_wallet", {
        owner: owner.publicKey(),
        tx_limit: usdc(1000),
        daily_limit: usdc(1000),
        restrict: false,
        recipients: [],
        delay_secs: DELAY,
      }),
      opts,
    );
    expect(outcome.kind).toBe("blocked");
  });

  it("takes a deposit, which is not spending", async () => {
    const outcome = await runCall(
      tokenCall("transfer", [addressVal(owner.publicKey()), addressVal(vault), i128Val(usdc(120))]),
      opts,
    );
    expect(outcome.kind).toBe("confirmed");
    const s = await fetchVaultState(vault);
    expect(s.balance).toBe(usdc(120));
    expect(s.spent_today).toBe(0n);
  });

  it("pays within the rules", async () => {
    const outcome = await runCall(walletCall(vault, "transfer", { to: friend, amount: usdc(30) }), opts);
    expect(outcome.kind).toBe("confirmed");
    const s = await fetchVaultState(vault);
    expect(s.balance).toBe(usdc(90));
    expect(s.spent_today).toBe(usdc(30));
    expect(s.remaining_today).toBe(usdc(70));
  });

  it("a payment to an account without a USDC trustline is blocked, and the USDC contract is named as the reason", async () => {
    const sim = await simulate(walletCall(vault, "transfer", { to: noTrustline.publicKey(), amount: usdc(5) }), owner.publicKey());
    expect(sim).toEqual({ ok: false, error: { kind: "token", code: 13, name: "TrustlineMissing" } });
    expect((await fetchVaultState(vault)).spent_today).toBe(usdc(30));
  });

  it("blocks a payment over the per-payment limit at simulation, with the reason", async () => {
    const sim = await simulate(walletCall(vault, "transfer", { to: friend, amount: usdc(75) }), owner.publicKey());
    expect(sim).toEqual({ ok: false, error: { kind: "contract", code: 2, name: "ExceedsTxLimit" } });

    let signed = false;
    const outcome = await runCall(walletCall(vault, "transfer", { to: friend, amount: usdc(75) }), {
      source: owner.publicKey(),
      sign: async (xdr) => {
        signed = true;
        return sign(xdr);
      },
    });
    expect(outcome).toEqual({ kind: "blocked", error: { kind: "contract", code: 2, name: "ExceedsTxLimit" } });
    expect(signed).toBe(false); // nothing was offered for signing
    expect((await fetchVaultState(vault)).spent_today).toBe(usdc(30));
  });

  it("blocks a payment over what is left today", async () => {
    expect((await runCall(walletCall(vault, "transfer", { to: friend, amount: usdc(50) }), opts)).kind).toBe("confirmed");
    const outcome = await runCall(walletCall(vault, "transfer", { to: friend, amount: usdc(30) }), opts);
    expect(outcome).toEqual({ kind: "blocked", error: { kind: "contract", code: 3, name: "ExceedsDailyLimit" } });
    const s = await fetchVaultState(vault);
    expect(s.spent_today).toBe(usdc(80));
    expect(s.remaining_today).toBe(usdc(20));
  });

  it("a stranger cannot pay from the vault or change its rules", async () => {
    const asStranger = { source: stranger.publicKey(), sign: signerFor(stranger) };
    const pay = await runCall(walletCall(vault, "transfer", { to: stranger.publicKey(), amount: usdc(10) }), asStranger);
    expect(pay.kind).not.toBe("confirmed");
    const limits = await runCall(walletCall(vault, "set_limits", { tx_limit: usdc(1000), daily_limit: usdc(1000) }), asStranger);
    expect(limits.kind).not.toBe("confirmed");

    const s = await fetchVaultState(vault);
    expect(s.balance).toBe(usdc(40));
    expect(s.tx_limit).toBe(usdc(50));
    expect(await fetchUsdcBalance(stranger.publicKey()).catch(() => 0n)).toBe(0n);
  });

  it("a payment signed before a limit was lowered fails on the ledger, and the reason is read back", async () => {
    // Sign a 20 USDC payment while the per-payment limit is still 50...
    const account = await server.getAccount(owner.publicKey());
    const later = new Account(owner.publicKey(), (BigInt(account.sequenceNumber()) + 1n).toString());
    const tx = buildTx(later, walletCall(vault, "transfer", { to: friend, amount: usdc(20) }));
    const sim = await server.simulateTransaction(tx);
    expect(rpc.Api.isSimulationError(sim)).toBe(false);
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(owner);

    // ...then lower the limit to 10, which applies at once...
    const lowered = await runCall(walletCall(vault, "set_limits", { tx_limit: usdc(10), daily_limit: usdc(100) }), opts);
    expect(lowered.kind).toBe("confirmed");
    expect((await fetchVaultState(vault)).tx_limit).toBe(usdc(10));

    // ...and only now submit the payment. The contract checks at execution time.
    const sent = await server.sendTransaction(prepared);
    expect(sent.status).toBe("PENDING");
    let result = await lookupTransaction(sent.hash);
    for (let i = 0; i < 40 && result.status === "not_found"; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      result = await lookupTransaction(sent.hash);
    }
    expect(result.status).toBe("failed");
    expect(result.status === "failed" && result.error).toEqual({ kind: "contract", code: 2, name: "ExceedsTxLimit" });

    const s = await fetchVaultState(vault);
    expect(s.spent_today).toBe(usdc(80)); // the failed payment was not counted
    expect(s.balance).toBe(usdc(40));
    console.log("failed-on-ledger tx:", sent.hash);
  });

  it("raising a limit and adding a recipient wait; cancelling works", async () => {
    expect((await runCall(walletCall(vault, "set_limits", { tx_limit: usdc(60), daily_limit: usdc(300) }), opts)).kind).toBe("confirmed");
    expect((await runCall(walletCall(vault, "add_recipient", { addr: friend }), opts)).kind).toBe("confirmed");

    let s = await fetchVaultState(vault);
    expect(s.tx_limit).toBe(usdc(10)); // unchanged so far
    expect(s.daily_limit).toBe(usdc(100));
    expect(s.pending_limits).toHaveLength(1);
    expect(s.pending_limits[0].tx_limit).toBe(usdc(60));
    expect(s.pending_limits[0].effective_at).toBeGreaterThan(s.ledger_time);
    expect(s.pending_recipients.map((p) => p.addr)).toEqual([friend]);
    expect(s.recipients).toEqual([]);

    const cancel = await runCall(
      walletCall(vault, "cancel_pending", { kind: { tag: "Recipient", values: [friend] } }),
      opts,
    );
    expect(cancel.kind).toBe("confirmed");
    s = await fetchVaultState(vault);
    expect(s.pending_recipients).toEqual([]);
    expect(s.pending_limits).toHaveLength(1);
  });

  it("the raise comes into force after the delay, with no further transaction", async () => {
    const before = await fetchVaultState(vault);
    const wait = Number(before.pending_limits[0].effective_at - before.ledger_time) + 8;
    await new Promise((r) => setTimeout(r, wait * 1000));

    const s = await fetchVaultState(vault);
    expect(s.tx_limit).toBe(usdc(60));
    expect(s.daily_limit).toBe(usdc(300));
    expect(s.pending_limits).toEqual([]);
    expect((await runCall(walletCall(vault, "transfer", { to: friend, amount: usdc(40) }), opts)).kind).toBe("confirmed");
    expect((await fetchVaultState(vault)).balance).toBe(0n);
  });

  it("rebuilds the history from contract events", async () => {
    const { rows, availableSince } = await loadHistory(vault);
    expect(availableSince).toBeGreaterThan(0);

    const payments = rows.filter((r) => r.kind === "payment");
    expect(payments.map((r) => r.amount).sort()).toEqual([usdc(30), usdc(40), usdc(50)].sort());
    expect(payments.every((r) => r.party === friend && r.status === "confirmed" && r.hash)).toBe(true);

    const deposits = rows.filter((r) => r.kind === "deposit");
    expect(deposits).toHaveLength(1);
    expect(deposits[0].amount).toBe(usdc(120));
    expect(deposits[0].party).toBe(owner.publicKey());

    const limits = rows.filter((r) => r.kind === "limits");
    expect(limits).toHaveLength(2);
    expect(limits.every((r) => r.status === "confirmed")).toBe(true);

    const added = rows.find((r) => r.kind === "recipient_added");
    expect(added?.status).toBe("cancelled");
    expect(rows.some((r) => r.kind === "change_cancelled" && r.party === friend)).toBe(true);

    // Newest first.
    expect([...rows].sort((a, b) => b.at - a.at).map((r) => r.key)).toEqual(rows.map((r) => r.key));
    console.log("vault:", vault, "rows:", rows.length);
  });
});
