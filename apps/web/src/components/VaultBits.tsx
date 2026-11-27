// Pieces shared by Home and Policies.

import { useState } from "react";

import type { WalletState } from "../contracts/types";
import { useNow } from "../hooks/useNow";
import { useTx } from "../hooks/useTx";
import { formatUsdc } from "../lib/amount";
import { walletCall } from "../lib/chain";
import { countdown, dateTimeUtc, localTime } from "../lib/format";
import { scheduledChanges } from "../lib/scheduled";
import { Icon } from "./Icon";
import { TxProgress } from "./TxProgress";
import { Badge } from "./ui";

export function AllowanceCard({ state }: { state: WalletState }) {
  const now = useNow();
  const daily = state.daily_limit;
  const spent = state.spent_today > daily ? daily : state.spent_today;
  const pct = daily > 0n ? Number((spent * 1000n) / daily) / 10 : 0;
  const resets = Number(state.resets_at);
  // After midnight UTC the contract reports a fresh day on the next read.
  const left = now >= resets ? daily : state.remaining_today;
  const tone = left === 0n ? "bad" : pct >= 80 ? "warn" : "ok";

  return (
    <section className="card hl pad" style={{ flex: "1 1 380px", display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="between">
        <div className="eyebrow" style={{ color: "#3b2c1c" }}>Today's allowance</div>
        <Badge tone={tone} icon={tone === "ok" ? "check" : "alert"}>
          {left === 0n ? "nothing left today" : `${Math.round(pct)}% used`}
        </Badge>
      </div>
      <div style={{ font: "800 56px/1 var(--display)", letterSpacing: "-0.04em" }}>
        {formatUsdc(left)} <span style={{ font: "500 20px/1 var(--mono)", letterSpacing: 0 }}>USDC left</span>
      </div>
      <div className="meter" role="img" aria-label={`${formatUsdc(spent)} of ${formatUsdc(daily)} USDC spent today`}>
        <i style={{ width: `${pct}%` }} key={state.spent_today.toString()} />
      </div>
      <div className="between mono" style={{ fontSize: 13 }}>
        <span>Spent {formatUsdc(state.spent_today)} of {formatUsdc(daily)}</span>
        <span>Resets 00:00 UTC · in {countdown(resets - now)}</span>
      </div>
      <div className="small" style={{ color: "#3b2c1c" }}>
        That is {localTime(resets)} your time. The limit follows the UTC calendar day, not a rolling 24 hours.
      </div>
    </section>
  );
}

/**
 * Every rule change that is waiting to take effect. Never dismissible: the
 * delay only protects the owner if they see a change they didn't make.
 */
export function ScheduledBanner({ vault, state, onChanged }: { vault: string; state: WalletState; onChanged: () => void }) {
  const now = useNow();
  const tx = useTx();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const items = scheduledChanges(state).filter((s) => s.at > now);

  if (tx.view.step && cancelling) {
    return (
      <div className="alert" style={{ flexDirection: "column", alignItems: "stretch" }}>
        <TxProgress
          view={tx.view}
          successText="Cancelled. The change will not take effect."
          verifyText="Confirming on contract…"
          onDone={() => {
            tx.reset();
            setCancelling(null);
            onChanged();
          }}
        />
      </div>
    );
  }
  if (items.length === 0) return null;

  return (
    <div className="alert" role="status" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
      {items.map((item) => (
        <div key={item.key} className="between" style={{ gap: 12 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flex: "1 1 320px" }}>
            <Icon name="clock" size={20} />
            <div>
              <div style={{ fontWeight: 700, overflowWrap: "anywhere" }}>Scheduled: {item.text}</div>
              <div className="small">
                Takes effect {dateTimeUtc(item.at)} (in {countdown(item.at - now)}). Didn't request this? Cancel it.
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn sm danger"
            onClick={() => {
              setCancelling(item.key);
              void tx.run(walletCall(vault, "cancel_pending", item.cancel), {
                vault,
                verify: (s) => !scheduledChanges(s).some((x) => x.key === item.key),
              });
            }}
          >
            Cancel change
          </button>
        </div>
      ))}
    </div>
  );
}
