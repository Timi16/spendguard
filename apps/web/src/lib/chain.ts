// Reading from the contracts. Reads are free: they are simulated by the RPC
// server and never submitted. Nothing here needs a wallet.

import "../polyfills";

import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  contract,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

import { NETWORK } from "../config/network";
import { factorySpecEntries, walletSpecEntries } from "../contracts/spec.gen";
import type { WalletState } from "../contracts/types";
import { type ChainError, decodeErrorText, errorFromDiagnostics } from "./errors";

export const server = new rpc.Server(NETWORK.rpcUrl);
export const walletSpec = new contract.Spec(walletSpecEntries);
export const factorySpec = new contract.Spec(factorySpecEntries);

/** One contract function call, ready to be simulated or put in a transaction. */
export interface Call {
  contractId: string;
  method: string;
  args: xdr.ScVal[];
}

export function walletCall(vault: string, method: string, args: Record<string, unknown> = {}): Call {
  return { contractId: vault, method, args: walletSpec.funcArgsToScVals(method, args) };
}

export function factoryCall(method: string, args: Record<string, unknown> = {}): Call {
  return { contractId: NETWORK.factory, method, args: factorySpec.funcArgsToScVals(method, args) };
}

export const addressVal = (address: string) => new Address(address).toScVal();
export const i128Val = (value: bigint) => nativeToScVal(value, { type: "i128" });

/** A call to the USDC token contract. */
export function tokenCall(method: string, args: xdr.ScVal[]): Call {
  return { contractId: NETWORK.usdc, method, args };
}

export function buildTx(account: Account, call: Call) {
  return new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(new Contract(call.contractId).call(call.method, ...call.args))
    .setTimeout(90)
    .build();
}

/**
 * Retries a request that failed to reach the server (dropped connections are
 * common on public Testnet). Errors the server answered with are not retried.
 */
export async function withRetry<T>(request: () => Promise<T>, attempts = 5): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await request();
    } catch (error) {
      last = error;
      const answered =
        (typeof error === "object" && error !== null && "response" in error && (error as { response?: unknown }).response) ||
        (error instanceof Error && /not found/i.test(error.message));
      if (answered) throw error;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
  throw last;
}

export type SimResult =
  | { ok: true; retval: xdr.ScVal | undefined }
  | { ok: false; error: ChainError };

/**
 * Asks the network what a call would do, without submitting it. `source` only
 * has to be an account that exists; for owner-only functions pass the owner.
 */
export async function simulate(call: Call, source: string = NETWORK.reader): Promise<SimResult> {
  const tx = buildTx(new Account(source, "0"), call);
  const sim = await withRetry(() => server.simulateTransaction(tx));
  if (rpc.Api.isSimulationError(sim)) {
    return { ok: false, error: errorFromDiagnostics(sim.events) ?? decodeErrorText(sim.error) };
  }
  return { ok: true, retval: sim.result?.retval };
}

async function read(call: Call): Promise<xdr.ScVal | undefined> {
  const result = await simulate(call);
  if (!result.ok) {
    const e = result.error;
    throw new Error(e.kind === "unknown" ? e.raw : e.kind === "contract" ? e.name : "Not authorized");
  }
  return result.retval;
}

/** The owner's vault address, or null if they have not created one. */
export async function fetchVaultAddress(owner: string): Promise<string | null> {
  const retval = await read(factoryCall("wallet_of", { owner }));
  if (!retval) return null;
  const value = factorySpec.funcResToNative("wallet_of", retval) as string | null | undefined;
  return value ?? null;
}

/** Everything about a vault, as the contract reports it for the current ledger. */
export async function fetchVaultState(vault: string): Promise<WalletState> {
  const retval = await read(walletCall(vault, "get_state"));
  if (!retval) throw new Error("The vault returned no state.");
  const raw = walletSpec.funcResToNative("get_state", retval) as WalletState & {
    pending_unrestrict_at: bigint | null | undefined;
  };
  return { ...raw, pending_unrestrict_at: raw.pending_unrestrict_at ?? undefined };
}

/** USDC held by any address, in base units. */
export async function fetchUsdcBalance(address: string): Promise<bigint> {
  const retval = await read(tokenCall("balance", [addressVal(address)]));
  return retval ? (scValToNative(retval) as bigint) : 0n;
}
