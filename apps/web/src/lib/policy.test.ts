// Runs the same vectors as contracts/wallet/src/test/vectors.rs. If the
// contract's rules and this preview ever disagree, one of the two fails.

import { describe, expect, it } from "vitest";

import vectors from "../../../../packages/test-vectors/policy-vectors.json";
import { checkAll, evaluate, maxSendable, remaining, resetsAt } from "./policy";

describe("shared policy vectors", () => {
  it("has the full set", () => {
    expect(vectors.length).toBeGreaterThanOrEqual(30);
  });

  for (const v of vectors) {
    it(v.name, () => {
      const rules = { tx_limit: BigInt(v.tx_limit), daily_limit: BigInt(v.daily_limit), restrict: v.restrict };
      const stored = { day: BigInt(v.stored_day), spent: BigInt(v.stored_spent) };
      const now = BigInt(v.now);
      const req = {
        amount: BigInt(v.amount),
        balance: BigInt(v.balance),
        to_is_self: v.to_is_self,
        to_is_approved: v.to_is_approved,
      };

      expect(remaining(rules, stored, now)).toBe(BigInt(v.expect_remaining_before));
      const result = evaluate(rules, stored, now, req);
      if (result.ok) {
        expect(v.expect).toBe("ok");
        expect(result.spend.day).toBe(now / 86_400n);
        expect(result.spend.spent).toBe(BigInt(v.expect_spent!));
      } else {
        expect(result.error).toBe(v.expect);
      }

      // The receipt shows every rule. It must agree with the contract on
      // whether the payment goes through at all.
      const allPass = checkAll(rules, stored, now, req).every((c) => c.pass);
      if (result.ok) expect(allPass).toBe(true);
      else if (!["InvalidAmount", "Overflow"].includes(result.error)) expect(allPass).toBe(false);
    });
  }
});

describe("helpers", () => {
  const rules = { tx_limit: 500_000_000n, daily_limit: 2_000_000_000n, restrict: false };
  const day = 20_000n;
  const now = day * 86_400n + 36_000n;

  it("the most you can send is the smallest of balance, per-payment limit and what is left", () => {
    const stored = { day, spent: 1_400_000_000n }; // 140 spent, 60 left
    expect(maxSendable(rules, stored, now, 12_405_000_000n)).toBe(500_000_000n);
    expect(maxSendable(rules, { day, spent: 1_800_000_000n }, now, 12_405_000_000n)).toBe(200_000_000n);
    expect(maxSendable(rules, stored, now, 70_000_000n)).toBe(70_000_000n);
    expect(maxSendable(rules, { day, spent: 2_000_000_000n }, now, 12_405_000_000n)).toBe(0n);
  });

  it("the reset is the next UTC midnight", () => {
    expect(resetsAt(now)).toBe((day + 1n) * 86_400n);
    expect(resetsAt((day + 1n) * 86_400n - 1n)).toBe((day + 1n) * 86_400n);
    expect(resetsAt((day + 1n) * 86_400n)).toBe((day + 2n) * 86_400n);
  });
});
