import { useState } from "react";

import { Guard } from "../art/Scene";
import { HistoryList } from "../components/HistoryList";
import { useVault } from "../components/vaultContext";
import { Spinner } from "../components/ui";
import { useHistory } from "../hooks/queries";
import { useNow } from "../hooks/useNow";
import { useTitle } from "../hooks/useTitle";
import { dayUtc } from "../lib/format";
import type { HistoryRow } from "../lib/history";

const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "payments", label: "Payments", test: (r: HistoryRow) => r.kind === "payment" },
  { id: "added", label: "Added", test: (r: HistoryRow) => r.kind === "deposit" },
  { id: "problems", label: "Blocked", test: (r: HistoryRow) => r.kind === "attempt" && r.status !== "pending" },
  { id: "rules", label: "Rules", test: (r: HistoryRow) => ["limits", "restrict", "recipient_added", "recipient_removed", "change_cancelled"].includes(r.kind) },
] as const;

export default function Activity() {
  useTitle("Activity");
  const { vault } = useVault();
  const now = useNow();
  const history = useHistory(vault);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const all = history.data?.rows ?? [];
  const rows = all.filter(FILTERS.find((f) => f.id === filter)!.test);

  return (
    <main className="app">
      <div className="wrap">
        <div className="row sp">
          <h1>Activity</h1>
          <div className="seg" role="radiogroup" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
            ))}
          </div>
        </div>
        <section className="card list">
          {history.isPending && <div className="pad"><Spinner label="Reading from Stellar…" /></div>}
          {history.isError && <div className="pad row sp"><span>Couldn't load your activity.</span><button type="button" className="btn sm" onClick={() => void history.refetch()}>Try again</button></div>}
          {history.data && rows.length === 0 && <div className="empty"><Guard mood="idle" width={64} /><span>{filter === "all" ? "Nothing yet." : "Nothing here."}</span></div>}
          {rows.length > 0 && <HistoryList rows={rows} all={all} now={now} />}
        </section>
        <p className="small muted">
          {history.data?.availableSince ? `Goes back to ${dayUtc(Math.floor(history.data.availableSince / 86_400))}. ` : ""}
          Blocked payments never reach Stellar, so they are kept in this browser only.
        </p>
      </div>
    </main>
  );
}
