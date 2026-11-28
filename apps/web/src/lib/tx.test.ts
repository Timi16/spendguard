// The submit path must never report "failed, nothing was spent" for a
// transaction that may still land, and never report success before the
// ledger says so. The network is replaced by a fake here.

import { Account, Keypair, Networks, Operation, TransactionBuilder, rpc } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  getAccount: vi.fn(),
  sendTransaction: vi.fn(),
  getTransaction: vi.fn(),
}));

vi.mock("./chain", async (importOriginal) => {
  const real = await importOriginal<typeof import("./chain")>();
  return { ...real, server: fake, withRetry: <T>(f: () => Promise<T>) => f() };
});

import { recheckOutcome, runClassic, signedForMainnet, type TxOutcome } from "./tx";

const key = Keypair.random();
const sign = async (xdr: string) => {
  const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  tx.sign(key);
  return tx.toXDR();
};
const ops = [Operation.bumpSequence({ bumpTo: "1" })];
const NOT_FOUND = { status: rpc.Api.GetTransactionStatus.NOT_FOUND };
const SUCCESS = { status: rpc.Api.GetTransactionStatus.SUCCESS, ledger: 42, returnValue: undefined };

async function run(): Promise<{ outcome: TxOutcome; submitted: string[] }> {
  const submitted: string[] = [];
  const promise = runClassic(ops, { source: key.publicKey(), sign, onSubmitted: (h) => submitted.push(h) });
  await vi.runAllTimersAsync();
  return { outcome: await promise, submitted };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "Date"] });
  fake.getAccount.mockResolvedValue(new Account(key.publicKey(), "100"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("submitting a transaction", () => {
  it("reports success only after the ledger confirms it", async () => {
    fake.sendTransaction.mockResolvedValue({ status: "PENDING", hash: "x" });
    fake.getTransaction.mockResolvedValueOnce(NOT_FOUND).mockResolvedValueOnce(NOT_FOUND).mockResolvedValue(SUCCESS);
    const { outcome, submitted } = await run();
    expect(outcome.kind).toBe("confirmed");
    expect(fake.getTransaction).toHaveBeenCalledTimes(3);
    expect(submitted).toHaveLength(1);
    expect(outcome.kind === "confirmed" && outcome.hash).toBe(submitted[0]);
  });

  it("a lost answer to the send is followed up by hash, not reported as failed", async () => {
    fake.sendTransaction.mockRejectedValue(new Error("fetch failed"));
    fake.getTransaction.mockResolvedValueOnce(NOT_FOUND).mockResolvedValue(SUCCESS);
    const { outcome, submitted } = await run();
    expect(outcome.kind).toBe("confirmed");
    // The hash was recorded before sending, so the attempt is never lost.
    expect(submitted).toHaveLength(1);
  });

  it("a send the network rejects is a failure, with the hash", async () => {
    fake.sendTransaction.mockResolvedValue({ status: "ERROR", hash: "x", errorResult: undefined });
    const { outcome } = await run();
    expect(outcome.kind).toBe("failed");
    expect(fake.getTransaction).not.toHaveBeenCalled();
  });

  it("keeps waiting for the whole time window, then reports it expired", async () => {
    fake.sendTransaction.mockResolvedValue({ status: "PENDING", hash: "x" });
    fake.getTransaction.mockResolvedValue(NOT_FOUND);
    const { outcome } = await run();
    expect(outcome.kind).toBe("expired");
    // 90 s window + margin, polled about once a second.
    expect(fake.getTransaction.mock.calls.length).toBeGreaterThan(90);
  });

  it("if the network can't be reached at all, says it doesn't know", async () => {
    fake.sendTransaction.mockRejectedValue(new Error("fetch failed"));
    fake.getTransaction.mockRejectedValue(new Error("fetch failed"));
    const { outcome } = await run();
    expect(outcome.kind).toBe("timeout");
  });

  it("a failure recorded on the ledger is reported as failed", async () => {
    fake.sendTransaction.mockResolvedValue({ status: "PENDING", hash: "x" });
    fake.getTransaction.mockResolvedValue({ status: rpc.Api.GetTransactionStatus.FAILED, ledger: 7, createdAt: 1 });
    const { outcome } = await run();
    expect(outcome.kind).toBe("failed");
  });

  it("a declined signature sends nothing", async () => {
    const promise = runClassic(ops, {
      source: key.publicKey(),
      sign: async () => {
        throw new Error("User declined");
      },
    });
    await vi.runAllTimersAsync();
    expect((await promise).kind).toBe("cancelled");
    expect(fake.sendTransaction).not.toHaveBeenCalled();
  });
});

describe("a wallet that signs for the wrong network", () => {
  const signFor = (passphrase: string) => async (text: string) => {
    const tx = TransactionBuilder.fromXDR(text, passphrase);
    tx.sign(key);
    return tx.toXDR();
  };

  it("recognises a mainnet signature", async () => {
    const tx = new TransactionBuilder(new Account(key.publicKey(), "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(ops[0])
      .setTimeout(60)
      .build();
    expect(signedForMainnet(await signFor(Networks.PUBLIC)(tx.toXDR()), key.publicKey())).toBe(true);
    expect(signedForMainnet(await signFor(Networks.TESTNET)(tx.toXDR()), key.publicKey())).toBe(false);
  });

  it("is never sent anywhere", async () => {
    const promise = runClassic(ops, { source: key.publicKey(), sign: signFor(Networks.PUBLIC) });
    await vi.runAllTimersAsync();
    const outcome = await promise;
    expect(outcome.kind).toBe("cancelled");
    expect(fake.sendTransaction).not.toHaveBeenCalled();
  });
});

describe("checking again after an unknown outcome", () => {
  it("reports what the ledger now says", async () => {
    fake.getTransaction.mockResolvedValue(SUCCESS);
    expect((await recheckOutcome("h")).kind).toBe("confirmed");
    fake.getTransaction.mockResolvedValue({ status: rpc.Api.GetTransactionStatus.FAILED, ledger: 1, createdAt: 1 });
    expect((await recheckOutcome("h")).kind).toBe("failed");
    fake.getTransaction.mockResolvedValue(NOT_FOUND);
    expect((await recheckOutcome("h")).kind).toBe("expired");
  });

  it("stays unknown while the network can't be reached", async () => {
    fake.getTransaction.mockRejectedValue(new Error("fetch failed"));
    expect((await recheckOutcome("h")).kind).toBe("timeout");
  });
});
