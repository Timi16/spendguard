// Runs one write through lib/tx.ts and keeps what the screen needs to show
// about it. After the ledger confirms, the vault is read again; for policy
// changes the screen waits until the contract itself reports the new value.

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import type { xdr } from "@stellar/stellar-sdk";

import type { WalletState } from "../contracts/types";
import type { Call } from "../lib/chain";
import { fetchVaultState } from "../lib/chain";
import { errorName } from "../lib/errors";
import { addJournal } from "../lib/journal";
import { recheckOutcome, runCall, runClassic, type TxOutcome, type TxPhase } from "../lib/tx";
import { useWallet } from "../wallet/context";
import { keys } from "./queries";

export type TxStep = TxPhase | "verifying" | "done";

export interface TxView {
  step: TxStep | null;
  outcome: TxOutcome | null;
  hash: string | null;
  /** For policy changes: whether the contract read-back matched. */
  verified: boolean | null;
}

export interface RunExtras {
  /** The vault the call is about, for the journal and the read-back. */
  vault?: string;
  /** What to remember in this browser if it is blocked or fails. */
  journal?: { method: string; to?: string; amount?: bigint; note?: string };
  /** Returns true once the vault's state shows the change. */
  verify?: (state: WalletState) => boolean;
}

const IDLE: TxView = { step: null, outcome: null, hash: null, verified: null };

export type Tx = ReturnType<typeof useTx>;

export function useTx() {
  const { address, sign } = useWallet();
  const queryClient = useQueryClient();
  const [view, setView] = useState<TxView>(IDLE);
  const busy = useRef(false);
  /** Rejects the wait for the wallet. A signature that arrives later is dropped. */
  const abort = useRef<(() => void) | null>(null);

  const run = useCallback(
    async (what: Call | xdr.Operation[], extras: RunExtras = {}): Promise<TxOutcome | null> => {
      if (!address || busy.current) return null;
      busy.current = true;
      setView({ ...IDLE, step: "simulating" });
      // The person can stop waiting for the wallet. From then on the signature
      // is ignored, so approving late in the wallet can never send anything.
      let aborted = false;
      const stopped = new Promise<never>((_, reject) => {
        abort.current = () => {
          aborted = true;
          reject(new Error("Cancelled in SpendGuard"));
        };
      });
      stopped.catch(() => {}); // Not a failure when nobody is waiting on it.
      const opts = {
        source: address,
        sign: (xdrText: string) => (aborted ? stopped : Promise.race([stopped, sign(xdrText)])),
        onPhase: (phase: TxPhase) => setView((v) => ({ ...v, step: phase })),
        onSubmitted: (hash: string) => {
          setView((v) => ({ ...v, hash }));
          if (extras.vault && extras.journal) {
            addJournal({
              vault: extras.vault,
              kind: "submitted",
              hash,
              method: extras.journal.method,
              to: extras.journal.to,
              amount: extras.journal.amount?.toString(),
              note: extras.journal.note,
            });
          }
        },
      };

      let outcome: TxOutcome;
      try {
        outcome = Array.isArray(what) ? await runClassic(what, opts) : await runCall(what, opts);
      } catch (error) {
        outcome = {
          kind: "failed",
          error: { kind: "unknown", raw: error instanceof Error ? error.message : String(error) },
        };
      }

      if (outcome.kind === "blocked" && extras.vault && extras.journal) {
        addJournal({
          vault: extras.vault,
          kind: "blocked",
          method: extras.journal.method,
          to: extras.journal.to,
          amount: extras.journal.amount?.toString(),
          note: extras.journal.note,
          errorName: errorName(outcome.error),
        });
      }

      abort.current = null;

      let verified: boolean | null = null;
      if (outcome.kind === "confirmed" && extras.vault && extras.verify) {
        setView((v) => ({ ...v, step: "verifying", outcome }));
        verified = false;
        for (let i = 0; i < 8 && !verified; i++) {
          try {
            const state = await fetchVaultState(extras.vault);
            queryClient.setQueryData(keys.state(extras.vault), state);
            verified = extras.verify(state);
          } catch {
            // Try again below.
          }
          if (!verified) await new Promise((r) => setTimeout(r, 1500));
        }
      }

      setView({
        step: "done",
        outcome,
        hash: "hash" in outcome && outcome.hash ? outcome.hash : null,
        verified,
      });
      busy.current = false;
      void queryClient.invalidateQueries({ queryKey: ["state"] });
      void queryClient.invalidateQueries({ queryKey: ["history"] });
      void queryClient.invalidateQueries({ queryKey: ["signer"] });
      void queryClient.invalidateQueries({ queryKey: ["vault"] });
      return outcome;
    },
    [address, sign, queryClient],
  );

  const reset = useCallback(() => setView(IDLE), []);

  /** Stops before anything is sent. Does nothing once the transaction is on its way. */
  const cancel = useCallback(() => abort.current?.(), []);

  /** Asks the ledger again after an unknown outcome. */
  const recheck = useCallback(async () => {
    if (!view.hash || busy.current) return;
    busy.current = true;
    const hash = view.hash;
    setView((v) => ({ ...v, step: "confirming", outcome: null }));
    const outcome = await recheckOutcome(hash);
    setView({ step: "done", outcome, hash, verified: null });
    busy.current = false;
    for (const key of ["state", "history", "signer", "vault"]) void queryClient.invalidateQueries({ queryKey: [key] });
  }, [view.hash, queryClient]);

  const active = view.step !== null && view.step !== "done";
  return { view, run, reset, cancel, recheck, active };
}
