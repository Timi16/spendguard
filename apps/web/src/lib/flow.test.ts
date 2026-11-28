import { describe, expect, it } from "vitest";

import { flowResult, reasonText } from "./flow";

const contract = { kind: "contract", code: 3, name: "ExceedsDailyLimit" } as const;
const token = { kind: "token", code: 13, name: "TrustlineMissing" } as const;
const unknown = { kind: "unknown", raw: "fetch failed" } as const;

describe("what a finished transaction means", () => {
  it("is done only when the ledger confirmed it", () => {
    expect(flowResult({ kind: "confirmed", hash: "h", ledger: 1, returnValue: undefined })).toBe("done");
  });

  it("never calls an unknown outcome a failure", () => {
    expect(flowResult({ kind: "timeout", hash: "h" })).toBe("unknown");
    expect(flowResult({ kind: "expired", hash: "h" })).toBe("expired");
  });

  it("says the vault refused it, before signing or on the ledger", () => {
    expect(flowResult({ kind: "blocked", error: contract })).toBe("blocked");
    expect(flowResult({ kind: "blocked", error: token })).toBe("blocked");
    expect(flowResult({ kind: "failed", hash: "h", error: contract })).toBe("blocked");
  });

  it("tells a network problem apart from a refusal", () => {
    expect(flowResult({ kind: "blocked", error: unknown })).toBe("unready");
    expect(flowResult({ kind: "failed", hash: "h", error: unknown })).toBe("failed");
    expect(flowResult({ kind: "failed", hash: "h", error: token })).toBe("failed");
  });

  it("says the person cancelled only when they did", () => {
    expect(flowResult({ kind: "cancelled", message: "The user rejected this request." })).toBe("cancelled");
    expect(flowResult({ kind: "cancelled", message: "Cancelled in SpendGuard" })).toBe("cancelled");
    expect(flowResult({ kind: "cancelled", message: "Varial is not connected" })).toBe("unsigned");
    expect(flowResult({ kind: "cancelled", message: "Your wallet signed for Stellar mainnet, so nothing was sent." })).toBe("unsigned");
  });

  it("writes reasons as sentences", () => {
    expect(reasonText(contract)).toBe("Over daily limit.");
    expect(reasonText({ kind: "unknown", raw: "It broke." })).toBe("It broke.");
  });
});
