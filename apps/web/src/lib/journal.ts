// A small log, kept in this browser, of things that can never appear as
// contract events: payments blocked before anything was signed, and
// transactions that failed on-chain (a failed transaction emits no events).
//
// The journal never decides a status. For a submitted transaction it stores
// the hash only, and the status shown is always read back from the network.

const KEY = "spendguard.journal.v1";
const MAX_ENTRIES = 200;

export interface JournalEntry {
  id: string;
  vault: string;
  /** Unix seconds, from this device's clock. */
  at: number;
  /** "blocked": stopped at simulation, never submitted. "submitted": has a hash. */
  kind: "blocked" | "submitted";
  method: string;
  /** Short description of what was attempted, e.g. recipient and amount. */
  to?: string;
  amount?: string;
  note?: string;
  errorName?: string;
  hash?: string;
}

function read(): JournalEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as JournalEntry[]) : [];
  } catch {
    return [];
  }
}

export function journalFor(vault: string): JournalEntry[] {
  return read().filter((e) => e.vault === vault);
}

export function addJournal(entry: Omit<JournalEntry, "id" | "at">): void {
  const all = read();
  all.unshift({
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: Math.floor(Date.now() / 1000),
  });
  try {
    localStorage.setItem(KEY, JSON.stringify(all.slice(0, MAX_ENTRIES)));
  } catch {
    // Storage can be unavailable. The journal is a convenience, not a record.
  }
}
