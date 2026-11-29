import { describe, expect, it } from "vitest";

import type { HistoryRow } from "./history";
import { decode, encode, ledgerWindows, mergeRows } from "./historyCache";

const row = (key: string, at = 1): HistoryRow => ({ key, kind: "payment", status: "confirmed", at, hash: "h", amount: 400_000_001n, party: "G" });

describe("history kept in the browser", () => {
  it("comes back exactly, amounts included", () => {
    const value = { rows: [row("a"), { ...row("b"), limits: { activeTx: 1n, activeDaily: 2n, targetTx: 3n, targetDaily: 9_223_372_036_854_775_807n } }], upTo: 42, availableSince: 7 };
    expect(decode(encode(value))).toEqual(value);
  });

  it("ignores anything unreadable", () => {
    for (const text of ["", "{", "null", "{}", '{"rows":1,"upTo":2}', '{"rows":[]}']) expect(decode(text)).toBeNull();
  });

  it("keeps an event once, however often it is read", () => {
    expect(mergeRows([row("a"), row("b")], [row("b"), row("c")]).map((r) => r.key)).toEqual(["a", "b", "c"]);
  });
});

describe("ledger windows", () => {
  it("covers every ledger exactly once", () => {
    const w = ledgerWindows(100, 25_350, 10_000);
    expect(w).toEqual([{ start: 100, end: 10_099 }, { start: 10_100, end: 20_099 }, { start: 20_100, end: 25_350 }]);
  });

  it("is empty when there is nothing new", () => {
    expect(ledgerWindows(11, 10, 10_000)).toEqual([]);
    expect(ledgerWindows(10, 10, 10_000)).toEqual([{ start: 10, end: 10 }]);
  });
});
