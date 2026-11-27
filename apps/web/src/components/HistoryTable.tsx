import { Fragment } from "react";

import { formatExact, formatUsdc } from "../lib/amount";
import { errorSummary, type ChainError } from "../lib/errors";
import { dayUtc, short, timeUtc } from "../lib/format";
import type { HistoryRow } from "../lib/history";
import { getLabels } from "../lib/labels";
import { Badge, TxLink } from "./ui";

function nameOf(address: string | undefined, labels: Record<string, string>): string {
  if (!address) return "";
  return labels[address] ?? short(address);
}

function errorFromName(name: string | undefined): ChainError {
  if (!name) return { kind: "unknown", raw: "" };
  const token = ["TrustlineMissing", "AccountMissing", "Balance", "BalanceDeauthorized"].includes(name);
  return token ? { kind: "token", code: 0, name } : { kind: "contract", code: 0, name };
}

function describe(row: HistoryRow, labels: Record<string, string>): { what: string; detail?: string; amount: string } {
  const who = nameOf(row.party, labels);
  const addr = row.party ? short(row.party) : "";
  switch (row.kind) {
    case "payment":
      return { what: `Sent to ${who}`, detail: labels[row.party ?? ""] ? addr : undefined, amount: `${formatExact(row.amount ?? 0n)} USDC` };
    case "deposit":
      return { what: "Received", detail: `from ${addr}`, amount: `${formatExact(row.amount ?? 0n)} USDC` };
    case "limits": {
      const l = row.limits!;
      const raised = row.status === "scheduled" || row.status === "cancelled" || (row.effectiveAt ?? 0) > row.at;
      return {
        what: raised ? "Limit raise requested" : "Limits set",
        amount: `${formatUsdc(l.targetTx)} / ${formatUsdc(l.targetDaily)} USDC`,
        detail: "per payment / per day",
      };
    }
    case "restrict":
      return { what: row.enabled ? "Approved-only mode turned on" : "Approved-only mode turn-off requested", amount: "—" };
    case "recipient_added":
      return { what: `Recipient added: ${who}`, detail: labels[row.party ?? ""] ? addr : undefined, amount: "—" };
    case "recipient_removed":
      return { what: `Recipient removed: ${who}`, amount: "—" };
    case "change_cancelled":
      return {
        what: row.note === "Limits" ? "Cancelled a limit raise" : row.note === "Unrestrict" ? "Cancelled turning off approved-only mode" : `Cancelled adding ${who}`,
        amount: "—",
      };
    case "attempt": {
      const verb = row.method === "transfer" ? `Payment to ${who}` : row.method ?? "Change";
      return {
        what: row.status === "blocked" ? `Blocked: ${verb}` : `Failed: ${verb}`,
        detail: row.errorName ? errorSummary(errorFromName(row.errorName)) : undefined,
        amount: row.amount !== undefined ? `${formatExact(row.amount)} USDC` : "—",
      };
    }
  }
}

function StatusBadge({ row }: { row: HistoryRow }) {
  switch (row.status) {
    case "confirmed":
      return <Badge tone="ok">confirmed</Badge>;
    case "scheduled":
      return <Badge tone="warn">scheduled</Badge>;
    case "cancelled":
      return <Badge tone="neutral" icon="x">cancelled</Badge>;
    case "failed":
      return <Badge tone="bad">failed on-chain</Badge>;
    case "blocked":
      return <Badge tone="outline">blocked · not on-chain</Badge>;
    case "pending":
      return <Badge tone="warn">waiting for the ledger</Badge>;
    case "expired":
      return <Badge tone="neutral" icon="x">not executed · expired</Badge>;
    case "unverifiable":
      return <Badge tone="neutral" icon="alert">not verifiable any more</Badge>;
  }
}

export function HistoryTable({ rows, groupByDay = true }: { rows: HistoryRow[]; groupByDay?: boolean }) {
  const labels = getLabels();
  const spentByDay = new Map<number, bigint>();
  for (const r of rows) {
    if (r.kind === "payment" && r.status === "confirmed") {
      const d = Math.floor(r.at / 86_400);
      spentByDay.set(d, (spentByDay.get(d) ?? 0n) + (r.amount ?? 0n));
    }
  }
  // A day header goes above the first row of each UTC day.
  const items = rows.map((row, i) => {
    const day = Math.floor(row.at / 86_400);
    const previous = i > 0 ? Math.floor(rows[i - 1].at / 86_400) : null;
    return { row, day, header: groupByDay && day !== previous };
  });

  return (
    <div style={{ overflowX: "auto" }}>
      <table className="tbl">
        <thead>
          <tr>
            <th>Time (UTC)</th>
            <th>What</th>
            <th className="r">Amount</th>
            <th>Status</th>
            <th>Transaction</th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ row, day, header }) => {
            const d = describe(row, labels);
            return (
              <Fragment key={row.key}>
                {header && (
                  <tr>
                    <td className="day" colSpan={5}>
                      {dayUtc(day)} (UTC) · {formatUsdc(spentByDay.get(day) ?? 0n)} USDC sent
                    </td>
                  </tr>
                )}
                <tr>
                  <td>{timeUtc(row.at)}</td>
                  <td>
                    <span className="who">{d.what}</span>
                    {d.detail && <span className="muted"> · {d.detail}</span>}
                  </td>
                  <td className="r">{d.amount}</td>
                  <td><StatusBadge row={row} /></td>
                  <td>{row.hash ? <TxLink hash={row.hash} /> : <span className="muted">—</span>}</td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
