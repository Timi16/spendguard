import { useState } from "react";

import { useTx } from "./useTx";

type Stage = "auto" | "get" | "move" | "other";
/** Kept by the page, so closing the panel never loses a transaction on its way. */
export function useDeposit(owner: string, vault: string, balance: bigint) {
  const buy = useTx();
  const move = useTx();
  const [stage, setStage] = useState<Stage>("auto");
  const [buyText, setBuyText] = useState("100");
  /** Empty until the person types: then everything in their wallet is offered. */
  const [moveText, setMoveText] = useState("");
  const [before, setBefore] = useState(balance);
  const [friendbot, setFriendbot] = useState<"idle" | "busy" | "error">("idle");
  const active = buy.active || move.active;

  return {
    owner, vault, balance, buy, move, stage, setStage, buyText, setBuyText, moveText, setMoveText, before, setBefore, friendbot, setFriendbot, active,
    locked: active,
    /** Call before opening: starts fresh unless something is still on its way. */
    open() {
      if (active) return;
      buy.reset();
      move.reset();
      setStage("auto");
      setMoveText("");
    },
    /** Call when closing: stops waiting for the wallet, but never hides a sent transaction's fate. */
    close() {
      buy.cancel();
      move.cancel();
    },
  };
}

export type Deposit = ReturnType<typeof useDeposit>;
