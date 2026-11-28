// The one path every write takes:
//
//   simulate → sign → submit → wait for the ledger → report what happened
//
// A call that the network would reject stops at "simulate": nothing is signed
// and nothing is submitted. A transaction counts as done only when the ledger
// says SUCCESS; "submitted" is never reported as success.

import {
  Account,
  BASE_FEE,
  Keypair,
  Networks,
  TransactionBuilder,
  rpc,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";

import { NETWORK } from "../config/network";
import { type Call, buildTx, server, withRetry } from "./chain";
import { type ChainError, decodeErrorText, errorFromDiagnostics } from "./errors";

/** Signs a transaction (as base64 XDR) and returns the signed XDR. */
export type Signer = (transactionXdr: string) => Promise<string>;

export type TxPhase = "simulating" | "signing" | "submitting" | "confirming";

export type TxOutcome =
  /** The network would reject this call. Nothing was signed or submitted. */
  | { kind: "blocked"; error: ChainError }
  /** The person declined to sign, or the wallet could not sign. */
  | { kind: "cancelled"; message: string }
  /** The ledger recorded the transaction as failed, or refused to accept it. */
  | { kind: "failed"; hash?: string; error: ChainError }
  /** Submitted, but the ledger's answer could not be read. Neither success nor failure. */
  | { kind: "timeout"; hash: string }
  /** Its time window passed without it reaching the ledger. It can never execute now. */
  | { kind: "expired"; hash: string }
  | { kind: "confirmed"; hash: string; ledger: number; returnValue: xdr.ScVal | undefined };

export interface RunOptions {
  source: string;
  sign: Signer;
  onPhase?: (phase: TxPhase) => void;
  onSubmitted?: (hash: string) => void;
}

const POLL_INTERVAL_MS = 1_000;
/** Extra seconds after a transaction's time window closes, for the last ledger to close. */
const CLOSE_MARGIN_SECS = 12;

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}

/**
 * True when the wallet signed this transaction for Stellar mainnet instead of
 * Testnet. Some wallets ignore the network they are asked to sign for; such a
 * signature must never be sent anywhere.
 */
export function signedForMainnet(signedXdr: string, source: string): boolean {
  const onMainnet = TransactionBuilder.fromXDR(signedXdr, Networks.PUBLIC);
  const key = Keypair.fromPublicKey(source);
  return onMainnet.signatures.some((s) => {
    try {
      return key.verify(onMainnet.hash(), s.signature);
    } catch {
      return false;
    }
  });
}

/**
 * Asks again about a transaction whose outcome was unknown ("timeout"). Its
 * time window has already passed, so "not found" now means it never ran.
 */
export async function recheckOutcome(hash: string): Promise<TxOutcome> {
  try {
    const found = await lookupTransaction(hash);
    if (found.status === "success") return { kind: "confirmed", hash, ledger: found.ledger, returnValue: undefined };
    if (found.status === "failed") return { kind: "failed", hash, error: found.error };
    return { kind: "expired", hash };
  } catch {
    return { kind: "timeout", hash };
  }
}

/** Reads the final result of a transaction that was submitted earlier. */
export async function lookupTransaction(
  hash: string,
): Promise<
  | { status: "success"; ledger: number; at: number }
  | { status: "failed"; ledger: number; at: number; error: ChainError }
  | { status: "not_found" }
> {
  const res = await withRetry(() => server.getTransaction(hash));
  if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) {
    return { status: "success", ledger: res.ledger, at: res.createdAt };
  }
  if (res.status === rpc.Api.GetTransactionStatus.FAILED) {
    return {
      status: "failed",
      ledger: res.ledger,
      at: res.createdAt,
      error: errorFromDiagnostics(res.diagnosticEventsXdr) ?? {
        kind: "unknown",
        raw: "The ledger recorded this transaction as failed.",
      },
    };
  }
  return { status: "not_found" };
}

