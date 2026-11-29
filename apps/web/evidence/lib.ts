// Shared by the evidence runs. Test identities live in the Stellar CLI's own
// keystore, outside the repository. Their secrets are read into memory to sign
// and are never printed or written anywhere.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { setDefaultResultOrder } from "node:dns";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Account, Keypair, TransactionBuilder, contract, rpc, type Transaction } from "@stellar/stellar-sdk";

import { NETWORK, contractUrl, txUrl } from "../src/config/network";
import { formatUsdc } from "../src/lib/amount";
import { type Call, buildTx, fetchVaultState, server, simulate, withRetry } from "../src/lib/chain";
import { decodeErrorText, errorFromDiagnostics, errorName } from "../src/lib/errors";

// Node sometimes fails to reach the RPC server over IPv6.
setDefaultResultOrder("ipv4first");

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const OUT = resolve(ROOT, "evidence");

const cli = (...args: string[]) => execFileSync("stellar", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

/** A named Testnet identity, created the first time it is needed. */
export function identity(name: string): Keypair {
  try {
    cli("keys", "address", name);
  } catch {
    cli("keys", "generate", name, "--network", "testnet");
  }
  return Keypair.fromSecret(cli("keys", "secret", name));
}

export interface Entry {
  id: string;
  requirement: string;
  what: string;
  /** How the network treated it. "simulation" means it was refused before anything was sent. */
  result: "SUCCESS" | "FAILED on the ledger" | "REJECTED in simulation" | "READ";
  reason?: string;
  hash?: string;
  link?: string;
  ledger?: number;
  /** Ledger close time, UTC. */
  at?: string;
  signedBy?: string;
  spentBefore?: string;
  spentAfter?: string;
  note?: string;
}

export interface Report {
  network: "Stellar Testnet";
  startedAt: string;
  contracts: Record<string, string>;
  accounts: Record<string, string>;
  entries: Entry[];
}

export function save(file: string, report: unknown): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, file), `${JSON.stringify(report, null, 2)}\n`);
}

export function load<T>(file: string): T {
  return JSON.parse(readFileSync(resolve(OUT, file), "utf8")) as T;
}

export const spent = async (vault: string) => formatUsdc((await fetchVaultState(vault)).spent_today);

/** Simulates and signs a call now, to be sent later. `ahead` is how many transactions come before it. */
export async function signNow(kp: Keypair, call: Call, ahead = 0): Promise<Transaction> {
  const current = await withRetry(() => server.getAccount(kp.publicKey()));
  const tx = buildTx(new Account(kp.publicKey(), (BigInt(current.sequenceNumber()) + BigInt(ahead)).toString()), call);
  const sim = await withRetry(() => server.simulateTransaction(tx));
  if (rpc.Api.isSimulationError(sim)) throw new Error(`refused in simulation: ${errorName(errorFromDiagnostics(sim.events) ?? decodeErrorText(sim.error))}`);
  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(kp);
  return ready;
}

export interface Landed {
  hash: string;
  ok: boolean;
  ledger: number;
  at: string;
  reason?: string;
}

/** Sends a signed transaction and waits for the ledger's answer, success or failure. */
export async function land(tx: Transaction): Promise<Landed> {
  const hash = Buffer.from(tx.hash()).toString("hex");
  const sent = await withRetry(() => server.sendTransaction(TransactionBuilder.fromXDR(tx.toXDR(), NETWORK.passphrase)));
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
    throw new Error(`not accepted: ${sent.status} ${sent.errorResult?.result.type ?? ""}`);
  }
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await withRetry(() => server.getTransaction(hash));
    if (res.status === rpc.Api.GetTransactionStatus.NOT_FOUND) continue;
    const ok = res.status === rpc.Api.GetTransactionStatus.SUCCESS;
    const error = ok ? undefined : errorFromDiagnostics(res.diagnosticEventsXdr);
    const reason = ok ? undefined : error ? `${errorName(error)}${error.kind === "contract" || error.kind === "token" ? ` (error ${error.code}, ${error.kind === "contract" ? "vault" : "USDC"} contract)` : ""}` : "rejected by the network";
    return { hash, ok, ledger: res.ledger, at: new Date(res.createdAt * 1000).toISOString(), reason };
  }
  throw new Error(`no answer for ${hash}`);
}

/** Asks the network what a call would do, without sending it. */
export async function refusedInSimulation(call: Call, source: string): Promise<string | null> {
  const r = await simulate(call, source);
  if (r.ok) return null;
  const e = r.error;
  return e.kind === "unknown" ? e.raw.split("\n")[0].slice(0, 160) : `${errorName(e)}${e.kind === "contract" || e.kind === "token" ? ` (error ${e.code}, ${e.kind === "contract" ? "vault" : "USDC"} contract)` : ""}`;
}

/** The public functions of the code a vault runs, and whether that code is the one this repository deployed. */
export async function functionsOf(vault: string): Promise<Entry> {
  const wasm = await withRetry(() => server.getContractWasmByContractId(vault));
  const hash = createHash("sha256").update(wasm).digest("hex");
  const names = contract.Spec.fromWasm(new Uint8Array(wasm)).funcs().map((f) => f.name.toString()).sort();
  const deployed = JSON.parse(readFileSync(resolve(ROOT, "deployments/testnet.json"), "utf8")) as { walletWasmHash: string };
  if (hash !== deployed.walletWasmHash) throw new Error("the vault does not run the recorded code");
  return {
    id: "16",
    requirement: "Policy enforcement cannot be bypassed through supported contract-interaction paths",
    what: `The vault's code (SHA-256 ${hash}) has these functions and no others: ${names.join(", ")}. Only transfer moves USDC. There is no approve, withdraw, upgrade or owner change`,
    result: "READ",
  };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export { contractUrl, txUrl };
