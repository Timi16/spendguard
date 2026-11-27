// Shows exactly how far a write has got. Success is shown only when the
// ledger has confirmed the transaction, never on submission.

import type { ReactNode } from "react";

import { txUrl } from "../config/network";
import type { TxView } from "../hooks/useTx";
import { type ChainError, errorName, errorSummary } from "../lib/errors";
import { Icon } from "./Icon";
import { TxLink } from "./ui";

const STEPS = [
  { id: "simulating", label: "Checked by the contract" },
  { id: "signing", label: "Approved in your wallet" },
  { id: "submitting", label: "Sent to Stellar" },
  { id: "confirming", label: "Confirmed on the ledger" },
] as const;

function stepIndex(step: string | null): number {
  if (step === "verifying" || step === "done") return STEPS.length;
  return STEPS.findIndex((s) => s.id === step);
}

export function ErrorText({ error }: { error: ChainError }) {
  if (error.kind === "unknown") return <span>{error.raw}</span>;
  return (
    <span>
      {errorSummary(error)} <span className="mono small muted">({errorName(error)})</span>
    </span>
  );
}

export function TxProgress({
  view,
  successText,
  verifyText,
  onDone,
  doneLabel = "Done",
  extra,
}: {
  view: TxView;
  successText: ReactNode;
  /** Shown while the contract is re-read after confirmation (policy changes). */
  verifyText?: string;
  onDone: () => void;
  doneLabel?: string;
  extra?: ReactNode;
}) {
  const { step, outcome, hash, verified } = view;
  if (!step) return null;
  const current = stepIndex(step);

  if (outcome && step === "done") {
    switch (outcome.kind) {
      case "confirmed":
        return (
          <div className="txresult ok" role="status" aria-live="polite">
            <div className="txresult-head"><Icon name="check" size={22} /><strong>{successText}</strong></div>
            {verified === false && (
              <p className="small">The ledger confirmed it, but the contract did not report the new value yet. Refresh in a moment.</p>
            )}
            <div className="txresult-foot">
              <a className="btn sm" href={txUrl(outcome.hash)} target="_blank" rel="noreferrer">
                View on stellar.expert <Icon name="external" />
              </a>
              {extra}
              <button type="button" className="btn sm primary" onClick={onDone}>{doneLabel}</button>
            </div>
          </div>
        );
      case "failed":
        return (
          <div className="txresult bad" role="alert">
            <div className="txresult-head"><Icon name="x" size={22} /><strong>The network rejected this transaction</strong></div>
            <p className="small">Reason: <ErrorText error={outcome.error} />. Nothing was spent, and your allowance is unchanged.</p>
            <div className="txresult-foot">
              {outcome.hash && <a className="btn sm" href={txUrl(outcome.hash)} target="_blank" rel="noreferrer">View on stellar.expert <Icon name="external" /></a>}
              <button type="button" className="btn sm" onClick={onDone}>Back</button>
            </div>
          </div>
        );
      case "blocked":
        return (
          <div className="txresult bad" role="alert">
            <div className="txresult-head"><Icon name="ban" size={22} /><strong>Blocked before signing</strong></div>
            <p className="small">The contract would refuse this: <ErrorText error={outcome.error} />. Nothing was signed or sent.</p>
            <div className="txresult-foot"><button type="button" className="btn sm" onClick={onDone}>Back</button></div>
          </div>
        );
      case "cancelled":
        return (
          <div className="txresult neutral" role="status">
            <div className="txresult-head"><Icon name="x" size={22} /><strong>Not signed</strong></div>
            <p className="small">You cancelled in your wallet, or it could not sign. Nothing was sent.</p>
            <div className="txresult-foot"><button type="button" className="btn sm" onClick={onDone}>Back</button></div>
          </div>
        );
      case "expired":
        return (
          <div className="txresult neutral" role="status">
            <div className="txresult-head"><Icon name="clock" size={22} /><strong>Not executed</strong></div>
            <p className="small">The transaction's time window passed before it reached the ledger, so it can never run. Nothing was spent. You can try again.</p>
            <div className="txresult-foot"><button type="button" className="btn sm" onClick={onDone}>Back</button></div>
          </div>
        );
      case "timeout":
        return (
          <div className="txresult warn" role="status">
            <div className="txresult-head"><Icon name="clock" size={22} /><strong>Couldn't get an answer from Stellar</strong></div>
            <p className="small">This transaction may or may not have run: the network could not be reached to check. Look it up on the explorer before trying again, so you don't pay twice.</p>
            <div className="txresult-foot">
              <a className="btn sm" href={txUrl(outcome.hash)} target="_blank" rel="noreferrer">Check on stellar.expert <Icon name="external" /></a>
              <button type="button" className="btn sm" onClick={onDone}>Close</button>
            </div>
          </div>
        );
    }
  }

  return (
    <ol className="txsteps" aria-live="polite">
      {STEPS.map((s, i) => (
        <li key={s.id} className={i < current ? "done" : i === current ? "now" : ""}>
          <span className="dot">{i < current ? <Icon name="check" /> : i === current ? <Icon name="loader" className="spin" /> : null}</span>
          <span>
            {i === current && s.id === "signing" ? "Approve in your wallet…" : s.label}
            {i === current && s.id === "confirming" && <span className="muted"> (usually a few seconds)</span>}
          </span>
          {s.id === "submitting" && hash && <TxLink hash={hash} />}
        </li>
      ))}
      {verifyText && (
        <li className={step === "verifying" ? "now" : ""}>
          <span className="dot">{step === "verifying" ? <Icon name="loader" className="spin" /> : null}</span>
          <span>{verifyText}</span>
        </li>
      )}
    </ol>
  );
}
