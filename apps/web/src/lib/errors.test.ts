import { describe, expect, it } from "vitest";

import { NETWORK } from "../config/network";
import { contractError, decodeErrorText, errorName, errorSummary } from "./errors";

// The first text is what Stellar RPC returned for a real rejected simulation.
const REAL_SIMULATION_ERROR = `HostError: Error(Contract, #2)

Event log (newest first):
   0: [Diagnostic Event] contract:CCUMOQAKZN6ZKS2CRWEYORKANNK2FYJEPXGUMXTH35Y2N3G4WNZPWDNA, topics:[error, Error(Contract, #2)], data:"escalating Ok(ScErrorType::Contract) frame-exit to Err"
   1: [Diagnostic Event] topics:[fn_call, CCUMOQAKZN6ZKS2CRWEYORKANNK2FYJEPXGUMXTH35Y2N3G4WNZPWDNA, transfer], data:[GAEV3CFBXMVNYTBQQ3HHX2LZ42WMDXF67SUOUXRAJXGSRFO4V6XSEI25, 750000000]`;

describe("decodeErrorText", () => {
  it("reads the contract's error number", () => {
    const e = decodeErrorText(REAL_SIMULATION_ERROR);
    expect(e).toEqual({ kind: "contract", code: 2, name: "ExceedsTxLimit" });
    expect(errorName(e)).toBe("ExceedsTxLimit");
    expect(errorSummary(e)).toBe("over per-payment limit");
  });

  it("knows every documented code", () => {
    const names = [
      "InvalidAmount", "ExceedsTxLimit", "ExceedsDailyLimit", "RecipientNotApproved",
      "InsufficientBalance", "SelfTransfer", "InvalidLimits", "RecipientExists",
      "RecipientNotFound", "RecipientListFull", "Overflow", "PendingListFull",
      "NothingPending", "InvalidDelay",
    ];
    names.forEach((name, i) => {
      expect(decodeErrorText(`HostError: Error(Contract, #${i + 1})`)).toEqual({
        kind: "contract",
        code: i + 1,
        name,
      });
    });
  });

  it("keeps an unknown code visible instead of guessing", () => {
    expect(decodeErrorText("Error(Contract, #99)")).toEqual({ kind: "contract", code: 99, name: "Error99" });
  });

  it("recognises a missing authorization", () => {
    expect(decodeErrorText("HostError: Error(Auth, InvalidAction)")).toEqual({ kind: "auth" });
  });

  it("passes anything else through, shortened", () => {
    const e = decodeErrorText("x".repeat(1000));
    expect(e.kind).toBe("unknown");
    expect(e.kind === "unknown" && e.raw.length).toBeLessThan(410);
  });
});

describe("errors raised by the USDC token", () => {
  const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
  const VAULT = "CCUMOQAKZN6ZKS2CRWEYORKANNK2FYJEPXGUMXTH35Y2N3G4WNZPWDNA";

  it("are told apart from vault errors with the same number", () => {
    // The token's #13 is "no trustline"; the vault's #13 is "nothing to cancel".
    const raw = `HostError: Error(Contract, #13)

Event log (newest first):
   0: [Diagnostic Event] contract:${VAULT}, topics:[error, Error(Contract, #13)], data:"escalating error to VM trap from failed host function call: call"
   1: [Diagnostic Event] contract:${USDC}, topics:[error, Error(Contract, #13)], data:"trustline entry is missing for account"
   2: [Diagnostic Event] topics:[fn_call, ${USDC}, transfer], data:[${VAULT}, GBRT, 300000000]`;
    const e = decodeErrorText(raw);
    expect(e).toEqual({ kind: "token", code: 13, name: "TrustlineMissing" });
    expect(errorSummary(e)).toMatch(/no USDC trustline/);
  });

  it("an error the vault raises itself stays a vault error", () => {
    const raw = `HostError: Error(Contract, #13)
   0: [Diagnostic Event] contract:${VAULT}, topics:[error, Error(Contract, #13)], data:"x"`;
    expect(decodeErrorText(raw)).toEqual({ kind: "contract", code: 13, name: "NothingPending" });
  });
});

describe("the factory's own errors", () => {
  it("are not mistaken for the vault's", () => {
    expect(contractError(1, NETWORK.factory)).toEqual({ kind: "contract", code: 1, name: "WalletExists" });
    expect(contractError(1)).toEqual({ kind: "contract", code: 1, name: "InvalidAmount" });
    expect(errorSummary(contractError(1, NETWORK.factory))).toBe("this wallet already has a vault");
  });
});
