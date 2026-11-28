import { Fragment, type ReactNode } from "react";

import { txUrl } from "../config/network";
import { formatShort, formatUsdc } from "../lib/amount";
import { errorSummary, type ChainError } from "../lib/errors";
import { countdown, dateTimeUtc, dayUtc, short, timeUtc } from "../lib/format";
import type { HistoryRow } from "../lib/history";
import { getLabels } from "../lib/labels";
import { Icon, type IconName } from "./Icon";

type Labels = Record<string, string>;
type Colour = "lime" | "sky" | "pink" | "tomato" | "";

const nameOf = (address: string | undefined, labels: Labels) => (address ? (labels[address] ?? short(address)) : "");

function errorFromName(name: string): ChainError {
  const token = ["TrustlineMissing", "AccountMissing", "Balance", "BalanceDeauthorized"].includes(name);
  return token ? { kind: "token", code: 0, name } : { kind: "contract", code: 0, name };
}

const METHODS: Record<string, string> = {
  set_limits: "Limit change",
  set_restriction: "List-only change",
  add_recipient: "Adding someone",
  remove_recipient: "Removing someone",
};

interface Line {
  icon: IconName;
  colour: Colour;
  what: string;
  detail?: string;
  amount?: string;
}

function describe(row: HistoryRow, labels: Labels): Line {
  const who = nameOf(row.party, labels);
  switch (row.kind) {
    case "payment":
      return { icon: "send", colour: "lime", what: `Sent to ${who}`, amount: `−${formatUsdc(row.amount ?? 0n)}` };
    case "deposit":
      return { icon: "deposit", colour: "sky", what: "Added USDC", detail: `from ${who}`, amount: `+${formatUsdc(row.amount ?? 0n)}` };
    case "limits": {
      const l = row.limits!;
      // Only the part that has to wait is waiting; the rest applied at once.
      const txWaits = l.activeTx !== l.targetTx;
      const dailyWaits = l.activeDaily !== l.targetDaily;
      if (txWaits && !dailyWaits) return { icon: "sliders", colour: "pink", what: `Payment limit to ${formatShort(l.targetTx)}`, detail: `daily limit ${formatShort(l.activeDaily)}` };
      if (dailyWaits && !txWaits) return { icon: "sliders", colour: "pink", what: `Daily limit to ${formatShort(l.targetDaily)}`, detail: `payment limit ${formatShort(l.activeTx)}` };
      return { icon: "sliders", colour: "pink", what: `Limits to ${formatShort(l.targetTx)} a payment, ${formatShort(l.targetDaily)} a day` };
    }
    case "restrict":
      return { icon: "sliders", colour: "pink", what: row.enabled ? "Only pay my list: on" : "Only pay my list: off" };
    case "recipient_added":
      return { icon: "sliders", colour: "pink", what: `Added ${who} to your list` };
    case "recipient_removed":
      return { icon: "sliders", colour: "pink", what: `Removed ${who} from your list` };
    case "change_cancelled":
      return {
        icon: "sliders",
        colour: "",
        what: row.note === "Limits" ? "Cancelled a limit change" : row.note === "Unrestrict" ? "Kept only-pay-my-list on" : `Cancelled adding ${who}`,
      };
    case "attempt": {
      const tried = row.method === "transfer" ? `payment to ${who}` : (METHODS[row.method ?? ""] ?? "change").toLowerCase();
      const verb = row.status === "blocked" ? "Blocked" : row.status === "pending" ? "Checking" : row.status === "unverifiable" ? "Can't verify" : "Failed";
      return {
        icon: row.status === "pending" ? "clock" : "x",
        colour: row.status === "pending" ? "sky" : "tomato",
        what: `${verb}: ${tried}`,
        detail: row.errorName ? errorSummary(errorFromName(row.errorName)) : undefined,
        amount: row.amount !== undefined ? formatUsdc(row.amount) : undefined,
      };
    }
  }
}

function statusText(row: HistoryRow, now: number): string {
  switch (row.status) {
    case "confirmed":
      return row.kind === "payment" ? "Sent" : row.kind === "deposit" ? "Received" : "Done";
    case "scheduled":
      return `In ${countdown((row.effectiveAt ?? now) - now)}`;
    case "cancelled":
      return "Cancelled";
    case "failed":
      return "Failed";
    case "blocked":
    case "expired":
      return "Not sent";
    case "pending":
      return "Waiting";
    case "unverifiable":
      return "Unknown";
  }
}

function dayName(day: number, now: number): string {
  const today = Math.floor(now / 86_400);
  return day === today ? "Today" : day === today - 1 ? "Yesterday" : dayUtc(day);
}

export function HistoryList({ rows, all = rows, now, groupByDay = true }: { rows: HistoryRow[]; /** Every row, so a day's total is right even when the list is filtered. */ all?: HistoryRow[]; now: number; groupByDay?: boolean }) {
  const labels = getLabels();
  const spentByDay = new Map<number, bigint>();
  for (const r of all) {
    if (r.kind === "payment" && r.status === "confirmed") {
      const d = Math.floor(r.at / 86_400);
      spentByDay.set(d, (spentByDay.get(d) ?? 0n) + (r.amount ?? 0n));
    }
  }
  return (
    <div>
      {rows.map((row, i) => {
        const day = Math.floor(row.at / 86_400);
        const header = groupByDay && (i === 0 || Math.floor(rows[i - 1].at / 86_400) !== day);
        const line = describe(row, labels);
        const status = statusText(row, now);
        const pill: ReactNode = row.hash ? (
          <a className="pill" href={txUrl(row.hash)} target="_blank" rel="noreferrer" aria-label={`${status}: see it on Stellar`}>
            {status} <Icon name="send" size={11} />
          </a>
        ) : (
          <span className="pill">{status}</span>
        );
        return (
          <Fragment key={row.key}>
            {header && (
              <div className="day">
                <span>{dayName(day, now)} <span className="day-utc">UTC</span></span>
                <span>{formatShort(spentByDay.get(day) ?? 0n)} sent</span>
              </div>
            )}
            <div className="li">
              <span className={`ico ${line.colour}`}><Icon name={line.icon} size={18} /></span>
              <div className="li-main">
                <b>{line.what}</b>
                <span className="small muted" title={dateTimeUtc(row.at)}>
                  {groupByDay ? timeUtc(row.at).slice(0, 5) : `${dayName(day, now)} ${timeUtc(row.at).slice(0, 5)}`}
                  {line.detail ? ` · ${line.detail}` : ""}
                </span>
              </div>
              <span className="li-end">
                <span className="li-amt num">{line.amount}</span>
                <span className="li-st">{pill}</span>
              </span>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
