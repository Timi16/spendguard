// The vault's history. Contract events on the ledger are the source of truth.
// The browser's journal only adds what can never be an event (see journal.ts),
// and every status shown for a journal entry is read back from the network.

import { rpc, scValToNative, xdr } from "@stellar/stellar-sdk";

import { NETWORK } from "../config/network";
import { addressVal, server, withRetry } from "./chain";
import { type ChainError, errorName } from "./errors";
import { type CachedHistory, ledgerWindows, mergeRows, readCache, writeCache } from "./historyCache";
import { type JournalEntry, journalFor } from "./journal";
import { lookupTransaction } from "./tx";

export type RowStatus =
  | "confirmed"
  /** A change that loosens the rules and has not come into force yet. */
  | "scheduled"
  /** A scheduled change that was cancelled or replaced before it came into force. */
  | "cancelled"
  /** Recorded on the ledger as failed. */
  | "failed"
  /** Stopped before anything was signed. Never on the ledger. */
  | "blocked"
  /** Submitted from this browser moments ago; the ledger has not answered yet. */
  | "pending"
  /** Submitted, but its time window passed without it reaching the ledger. */
  | "expired"
  /** Submitted from this browser, but the network no longer has the record. */
  | "unverifiable";

export type RowKind =
  | "payment"
  | "deposit"
  | "limits"
  | "restrict"
  | "recipient_added"
  | "recipient_removed"
  | "change_cancelled"
  | "attempt";

export interface HistoryRow {
  key: string;
  kind: RowKind;
  status: RowStatus;
  /** Unix seconds. Ledger close time for on-chain rows. */
  at: number;
  hash?: string;
  amount?: bigint;
  /** The other party: recipient of a payment, sender of a deposit, or the recipient changed. */
  party?: string;
  /** Limits rows: the limits in force right after, and the ones asked for. */
  limits?: { activeTx: bigint; activeDaily: bigint; targetTx: bigint; targetDaily: bigint };
  enabled?: boolean;
  effectiveAt?: number;
  /** Attempt rows: what was tried and why it did not go through. */
  method?: string;
  errorName?: string;
  note?: string;
}

export interface History {
  rows: HistoryRow[];
  /** Close time of the oldest ledger the RPC server still has. */
  availableSince: number | undefined;
}

const sym = (name: string) => xdr.ScVal.scvSymbol(name).toXDR("base64");
const PAGE = 200;
const MAX_PAGES = 30;
/** How many ledgers the server looks through in one request. */
const SCAN = 10_000;
const OVERLAP = 20;

function eventName(event: rpc.Api.EventResponse): string {
  try {
    return String(scValToNative(event.topic[0]));
  } catch {
    return "";
  }
}

function toRow(event: rpc.Api.EventResponse, vault: string): HistoryRow | undefined {
  const at = Math.floor(new Date(event.ledgerClosedAt).getTime() / 1000);
  const base = { key: event.id, at, hash: event.txHash };
  const name = eventName(event);
  const fromVault = event.contractId?.toString() === vault;

  if (!fromVault) {
    // A USDC transfer into the vault.
    if (name !== "transfer") return undefined;
    const value = scValToNative(event.value) as bigint | { amount: bigint };
    const amount = typeof value === "bigint" ? value : value.amount;
    return { ...base, kind: "deposit", status: "confirmed", amount, party: String(scValToNative(event.topic[1])) };
  }

  const data = scValToNative(event.value) as Record<string, unknown>;
  const topicAddress = () => String(scValToNative(event.topic[1]));
  const effectiveAt = () => Number(data.effective_at as bigint);
  switch (name) {
    case "payment":
      return { ...base, kind: "payment", status: "confirmed", amount: data.amount as bigint, party: topicAddress() };
    case "limits_set":
      return {
        ...base,
        kind: "limits",
        status: "confirmed",
        effectiveAt: effectiveAt(),
        limits: {
          activeTx: data.active_tx_limit as bigint,
          activeDaily: data.active_daily_limit as bigint,
          targetTx: data.target_tx_limit as bigint,
          targetDaily: data.target_daily_limit as bigint,
        },
      };
    case "restrict_set":
      return { ...base, kind: "restrict", status: "confirmed", enabled: Boolean(data.enabled), effectiveAt: effectiveAt() };
    case "recipient_added":
      return { ...base, kind: "recipient_added", status: "confirmed", party: topicAddress(), effectiveAt: effectiveAt() };
    case "recipient_removed":
      return { ...base, kind: "recipient_removed", status: "confirmed", party: topicAddress() };
    case "pending_cancelled": {
      const kind = data.kind as unknown[];
      return {
        ...base,
        kind: "change_cancelled",
        status: "confirmed",
        note: String(kind[0]),
        party: kind[1] ? String(kind[1]) : undefined,
      };
    }
    default:
      return undefined;
  }
}

/**
 * Marks changes that are still waiting as "scheduled", and ones that were
 * cancelled or replaced before they came into force as "cancelled".
 * `rows` must be oldest first.
 */
function settleScheduled(rows: HistoryRow[], now: number): void {
  rows.forEach((row, i) => {
    if (row.effectiveAt === undefined || row.effectiveAt <= row.at) return;
    const later = rows.slice(i + 1).filter((r) => r.at < row.effectiveAt!);
    let superseded = false;
    if (row.kind === "limits") {
      superseded = later.some((r) => r.kind === "limits" || (r.kind === "change_cancelled" && r.note === "Limits"));
    } else if (row.kind === "restrict") {
      superseded = later.some((r) => r.kind === "restrict" || (r.kind === "change_cancelled" && r.note === "Unrestrict"));
    } else if (row.kind === "recipient_added") {
      superseded = later.some(
        (r) =>
          r.party === row.party &&
          (r.kind === "recipient_removed" || (r.kind === "change_cancelled" && r.note === "Recipient")),
      );
    }
    if (superseded) row.status = "cancelled";
    else if (row.effectiveAt > now) row.status = "scheduled";
  });
}

