import { useState } from "react";

import { useVault } from "../components/vaultContext";
import { HistoryTable } from "../components/HistoryTable";
import { Spinner } from "../components/ui";
import { useHistory } from "../hooks/queries";
import { dayUtc } from "../lib/format";
import type { HistoryRow } from "../lib/history";

const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "payments", label: "Payments", test: (r: HistoryRow) => r.kind === "payment" },
  { id: "deposits", label: "Deposits", test: (r: HistoryRow) => r.kind === "deposit" },
  { id: "problems", label: "Blocked and failed", test: (r: HistoryRow) => ["blocked", "failed", "expired", "unverifiable"].includes(r.status) },
  {
    id: "policy",
    label: "Policy changes",
    test: (r: HistoryRow) => ["limits", "restrict", "recipient_added", "recipient_removed", "change_cancelled"].includes(r.kind),
  },
] as const;

export default function Activity() {
  const { vault } = useVault();
  const history = useHistory(vault);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const active = FILTERS.find((f) => f.id === filter)!;
  const rows = history.data?.rows.filter(active.test) ?? [];

  return (
    <main className="main">
      <div className="between">
        <div>
          <h1 className="h1">Activity</h1>
          <div className="small muted" style={{ marginTop: 6 }}>Grouped by UTC day, the same day your daily limit uses.</div>
        </div>
        <div className="seg" role="radiogroup" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <section className="card" style={{ overflow: "hidden" }}>
        {history.isPending && <div className="pad"><Spinner label="Reading the vault's history from Stellar…" /></div>}
        {history.isError && (
          <div className="pad small">
            Couldn't load the history: {history.error.message}{" "}
            <button type="button" className="btn sm" onClick={() => void history.refetch()}>Retry</button>
          </div>
        )}
        {history.data && rows.length === 0 && (
          <div className="pad small muted">
            {filter === "all" ? "No activity yet. Payments, deposits and rule changes appear here with a link to the ledger." : "Nothing of this kind yet."}
          </div>
        )}
        {rows.length > 0 && <HistoryTable rows={rows} />}
        <div className="small muted" style={{ padding: "12px 20px", borderTop: "2px solid var(--ink)" }}>
          {history.data?.availableSince
            ? `On-chain history available since ${dayUtc(Math.floor(history.data.availableSince / 86_400))}, read from Stellar RPC. `
            : "On-chain history is read from Stellar RPC. "}
          Every status is checked against the ledger. Blocked attempts were never submitted and are kept in this browser only.
        </div>
      </section>
    </main>
  );
}
