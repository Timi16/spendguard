// Rule changes that are waiting out the delay, described for people.

import type { WalletState } from "../contracts/types";
import { formatShort } from "./amount";
import type { walletCall } from "./chain";
import { getLabels } from "./labels";

export interface Scheduled {
  key: string;
  text: string;
  at: number;
  cancel: Parameters<typeof walletCall>[2];
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function scheduledChanges(state: WalletState): Scheduled[] {
  const labels = getLabels();
  const out: Scheduled[] = [];
  const p = state.pending_limits[0];
  if (p) {
    const parts: string[] = [];
    if (p.tx_limit !== state.tx_limit) parts.push(`payment limit ${formatShort(state.tx_limit)} → ${formatShort(p.tx_limit)} USDC`);
    if (p.daily_limit !== state.daily_limit) parts.push(`daily limit ${formatShort(state.daily_limit)} → ${formatShort(p.daily_limit)} USDC`);
    out.push({
      key: "limits",
      text: sentence(parts.join(", ") || "new limits"),
      at: Number(p.effective_at),
      cancel: { kind: { tag: "Limits", values: undefined } },
    });
  }
  if (state.pending_unrestrict_at !== undefined) {
    out.push({
      key: "unrestrict",
      text: "Only pay my list turns off, so anyone could be paid",
      at: Number(state.pending_unrestrict_at),
      cancel: { kind: { tag: "Unrestrict", values: undefined } },
    });
  }
  for (const r of state.pending_recipients) {
    const name = labels[r.addr] ? `${labels[r.addr]} ` : "";
    out.push({
      key: `r-${r.addr}`,
      // The full address: a shortened one could be imitated by a lookalike.
      text: `Adding ${name}${r.addr}`,
      at: Number(r.effective_at),
      cancel: { kind: { tag: "Recipient", values: [r.addr] } },
    });
  }
  return out;
}

