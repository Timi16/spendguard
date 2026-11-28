// What a finished transaction means for the person, as one of a few results
// the money panels know how to show. Kept apart from the screens so it can be
// tested: the wording must never claim more than is known.

import { type ChainError, errorSummary } from "./errors";
import type { TxOutcome } from "./tx";

export type FlowResult =
  | "done"
  /** The person declined, or stopped waiting for the wallet. */
  | "cancelled"
  /** The wallet could not or would not sign, for some other reason. */
  | "unsigned"
  /** The vault (or the USDC contract) refused it. */
  | "blocked"
  /** It could not be prepared, e.g. the network did not answer. Nothing was signed. */
  | "unready"
  /** Stellar turned it down after it was sent. */
  | "failed"
  /** Its time window passed. It can never run. */
  | "expired"
  /** It may or may not have run. */
  | "unknown";

export function flowResult(outcome: TxOutcome): FlowResult {
  switch (outcome.kind) {
    case "confirmed":
      return "done";
    case "cancelled":
      return /reject|declin|cancel|denied|closed|abort/i.test(outcome.message) ? "cancelled" : "unsigned";
    case "blocked":
      return outcome.error.kind === "unknown" ? "unready" : "blocked";
    case "failed":
      return outcome.error.kind === "contract" ? "blocked" : "failed";
    case "expired":
      return "expired";
    case "timeout":
      return "unknown";
  }
}

/** The reason, as a sentence: "Over daily limit." */
export function reasonText(error: ChainError): string {
  const text = error.kind === "unknown" ? error.raw : errorSummary(error);
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?…]$/.test(sentence) ? sentence : `${sentence}.`;
}