async function signSubmitAndWait(tx: Transaction, opts: RunOptions): Promise<TxOutcome> {
  opts.onPhase?.("signing");
  let signedXdr: string;
  try {
    signedXdr = await opts.sign(tx.toXDR());
  } catch (error) {
    return { kind: "cancelled", message: describe(error) };
  }

  if (signedForMainnet(signedXdr, opts.source)) {
    return { kind: "cancelled", message: "Your wallet signed for Stellar mainnet, so nothing was sent. Switch it to Testnet and try again." };
  }

  opts.onPhase?.("submitting");
  const signed = TransactionBuilder.fromXDR(signedXdr, NETWORK.passphrase) as Transaction;
  // The hash is known before sending, so the transaction can always be
  // followed up, even if the answer to the send itself is lost.
  const hash = hex(signed.hash());
  const validUntil = Number(signed.timeBounds?.maxTime ?? 0) || Math.floor(Date.now() / 1000) + 90;
  opts.onSubmitted?.(hash);

  let sent: rpc.Api.SendTransactionResponse | null = null;
  try {
    sent = await server.sendTransaction(signed);
  } catch {
    // The request may or may not have reached the network. Never assume it
    // didn't: fall through and ask the ledger about this hash.
  }
  if (sent?.status === "ERROR") {
    const result = sent.errorResult?.result.type ?? "unknown";
    return {
      kind: "failed",
      hash,
      error: errorFromDiagnostics(sent.diagnosticEvents) ?? {
        kind: "unknown",
        raw: `The network did not accept the transaction (${result}).`,
      },
    };
  }
  if (sent?.status === "TRY_AGAIN_LATER") {
    return {
      kind: "failed",
      hash,
      error: { kind: "unknown", raw: "The network is busy and did not take the transaction. Nothing was spent. Try again." },
    };
  }

  // Wait for the ledger's answer until the transaction can no longer land.
  opts.onPhase?.("confirming");
  let reachedServer = sent !== null;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    let res: rpc.Api.GetTransactionResponse | null = null;
    try {
      res = await server.getTransaction(hash);
      reachedServer = true;
    } catch {
      // A dropped request; keep asking.
    }
    if (res?.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return { kind: "confirmed", hash, ledger: res.ledger, returnValue: res.returnValue };
    }
    if (res?.status === rpc.Api.GetTransactionStatus.FAILED) {
      return {
        kind: "failed",
        hash,
        error: errorFromDiagnostics(res.diagnosticEventsXdr) ?? {
          kind: "unknown",
          raw: "The ledger recorded this transaction as failed.",
        },
      };
    }
    if (Date.now() / 1000 > validUntil + CLOSE_MARGIN_SECS) {
      // Past its window. If the server answered "not found" after that, it
      // never executed; if we never reached the server, we can't know.
      return res && reachedServer ? { kind: "expired", hash } : { kind: "timeout", hash };
    }
  }
}

async function loadAccount(source: string): Promise<Account | TxOutcome> {
  try {
    return await withRetry(() => server.getAccount(source));
  } catch (error) {
    const missing = /not found/i.test(describe(error));
    return {
      kind: "blocked",
      error: {
        kind: "unknown",
        raw: missing
          ? "Your signer account does not exist on Testnet yet. Fund it with test XLM first."
          : `Couldn't reach Stellar Testnet (${describe(error)}). Nothing was signed. Try again.`,
      },
    };
  }
}

/** Runs one contract call through the whole path. */
export async function runCall(call: Call, opts: RunOptions): Promise<TxOutcome> {
  opts.onPhase?.("simulating");
  const account = await loadAccount(opts.source);
  if (!(account instanceof Account)) return account;

  const tx = buildTx(account, call);
  const sim = await withRetry(() => server.simulateTransaction(tx));
  if (rpc.Api.isSimulationError(sim)) {
    return { kind: "blocked", error: errorFromDiagnostics(sim.events) ?? decodeErrorText(sim.error) };
  }
  const prepared = rpc.assembleTransaction(tx, sim).build();
  return signSubmitAndWait(prepared, opts);
}

/**
 * Runs classic Stellar operations (a trustline, a payment). These need no
 * simulation; the ledger accepts or rejects them directly.
 */
export async function runClassic(operations: xdr.Operation[], opts: RunOptions): Promise<TxOutcome> {
  opts.onPhase?.("simulating");
  const account = await loadAccount(opts.source);
  if (!(account instanceof Account)) return account;

  const builder = new TransactionBuilder(account, {
    fee: (Number(BASE_FEE) * 10).toString(),
    networkPassphrase: NETWORK.passphrase,
  }).setTimeout(90);
  for (const op of operations) builder.addOperation(op);
  return signSubmitAndWait(builder.build(), opts);
}
