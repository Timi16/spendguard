// Turns what the network says about a rejected call into something the app
// can explain.
//
// Two contracts can raise an error during a payment: the vault, and the USDC
// token it calls. Both number their errors from 1, and the numbers overlap
// (the token's #13 means "no trustline", the vault's #13 means "nothing to
// cancel"), so an error is only meaningful together with the contract that
// raised it.

import { Address, type xdr } from "@stellar/stellar-sdk";

import { NETWORK } from "../config/network";

/** Vault errors, from contracts/wallet/src/errors.rs. Numbers are never reused. */
export const CONTRACT_ERRORS: Record<number, string> = {
  1: "InvalidAmount",
  2: "ExceedsTxLimit",
  3: "ExceedsDailyLimit",
  4: "RecipientNotApproved",
  5: "InsufficientBalance",
  6: "SelfTransfer",
  7: "InvalidLimits",
  8: "RecipientExists",
  9: "RecipientNotFound",
  10: "RecipientListFull",
  11: "Overflow",
  12: "PendingListFull",
  13: "NothingPending",
  14: "InvalidDelay",
};

/** Errors of Stellar's built-in token contract (the USDC contract). */
export const TOKEN_ERRORS: Record<number, string> = {
  2: "OperationNotSupported",
  4: "Unauthorized",
  5: "Authentication",
  6: "AccountMissing",
  7: "AccountIsNotClassic",
  8: "NegativeAmount",
  9: "Allowance",
  10: "Balance",
  11: "BalanceDeauthorized",
  12: "TokenOverflow",
  13: "TrustlineMissing",
  14: "InsufficientAccountReserve",
  15: "TooManyAccountSubentries",
};

export type ChainError =
  | { kind: "contract"; code: number; name: string }
  /** Raised by the USDC token contract, not by the vault. */
  | { kind: "token"; code: number; name: string }
  /** The call was not authorized by the vault's owner. */
  | { kind: "auth" }
  /** Anything we could not match. `raw` is shown so it can be reported. */
  | { kind: "unknown"; raw: string };

/** Errors of the factory, from contracts/factory/src/lib.rs. */
export const FACTORY_ERRORS: Record<number, string> = { 1: "WalletExists" };

/** Builds the error for a code raised by `contractId` (vault unless it is the token or the factory). */
export function contractError(code: number, contractId?: string): ChainError {
  if (contractId && contractId === NETWORK.usdc) {
    return { kind: "token", code, name: TOKEN_ERRORS[code] ?? `TokenError${code}` };
  }
  if (contractId && contractId === NETWORK.factory && FACTORY_ERRORS[code]) {
    return { kind: "contract", code, name: FACTORY_ERRORS[code] };
  }
  return { kind: "contract", code, name: CONTRACT_ERRORS[code] ?? `Error${code}` };
}

/** Reads an error out of the text RPC returns for a failed simulation. */
export function decodeErrorText(raw: string): ChainError {
  // The event log lists diagnostic events newest first. The last error event
  // is where the failure started, and it names the contract that raised it.
  const origins = [...raw.matchAll(/contract:(C[A-Z2-7]{55}), topics:\[error, Error\(Contract, #(\d+)\)\]/g)];
  const origin = origins[origins.length - 1];
  if (origin) return contractError(Number(origin[2]), origin[1]);

  const contract = /Error\(Contract, #(\d+)\)/.exec(raw);
  if (contract) return contractError(Number(contract[1]));
  if (/Error\(Auth, /.test(raw)) return { kind: "auth" };
  return { kind: "unknown", raw: raw.length > 400 ? `${raw.slice(0, 400)}…` : raw };
}

export function errorName(error: ChainError): string {
  if (error.kind === "contract" || error.kind === "token") return error.name;
  if (error.kind === "auth") return "NotAuthorized";
  return "Unknown";
}

/** One line for lists and badges. */
export function errorSummary(error: ChainError): string {
  if (error.kind === "token") {
    switch (error.name) {
      case "TrustlineMissing":
        return "the recipient can't hold USDC yet: it has no USDC trustline";
      case "AccountMissing":
        return "the recipient account doesn't exist on Testnet yet";
      case "Balance":
        return "not enough USDC";
      case "BalanceDeauthorized":
        return "the USDC issuer has frozen this balance";
      case "InsufficientAccountReserve":
      case "TooManyAccountSubentries":
        return "the recipient account can't take on another balance";
      default:
        return "the USDC contract refused the transfer";
    }
  }
  switch (errorName(error)) {
    case "InvalidAmount":
      return "amount must be above zero";
    case "ExceedsTxLimit":
      return "over per-payment limit";
    case "ExceedsDailyLimit":
      return "over daily limit";
    case "RecipientNotApproved":
      return "recipient not approved";
    case "InsufficientBalance":
      return "not enough USDC in the vault";
    case "SelfTransfer":
      return "that is the vault's own address";
    case "InvalidLimits":
      return "limits are not valid";
    case "RecipientExists":
      return "recipient already on the list";
    case "RecipientNotFound":
      return "recipient is not on the list";
    case "RecipientListFull":
      return "recipient list is full";
    case "PendingListFull":
      return "too many recipients are waiting";
    case "NothingPending":
      return "nothing to cancel";
    case "InvalidDelay":
      return "delay is outside the allowed range";
    case "WalletExists":
      return "this wallet already has a vault";
    case "NotAuthorized":
      return "not signed by the vault's owner";
    default:
      return "rejected by the network";
  }
}

/** Looks through a failed transaction's diagnostics for the contract's error. */
export function errorFromDiagnostics(events: xdr.DiagnosticEvent[] | undefined): ChainError | undefined {
  let auth = false;
  const visit = (val: xdr.ScVal): number | undefined => {
    if (val.type === "scvError") {
      if (val.error.type === "sceContract") return val.error.contractCode;
      if (val.error.type === "sceAuth") auth = true;
      return undefined;
    }
    if (val.type === "scvVec") {
      for (const item of val.vec ?? []) {
        const found = visit(item);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  };
  // Diagnostic events are oldest first, so the first contract error is where
  // the failure started. It carries the id of the contract that raised it.
  // (RPC's simulation error text gives only the number, without the contract.)
  for (const event of events ?? []) {
    const body = event.event.body.v0;
    for (const val of [...body.topics, body.data]) {
      const code = visit(val);
      if (code !== undefined) {
        const id = event.event.contractId;
        return contractError(code, id ? Address.contract(id.toBytes()).toString() : undefined);
      }
    }
  }
  return auth ? { kind: "auth" } : undefined;
}

