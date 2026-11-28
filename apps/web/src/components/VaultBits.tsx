// Pieces shared by Home and Rules.

import { useState } from "react";

import type { WalletState } from "../contracts/types";
import { useNow } from "../hooks/useNow";
import { useTx } from "../hooks/useTx";
import { walletCall } from "../lib/chain";
import { countdown, dateTimeUtc } from "../lib/format";
import { scheduledChanges } from "../lib/scheduled";
import { FlowView } from "./FlowView";
import { Sheet } from "./Sheet";
import { TxFlow } from "./TxFlow";

/**
 * Every rule change that is waiting to take effect. Never dismissible: the
 * delay only protects the owner if they see a change they didn't make.
 */
export function ScheduledBanner({ vault, state, onChanged }: { vault: string; state: WalletState; onChanged: () => void }) {
  const now = useNow();
  const tx = useTx();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const items = scheduledChanges(state).filter((s) => s.at > now);
  const start = (key: string) => {
    const item = scheduledChanges(state).find((s) => s.key === key);
    if (!item) return;
    setCancelling(key);
    void tx.run(walletCall(vault, "cancel_pending", item.cancel), { vault, verify: (s) => !scheduledChanges(s).some((x) => x.key === key) });
  };
  const close = () => {
    tx.cancel();
    setCancelling(null);
    onChanged();
  };

  return (
    <>
      {items.map((item) => (
        <div key={item.key} className="card alert pink" role="status">
          <div>
            <b>{item.text}</b>
            <div className="small" title={dateTimeUtc(item.at)}>Starts in {countdown(item.at - now)}. Not you? Cancel it.</div>
          </div>
          <button type="button" className="btn sm" disabled={tx.active} onClick={() => start(item.key)}>Cancel change</button>
        </div>
      ))}
      {cancelling && tx.view.step && (
        <Sheet label="Cancel change" onClose={close} locked={tx.active}>
          <TxFlow
            tx={tx}
            ask="Cancel the scheduled change"
            going={{ scene: "ruleGo", title: "Cancelling it…" }}
            onRetry={() => start(cancelling)}
            onClose={close}
            done={(link, verified) => (
              <FlowView
                scene="ruleDone"
                title="Change cancelled"
                line={verified === false ? "Confirmed. Your vault may take a moment to show it." : "Your rules stay as they are."}
                actions={<><button type="button" className="btn primary" onClick={close}>Done</button>{link}</>}
              />
            )}
          />
        </Sheet>
      )}
    </>
  );
}
