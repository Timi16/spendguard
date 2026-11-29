// Events on the ledger never change, so the ones already read are kept in this
// browser. The list shows at once, and only newer ledgers are read again.

import { NETWORK } from "../config/network";
import type { HistoryRow } from "./history";

const MAX_ROWS = 500;
const key = (vault: string) => `spendguard.history.v1.${NETWORK.factory}.${vault}`;

export interface CachedHistory {
  /** On-chain rows as the events say, before "scheduled" or "cancelled" is worked out. */
  rows: HistoryRow[];
  /** Every ledger up to and including this one has been read. */
  upTo: number;
  availableSince?: number;
}

export function encode(value: CachedHistory): string {
  return JSON.stringify(value, (_, v: unknown) => (typeof v === "bigint" ? { $n: v.toString() } : v));
}

export function decode(text: string): CachedHistory | null {
  try {
    const value = JSON.parse(text, (_, v: unknown) => (typeof v === "object" && v !== null && "$n" in v ? BigInt(String(v.$n)) : v)) as CachedHistory;
    return Array.isArray(value.rows) && Number.isInteger(value.upTo) ? value : null;
  } catch {
    return null;
  }
}

export function readCache(vault: string): CachedHistory | null {
  try {
    const text = localStorage.getItem(key(vault));
    return text ? decode(text) : null;
  } catch {
    return null;
  }
}

export function writeCache(vault: string, value: CachedHistory): void {
  try {
    const newest = [...value.rows].sort((a, b) => b.at - a.at).slice(0, MAX_ROWS);
    localStorage.setItem(key(vault), encode({ ...value, rows: newest }));
  } catch {
    // Storage can be unavailable or full. Everything can be read again.
  }
}

/** Splits ledgers `from`..`to` (inclusive) into ranges the server scans in one request. */
export function ledgerWindows(from: number, to: number, size: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (let start = from; start <= to; start += size) out.push({ start, end: Math.min(start + size - 1, to) });
  return out;
}

/** Joins rows read at different times. The same event is kept once. */
export function mergeRows(...lists: HistoryRow[][]): HistoryRow[] {
  const byKey = new Map<string, HistoryRow>();
  for (const row of lists.flat()) byKey.set(row.key, row);
  return [...byKey.values()];
}
