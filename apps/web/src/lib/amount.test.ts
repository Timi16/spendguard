import { describe, expect, it } from "vitest";

import { formatExact, formatUsdc, parseUsdc, toInput, toStellarAmount, UNIT, usdc, formatShort } from "./amount";

describe("parseUsdc", () => {
  it("reads whole and decimal amounts exactly", () => {
    expect(parseUsdc("30")).toEqual({ ok: true, value: 300_000_000n });
    expect(parseUsdc("30.5")).toEqual({ ok: true, value: 305_000_000n });
    expect(parseUsdc(" 1,240.50 ")).toEqual({ ok: true, value: 12_405_000_000n });
    expect(parseUsdc(".5")).toEqual({ ok: true, value: 5_000_000n });
    expect(parseUsdc("50.")).toEqual({ ok: true, value: 500_000_000n });
  });

  it("keeps all seven decimal places", () => {
    expect(parseUsdc("0.0000001")).toEqual({ ok: true, value: 1n });
    expect(parseUsdc("50.0000001")).toEqual({ ok: true, value: 500_000_001n });
    expect(parseUsdc("12.3456789")).toEqual({ ok: true, value: 123_456_789n });
  });

  it("never goes through floating point", () => {
    // 0.1 + 0.2 is not 0.3 in floating point; here each is exact.
    const a = parseUsdc("0.1");
    const b = parseUsdc("0.2");
    expect(a.ok && b.ok && a.value + b.value).toBe(3_000_000n);
    // 2^53 + 1 base units: past the point where a float would lose the last digit.
    expect(parseUsdc("900719925.4740993")).toEqual({ ok: true, value: 9_007_199_254_740_993n });
  });

  it("rejects more than seven decimals instead of rounding", () => {
    expect(parseUsdc("1.00000001")).toEqual({ ok: false, reason: "decimals" });
  });

  it("rejects amounts no Stellar balance could hold", () => {
    expect(parseUsdc("922337203685.4775807")).toEqual({ ok: true, value: 9_223_372_036_854_775_807n });
    expect(parseUsdc("922337203685.4775808")).toEqual({ ok: false, reason: "too_large" });
    expect(parseUsdc("1" + "0".repeat(40))).toEqual({ ok: false, reason: "too_large" });
  });

  it("rejects empty, zero and malformed input", () => {
    expect(parseUsdc("")).toEqual({ ok: false, reason: "empty" });
    expect(parseUsdc("   ")).toEqual({ ok: false, reason: "empty" });
    expect(parseUsdc("0")).toEqual({ ok: false, reason: "zero" });
    expect(parseUsdc("0.0000000")).toEqual({ ok: false, reason: "zero" });
    for (const bad of ["-5", "abc", "1.2.3", "1e5", ".", "5 USDC", "+5", "0x10"]) {
      expect(parseUsdc(bad), bad).toEqual({ ok: false, reason: "format" });
    }
  });
});

describe("formatting", () => {
  it("shows the exact ledger amount with seven decimals", () => {
    expect(formatExact(300_000_000n)).toBe("30.0000000");
    expect(formatExact(1n)).toBe("0.0000001");
    expect(formatExact(12_405_000_000n)).toBe("1,240.5000000");
    expect(formatExact(0n)).toBe("0.0000000");
  });

  it("shows at least two decimals and never rounds", () => {
    expect(formatUsdc(300_000_000n)).toBe("30.00");
    expect(formatUsdc(305_000_000n)).toBe("30.50");
    expect(formatUsdc(500_000_001n)).toBe("50.0000001");
    expect(formatUsdc(12_405_000_000n)).toBe("1,240.50");
    expect(formatUsdc(1_000_000n * UNIT)).toBe("1,000,000.00");
  });

  it("round-trips through the input form", () => {
    for (const text of ["50", "12.5", "0.0000001", "1240.5"]) {
      const parsed = parseUsdc(text);
      expect(parsed.ok && toInput(parsed.value)).toBe(text);
    }
    expect(toStellarAmount(usdc(100))).toBe("100.0000000");
  });
});

describe("formatShort", () => {
  it("drops only empty decimals, never rounds", () => {
    expect(formatShort(500_000_000n)).toBe("50");
    expect(formatShort(10_000_000_000n)).toBe("1,000");
    expect(formatShort(502_500_000n)).toBe("50.25");
    expect(formatShort(500_000_001n)).toBe("50.0000001");
    expect(formatShort(0n)).toBe("0");
  });
});
