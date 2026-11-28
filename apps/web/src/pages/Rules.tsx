import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Guard } from "../art/Scene";
import type { SceneName } from "../art/scenes";
import { FlowView } from "../components/FlowView";
import { Sheet } from "../components/Sheet";
import { TxFlow } from "../components/TxFlow";
import { ScheduledBanner } from "../components/VaultBits";
import { useVault } from "../components/vaultContext";
import { Addr, Field, Notice } from "../components/ui";
import type { WalletState } from "../contracts/types";
import { useNow } from "../hooks/useNow";
import { useTitle } from "../hooks/useTitle";
import { useTx } from "../hooks/useTx";
import { formatShort, formatUsdc, parseErrorText, parseUsdc, toInput } from "../lib/amount";
import { walletCall } from "../lib/chain";
import { countdown, dateTimeUtc, delayText, looksLikeAddress, short } from "../lib/format";
import { getLabels, setLabel } from "../lib/labels";

interface Change {
  ask: string;
  going: string;
  scene: SceneName;
  done: string;
  line: string;
  run: () => void;
}

const COLOURS = ["lilac", "sky", "lime", "pink"];

export default function Rules() {
  useTitle("Rules");
  const { vault, state, refresh } = useVault();
  const now = useNow();
  const tx = useTx();
  const [params, setParams] = useSearchParams();
  const [labels, setLabels] = useState(getLabels);
  const [change, setChange] = useState<Change | null>(null);
  const [sheet, setSheet] = useState<"limits" | "add" | null>(() => (params.get("add") ? "add" : null));

  const pendingLimits = state.pending_limits[0];
  const limitsWaiting = pendingLimits && Number(pendingLimits.effective_at) > now ? pendingLimits : undefined;
  const unrestrictPending = state.pending_unrestrict_at !== undefined && Number(state.pending_unrestrict_at) > now;
  const effectiveAt = Math.max(now, Number(state.ledger_time)) + Number(state.delay_secs);
  const delay = delayText(Number(state.delay_secs));

  // Limits editor
  const [txText, setTxText] = useState("");
  const [dailyText, setDailyText] = useState("");
  const txParsed = parseUsdc(txText);
  const dailyParsed = parseUsdc(dailyText);
  const limitsInvalid = txParsed.ok && dailyParsed.ok && txParsed.value > dailyParsed.value ? "Can't be above the daily limit." : null;
  const canReview = txParsed.ok && dailyParsed.ok && !limitsInvalid;
  const reqTx = txParsed.ok ? txParsed.value : 0n;
  const reqDaily = dailyParsed.ok ? dailyParsed.value : 0n;
  const raises = reqTx > state.tx_limit || reqDaily > state.daily_limit;
  const lowers = reqTx < state.tx_limit || reqDaily < state.daily_limit;
  const unchanged = !raises && !lowers;

  // Adding someone
  const [addText, setAddText] = useState(params.get("add") ?? "");
  const [addLabel, setAddLabel] = useState("");
  const addAddress = addText.trim();
  const addError =
    addAddress && !looksLikeAddress(addAddress)
      ? "Addresses start with G or C and have 56 characters."
      : addAddress === vault
        ? "That's your vault's own address."
        : state.recipients.includes(addAddress)
          ? "Already on your list."
          : state.pending_recipients.some((p) => p.addr === addAddress)
            ? "Already on the way."
            : null;

  /** The editor always starts from the limits in force right now. */
  const openLimits = () => {
    if (tx.active) return;
    setTxText(toInput(state.tx_limit));
    setDailyText(toInput(state.daily_limit));
    setSheet("limits");
  };
  const openAdd = () => {
    if (tx.active) return;
    setAddText("");
    setAddLabel("");
    setSheet("add");
  };
  const closeForm = () => {
    setSheet(null);
    if (params.get("add")) setParams({});
  };
  const start = (c: Change) => {
    closeForm();
    tx.reset();
    setChange(c);
    c.run();
  };
  const close = () => {
    tx.cancel();
    setChange(null);
    refresh();
  };

  const saveLimits = () => {
    if (!canReview || unchanged) return;
    const target = { tx: reqTx, daily: reqDaily };
    const from = { tx: state.tx_limit, daily: state.daily_limit };
    start({
      ask: "Change your limits",
      going: "Saving your limits…",
      scene: raises ? "ruleWait" : "ruleDone",
      done: raises ? "Change scheduled" : "New limits are on",
      line: raises
        ? `${lowers ? "The lower limit is on now. The higher one starts" : "It starts"} ${dateTimeUtc(effectiveAt)}. Cancel any time before.`
        : limitsWaiting
          ? "Your scheduled change was dropped."
          : "They apply from the next payment.",
      run: () =>
        void tx.run(walletCall(vault, "set_limits", { tx_limit: target.tx, daily_limit: target.daily }), {
          vault,
          journal: { method: "set_limits" },
          // Lowered values must be in force now. Raised ones must be waiting
          // (or already in force, if the delay is very short).
          verify: (s: WalletState) => {
            const fullyActive = s.tx_limit === target.tx && s.daily_limit === target.daily;
            if (!raises) return fullyActive;
            const minTx = target.tx < from.tx ? target.tx : from.tx;
            const minDaily = target.daily < from.daily ? target.daily : from.daily;
            const p = s.pending_limits[0];
            return fullyActive || (s.tx_limit === minTx && s.daily_limit === minDaily && p?.tx_limit === target.tx && p?.daily_limit === target.daily);
          },
        }),
    });
  };

  const setRestriction = (enabled: boolean) =>
    start({
      ask: enabled ? "Only pay people on your list" : "Let payments go to anyone",
      going: enabled ? "Turning it on…" : "Scheduling it…",
      scene: enabled ? "ruleDone" : "ruleWait",
      done: enabled ? "List only, from now" : "Change scheduled",
      line: enabled ? "Everyone else is blocked." : `Anyone can be paid from ${dateTimeUtc(effectiveAt)}. Cancel any time before.`,
      run: () =>
        void tx.run(walletCall(vault, "set_restriction", { enabled }), {
          vault,
          journal: { method: "set_restriction" },
          verify: (s: WalletState) => (enabled ? s.restrict && s.pending_unrestrict_at === undefined : !s.restrict || s.pending_unrestrict_at !== undefined),
        }),
    });

  const addRecipient = () => {
    if (!looksLikeAddress(addAddress) || addError) return;
    const addr = addAddress;
    const who = addLabel.trim() || labels[addr] || short(addr);
    if (addLabel.trim()) {
      setLabel(addr, addLabel);
      setLabels(getLabels());
    }
    start({
      ask: `Add ${who} to your list`,
      going: `Adding ${who}…`,
      scene: "ruleWait",
      done: `${who} is on the way`,
      line: `On your list from ${dateTimeUtc(effectiveAt)}.`,
      run: () =>
        void tx.run(walletCall(vault, "add_recipient", { addr }), {
          vault,
          journal: { method: "add_recipient", to: addr },
          verify: (s: WalletState) => s.pending_recipients.some((p) => p.addr === addr) || s.recipients.includes(addr),
        }),
    });
  };

  const removeRecipient = (addr: string, waiting: boolean) => {
    const who = labels[addr] ?? short(addr);
    start({
      ask: waiting ? `Stop adding ${who}` : `Remove ${who} from your list`,
      going: waiting ? "Cancelling it…" : `Removing ${who}…`,
      scene: "ruleDone",
      done: waiting ? "Cancelled" : `${who} is off your list`,
      line: waiting ? `${who} won't be added.` : state.restrict ? "Payments to them are blocked now." : "Your list is off, so anyone can still be paid.",
      run: () =>
        void tx.run(walletCall(vault, "remove_recipient", { addr }), {
          vault,
          journal: { method: "remove_recipient", to: addr },
          verify: (s: WalletState) => !s.recipients.includes(addr) && !s.pending_recipients.some((p) => p.addr === addr),
        }),
    });
  };

  const people = [
    ...state.recipients.map((addr) => ({ addr, at: 0 })),
    ...state.pending_recipients.map((p) => ({ addr: p.addr, at: Number(p.effective_at) })),
  ];

  return (
    <main className="app">
      <div className="wrap">
        <div>
          <h1>Rules</h1>
          <p className="muted">Tightening is instant. Loosening takes {delay}.</p>
        </div>

        <ScheduledBanner vault={vault} state={state} onChanged={refresh} />

        <div className="g2">
          <section className="card pad lime">
            <div className="row sp"><h3>Per payment</h3><button type="button" className="btn sm" onClick={openLimits} aria-label="Edit per-payment limit">Edit</button></div>
            <div className="row sp end">
              <div className="huge mid num">{formatShort(state.tx_limit)} <small>USDC</small></div>
              {limitsWaiting && limitsWaiting.tx_limit !== state.tx_limit && <span className="pill">{formatShort(limitsWaiting.tx_limit)} in {countdown(Number(limitsWaiting.effective_at) - now)}</span>}
            </div>
          </section>
          <section className="card pad pink">
            <div className="row sp"><h3>Per day</h3><button type="button" className="btn sm" onClick={openLimits} aria-label="Edit daily limit">Edit</button></div>
            <div className="row sp end">
              <div className="huge mid num">{formatShort(state.daily_limit)} <small>USDC</small></div>
              {limitsWaiting && limitsWaiting.daily_limit !== state.daily_limit && <span className="pill">{formatShort(limitsWaiting.daily_limit)} in {countdown(Number(limitsWaiting.effective_at) - now)}</span>}
            </div>
          </section>
        </div>

        <section className="card list">
          <div className="row sp pad nowrap">
            <div>
              <h3 id="only-list">Only pay people on my list</h3>
              <p className="small muted">
                {unrestrictPending
                  ? `Stays on for ${countdown(Number(state.pending_unrestrict_at) - now)}. Cancel above to keep it.`
                  : state.restrict
                    ? state.recipients.length === 0 ? "No one is on your list yet, so every payment is blocked." : "Everyone else is blocked."
                    : "Off. Anyone can be paid, within your limits."}
              </p>
            </div>
            {unrestrictPending ? (
              <span className="pill">Turning off</span>
            ) : (
              <button type="button" role="switch" aria-checked={state.restrict} aria-labelledby="only-list" className="tog" disabled={tx.active} onClick={() => setRestriction(!state.restrict)}><i /></button>
            )}
          </div>
          {people.map(({ addr, at }, i) => {
            const waiting = at > now;
            const who = labels[addr];
            return (
              <div className="li" key={addr}>
                <span className={`ico ${waiting ? "" : COLOURS[i % COLOURS.length]}`} aria-hidden="true"><b>{(who ?? addr.slice(1)).charAt(0).toUpperCase()}</b></span>
                <div className="li-main">
                  <b>{who ?? short(addr)}</b>
                  {waiting ? <span className="small muted">Ready in {countdown(at - now)}</span> : <Addr address={addr} />}
                </div>
                <button type="button" className="btn sm" disabled={tx.active} aria-label={`${waiting ? "Cancel adding" : "Remove"} ${who ?? short(addr)}`} onClick={() => removeRecipient(addr, waiting)}>{waiting ? "Cancel" : "Remove"}</button>
              </div>
            );
          })}
          {people.length === 0 && <div className="empty"><Guard mood="idle" width={64} /><span>No one on your list yet.</span></div>}
          <div className="list-foot"><button type="button" className="btn primary sm" disabled={tx.active} onClick={openAdd}>Add someone</button></div>
        </section>
      </div>

      {sheet === "limits" && (
        <Sheet label="Change limits" onClose={closeForm}>
          <FlowView
            scene="ruleGo"
            title="Change your limits"
            line={raises ? `Higher limits wait ${delay}. You can cancel before then.` : "Lower limits start right away."}
            actions={
              <>
                <button type="button" className="btn primary" disabled={!canReview || unchanged} onClick={saveLimits}>{raises ? "Schedule it" : "Save"}</button>
                <button type="button" className="btn ghost" onClick={closeForm}>Back</button>
              </>
            }
          >
            <div className="g2 tight">
              <Field label="Per payment" htmlFor="tx-limit" error={txText && !txParsed.ok ? parseErrorText(txParsed.reason) : limitsInvalid}>
                <input id="tx-limit" className="in num" inputMode="decimal" autoComplete="off" value={txText} onChange={(e) => setTxText(e.target.value)} />
              </Field>
              <Field label="Per day" htmlFor="daily-limit" error={dailyText && !dailyParsed.ok ? parseErrorText(dailyParsed.reason) : null}>
                <input id="daily-limit" className="in num" inputMode="decimal" autoComplete="off" value={dailyText} onChange={(e) => setDailyText(e.target.value)} />
              </Field>
            </div>
            {canReview && !unchanged && (
              <div className="kv">
                {reqTx !== state.tx_limit && <div><span>{formatShort(state.tx_limit)} → <b>{formatShort(reqTx)}</b> a payment</span><b>{reqTx > state.tx_limit ? `In ${delay}` : "Now"}</b></div>}
                {reqDaily !== state.daily_limit && <div><span>{formatShort(state.daily_limit)} → <b>{formatShort(reqDaily)}</b> a day</span><b>{reqDaily > state.daily_limit ? `In ${delay}` : "Now"}</b></div>}
              </div>
            )}
            {canReview && !unchanged && reqDaily < state.spent_today && <p className="small muted">You've already spent {formatUsdc(state.spent_today)} today, so nothing more can go today.</p>}
            {canReview && !unchanged && limitsWaiting && (
              <Notice><b>This replaces your scheduled change</b>The change to {formatShort(limitsWaiting.tx_limit)} a payment, {formatShort(limitsWaiting.daily_limit)} a day will be dropped{raises ? ", and the wait starts again." : "."}</Notice>
            )}
          </FlowView>
        </Sheet>
      )}

      {sheet === "add" && (
        <Sheet label="Add someone" onClose={closeForm}>
          <FlowView scene="review" title="Add someone" line={`They join your list ${delay} after you sign.`}>
            <form className="stack" onSubmit={(e) => { e.preventDefault(); addRecipient(); }}>
              <Field label="Address" htmlFor="add-addr" error={addError}>
                <input id="add-addr" className="in mono" placeholder="G… or C…" spellCheck={false} autoComplete="off" value={addText} onChange={(e) => setAddText(e.target.value)} aria-invalid={Boolean(addError)} />
              </Field>
              <Field label="Name" htmlFor="add-label" hint="Only saved in this browser.">
                <input id="add-label" className="in" placeholder="Mum" autoComplete="off" maxLength={40} value={addLabel} onChange={(e) => setAddLabel(e.target.value)} />
              </Field>
              <div className="acts">
                <button type="submit" className="btn primary" disabled={!addAddress || Boolean(addError)}>Add to my list</button>
                <button type="button" className="btn ghost" onClick={closeForm}>Back</button>
              </div>
            </form>
          </FlowView>
        </Sheet>
      )}

      {change && tx.view.step && (
        <Sheet label="Change rules" onClose={close} locked={tx.active}>
          <TxFlow
            tx={tx}
            ask={change.ask}
            going={{ scene: "ruleGo", title: change.going }}
            onRetry={change.run}
            onClose={close}
            done={(link, verified) => (
              <FlowView
                scene={change.scene}
                title={change.done}
                line={verified === false ? "Confirmed. Your vault may take a moment to show it." : change.line}
                actions={<><button type="button" className="btn primary" onClick={close}>Done</button>{link}</>}
              />
            )}
          />
        </Sheet>
      )}
    </main>
  );
}