/** Reads one range of ledgers, following the cursor if a page is full. */
async function readWindow(filters: rpc.Api.EventFilter[], vault: string, start: number, end: number | undefined): Promise<{ rows: HistoryRow[]; latest: number; oldestAt: number | undefined }> {
  const rows: HistoryRow[] = [];
  let cursor: string | undefined;
  let latest = 0;
  let oldestAt: number | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await withRetry(() =>
      server.getEvents(
        cursor
          ? { filters, cursor, limit: PAGE }
          : { filters, startLedger: start, ...(end === undefined ? {} : { endLedger: end + 1 }), limit: PAGE },
      ),
    );
    latest = res.latestLedger;
    oldestAt ??= res.oldestLedgerCloseTime ? Number(res.oldestLedgerCloseTime) : undefined;
    for (const event of res.events) {
      const row = toRow(event, vault);
      if (row) rows.push(row);
    }
    // A page that is not full means the whole range was scanned.
    if (res.events.length < PAGE || !res.cursor || res.cursor === cursor) break;
    cursor = res.cursor;
  }
  return { rows, latest, oldestAt };
}

async function chainRows(vault: string): Promise<CachedHistory> {
  const health = await withRetry(() => server.getHealth());
  const known = readCache(vault);
  const oldest = Math.max(health.oldestLedger + 1, NETWORK.deployedAtLedger);
  const from = Math.max(oldest, known ? known.upTo + 1 : 0);
  const filters: rpc.Api.EventFilter[] = [
    { type: "contract", contractIds: [vault] },
    {
      type: "contract",
      contractIds: [NETWORK.usdc],
      topics: [[sym("transfer"), "*", addressVal(vault).toXDR("base64"), "**"]],
    },
  ];
  // The server scans a bounded range per request, so the ranges are read side
  // by side. The last one is open-ended, to include the newest ledgers.
  const windows = ledgerWindows(from, Math.max(from, health.latestLedger), SCAN);
  const parts = await Promise.all(
    windows.map((w, i) => readWindow(filters, vault, w.start, i === windows.length - 1 ? undefined : w.end)),
  );
  const last = parts[parts.length - 1];
  const result: CachedHistory = {
    rows: mergeRows(known?.rows ?? [], ...parts.map((p) => p.rows)),
    // The servers behind the address can be a few ledgers apart, so the newest
    // ledgers are always read again.
    upTo: Math.max(from - 1, last.latest - OVERLAP),
    availableSince: parts[0].oldestAt,
  };
  writeCache(vault, result);
  return result;
}

/** What this browser already knows, for showing straight away. */
export function rememberedHistory(vault: string): History | undefined {
  const known = readCache(vault);
  if (!known || known.rows.length === 0) return undefined;
  const rows = known.rows.map((r) => ({ ...r })).sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
  settleScheduled(rows, Math.floor(Date.now() / 1000));
  return { rows: rows.reverse(), availableSince: known.availableSince };
}

/** How long after submission a transaction can still land (its window plus margin). */
const LANDING_WINDOW_SECS = 110;

async function journalRow(
  entry: JournalEntry,
  onChain: Set<string>,
  availableSince: number | undefined,
): Promise<HistoryRow | undefined> {
  const base: HistoryRow = {
    key: `journal-${entry.id}`,
    kind: "attempt",
    status: "blocked",
    at: entry.at,
    method: entry.method,
    party: entry.to,
    amount: entry.amount ? BigInt(entry.amount) : undefined,
    errorName: entry.errorName,
    note: entry.note,
  };
  if (entry.kind === "blocked") return base;
  if (!entry.hash || onChain.has(entry.hash)) return undefined; // already shown as an event

  try {
    const result = await lookupTransaction(entry.hash);
    if (result.status === "failed") {
      return { ...base, status: "failed", at: result.at, hash: entry.hash, errorName: errorName(result.error) };
    }
    if (result.status === "success") return undefined; // succeeded; its events tell the story
    const now = Math.floor(Date.now() / 1000);
    if (entry.at + LANDING_WINDOW_SECS > now) return { ...base, status: "pending", hash: entry.hash };
    // Not found, its window has passed, and the server's history covers that
    // time: it never executed.
    if (availableSince !== undefined && entry.at > availableSince) return { ...base, status: "expired", hash: entry.hash };
    return { ...base, status: "unverifiable", hash: entry.hash };
  } catch {
    return { ...base, status: "unverifiable", hash: entry.hash };
  }
}

export async function loadHistory(vault: string): Promise<History> {
  const { rows: raw, availableSince } = await chainRows(vault);
  const rows = raw.map((r) => ({ ...r }));
  rows.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
  settleScheduled(rows, Math.floor(Date.now() / 1000));

  const onChain = new Set(rows.map((r) => r.hash).filter((h): h is string => Boolean(h)));
  const extra = await Promise.all(journalFor(vault).map((entry) => journalRow(entry, onChain, availableSince)));
  for (const row of extra) if (row) rows.push(row);

  rows.sort((a, b) => b.at - a.at || b.key.localeCompare(a.key));
  return { rows, availableSince };
}

export type { ChainError };
