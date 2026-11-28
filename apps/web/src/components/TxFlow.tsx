// Shows exactly how far a write has got, as one picture at a time. Success is
// shown only when the ledger has confirmed the transaction. An outcome that is
// not known is never shown as a failure.

import type { ReactNode } from "react";

import type { SceneName } from "../art/scenes";
import { txUrl } from "../config/network";
import type { Tx } from "../hooks/useTx";
import { flowResult, reasonText } from "../lib/flow";
import { FlowView, Track } from "./FlowView";

function StellarLink({ hash, children = "See it on Stellar" }: { hash: string; children?: ReactNode }) {
  return <a className="lnk" href={txUrl(hash)} target="_blank" rel="noreferrer">{children}</a>;
}

export function TxFlow({
  tx,
  ask,
  going,
  done,
  onRetry,
  onClose,
  blocked,
}: {
  tx: Tx;
  /** What the wallet is being asked to approve, e.g. "Send 40 USDC to Mum". */
  ask: string;
  going: { scene: SceneName; title: string };
  /** Shown once the ledger has confirmed it. Gets a link to the transaction. */
  done: (link: ReactNode, verified: boolean | null) => ReactNode;
  onRetry: () => void;
  onClose: () => void;
  /** Extra ways forward when the vault refuses. */
  blocked?: ReactNode;
}) {
  const { step, outcome, hash, verified } = tx.view;
  const retry = <button type="button" className="btn primary" onClick={onRetry}>Try again</button>;
  const close = <button type="button" className="btn ghost" onClick={onClose}>Close</button>;

  if (step === "simulating") return <FlowView scene="key" title="Checking with your vault…"><Track /></FlowView>;
  if (step === "signing") {
    return (
      <FlowView
        scene="sign"
        title="Approve in your wallet"
        line={ask}
        actions={<button type="button" className="btn ghost" onClick={tx.cancel}>Cancel</button>}
      />
    );
  }
  if (step === "submitting" || step === "confirming") {
    return (
      <FlowView scene={going.scene} title={going.title} line="Usually about 5 seconds. You can close this.">
        <Track />
        {hash && <StellarLink hash={hash}>Follow it on Stellar</StellarLink>}
      </FlowView>
    );
  }
  if (step === "verifying") return <FlowView scene={going.scene} title="Reading it back…" line="Making sure your vault has it."><Track /></FlowView>;
  if (step !== "done" || !outcome) return null;

  switch (flowResult(outcome)) {
    case "done":
      return done(hash && <StellarLink hash={hash} />, verified);
    case "cancelled":
      return <FlowView scene="cancel" title="You cancelled" line="Nothing moved." actions={<>{retry}{close}</>} />;
    case "unsigned":
      return (
        <FlowView scene="cancel" title="Your wallet didn't sign" line="Nothing was sent." actions={<>{retry}{close}</>}>
          {outcome.kind === "cancelled" && <p className="why">{outcome.message}</p>}
        </FlowView>
      );
    case "blocked":
      return (
        <FlowView
          scene="blocked"
          shake
          title="Your vault said no"
          line={<>{"error" in outcome && reasonText(outcome.error)} Nothing moved.</>}
          actions={<>{blocked ?? retry}{close}{hash && <StellarLink hash={hash} />}</>}
        />
      );
    case "unready":
      return (
        <FlowView scene="look" title="Couldn't get started" line="Nothing was signed or sent." actions={<>{retry}{close}</>}>
          {"error" in outcome && <p className="why">{reasonText(outcome.error)}</p>}
        </FlowView>
      );
    case "failed":
      return (
        <FlowView scene="fail" shake title="It came back" line="Stellar turned it down. Your USDC didn't move. A small network fee may have been used." actions={<>{retry}{close}{hash && <StellarLink hash={hash}>See why on Stellar</StellarLink>}</>}>
          {"error" in outcome && <p className="why">{reasonText(outcome.error)}</p>}
        </FlowView>
      );
    case "expired":
      return <FlowView scene="cancel" title="It didn't go through" line="Time ran out before Stellar picked it up. Nothing moved, and it can't run later." actions={<>{retry}{close}</>} />;
    case "unknown":
      return (
        <FlowView
          scene="look"
          title="We can't tell yet"
          line="We lost touch with Stellar. It may have gone through, so check before you try again."
          actions={<><button type="button" className="btn primary" onClick={() => void tx.recheck()}>Check again</button>{hash && <StellarLink hash={hash}>Look it up on Stellar</StellarLink>}{close}</>}
        />
      );
  }
}
