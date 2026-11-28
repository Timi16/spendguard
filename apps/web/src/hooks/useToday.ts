import type { WalletState } from "../contracts/types";
import { countdown } from "../lib/format";
import { useNow } from "./useNow";

/** What is left to spend today, as of now. */
export function useToday(state: WalletState) {
  const now = useNow();
  const resets = Number(state.resets_at);
  // After midnight UTC the contract reports a fresh day on the next read.
  const fresh = now >= resets;
  const daily = state.daily_limit;
  const spent = fresh ? 0n : state.spent_today;
  const capped = spent > daily ? daily : spent;
  return {
    now,
    left: fresh ? daily : state.remaining_today,
    spent,
    pct: daily > 0n ? Number((capped * 1000n) / daily) / 10 : 0,
    resetsIn: countdown(resets - now),
    resets,
  };
}
