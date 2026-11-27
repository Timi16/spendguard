import { useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useVault } from "../components/vaultContext";
import { Icon } from "../components/Icon";
import { TxProgress } from "../components/TxProgress";
import { ScheduledBanner } from "../components/VaultBits";
import { Addr, Badge, Field, Modal, Notice } from "../components/ui";
import type { WalletState } from "../contracts/types";
import { useNow } from "../hooks/useNow";
import { useTx } from "../hooks/useTx";
import { formatUsdc, parseErrorText, parseUsdc, toInput } from "../lib/amount";
import { walletCall } from "../lib/chain";
import { countdown, dateTimeUtc, delayText, looksLikeAddress } from "../lib/format";
import { getLabels, setLabel } from "../lib/labels";

interface Pending {
  title: string;
  success: string;
}

export default function Policies() {
  const { vault, state, refresh } = useVault();
  const now = useNow();
  const tx = useTx();
  const [params, setParams] = useSearchParams();
  const [labels, setLabels] = useState(getLabels);
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingLimits = state.pending_limits[0];
  const unrestrictPending = state.pending_unrestrict_at !== undefined && Number(state.pending_unrestrict_at) > now;

  // Limits editor
  const [editing, setEditing] = useState(false);
  const [txText, setTxText] = useState(toInput(state.tx_limit));
  const [dailyText, setDailyText] = useState(toInput(state.daily_limit));
  const txParsed = parseUsdc(txText);
  const dailyParsed = parseUsdc(dailyText);
  const limitsInvalid =
    txParsed.ok && dailyParsed.ok && txParsed.value > dailyParsed.value ? "The per-payment limit can't be above the daily limit." : null;
  const canReview = txParsed.ok && dailyParsed.ok && !limitsInvalid;
  const reqTx = txParsed.ok ? txParsed.value : 0n;
  const reqDaily = dailyParsed.ok ? dailyParsed.value : 0n;
  const raises = reqTx > state.tx_limit || reqDaily > state.daily_limit;
  const lowers = reqTx < state.tx_limit || reqDaily < state.daily_limit;
  const unchanged = !raises && !lowers;
  const effectiveAt = Math.max(now, Number(state.ledger_time)) + Number(state.delay_secs);
  const delay = delayText(Number(state.delay_secs));

  // Recipients
  const [addText, setAddText] = useState(params.get("add") ?? "");
  const [addLabel, setAddLabel] = useState("");
  const addAddress = addText.trim();
  const addError =
    addAddress && !looksLikeAddress(addAddress)
      ? "A Stellar address starts with G or C and is 56 characters."
      : addAddress === vault
        ? "That's your vault's own address."
        : state.recipients.includes(addAddress)
          ? "Already approved."
          : state.pending_recipients.some((p) => p.addr === addAddress)
            ? "Already waiting to be approved."
            : null;

  /** The editor always starts from the limits in force right now. */
  const openEditor = () => {
    setTxText(toInput(state.tx_limit));
    setDailyText(toInput(state.daily_limit));
    setEditing(true);
  };

  const start = (p: Pending, ...args: Parameters<typeof tx.run>) => {
    setPending(p);
    void tx.run(...args);
  };

  const saveLimits = () => {
    if (!canReview) return;
    const target = { tx: reqTx, daily: reqDaily };
    start(
      {
        title: "Saving limits",
        success: raises
          ? lowers
            ? "Lower limit active now; raise scheduled"
            : `Raise scheduled for ${dateTimeUtc(effectiveAt)}`
          : pendingLimits && Number(pendingLimits.effective_at) > now
            ? "New limits are active. The scheduled change was dropped."
            : "New limits are active",
      },
      walletCall(vault, "set_limits", { tx_limit: target.tx, daily_limit: target.daily }),
      {
        vault,
        journal: { method: "set_limits" },
        // Lowered values must be in force now. Raised ones must be waiting
        // (or already in force, if the delay is very short).
        verify: (s: WalletState) => {
          const fullyActive = s.tx_limit === target.tx && s.daily_limit === target.daily;
          if (!raises) return fullyActive;
          const minTx = target.tx < state.tx_limit ? target.tx : state.tx_limit;
          const minDaily = target.daily < state.daily_limit ? target.daily : state.daily_limit;
          const p = s.pending_limits[0];
          const waiting = s.tx_limit === minTx && s.daily_limit === minDaily && p?.tx_limit === target.tx && p?.daily_limit === target.daily;
          return waiting || fullyActive;
        },
      },
    );
    setEditing(false);
  };

  const setRestriction = (enabled: boolean) =>
    start(
      {
        title: enabled ? "Turning on approved-only mode" : "Turning off approved-only mode",
        success: enabled ? "Approved-only mode is on" : `Turn-off scheduled for ${dateTimeUtc(effectiveAt)}`,
      },
      walletCall(vault, "set_restriction", { enabled }),
      {
        vault,
        journal: { method: "set_restriction" },
        verify: (s: WalletState) => (enabled ? s.restrict && s.pending_unrestrict_at === undefined : !s.restrict || s.pending_unrestrict_at !== undefined),
      },
    );

  const addRecipient = () => {
    if (!looksLikeAddress(addAddress) || addError) return;
    if (addLabel.trim()) {
      setLabel(addAddress, addLabel);
      setLabels(getLabels());
    }
    start(
      { title: "Adding recipient", success: `Approval scheduled for ${dateTimeUtc(effectiveAt)}` },
      walletCall(vault, "add_recipient", { addr: addAddress }),
      {
        vault,
        journal: { method: "add_recipient", to: addAddress },
        verify: (s: WalletState) => s.pending_recipients.some((p) => p.addr === addAddress) || s.recipients.includes(addAddress),
      },
    );
    setAddText("");
    setAddLabel("");
    if (params.get("add")) setParams({});
  };

  const removeRecipient = (addr: string, waiting: boolean) =>
    start(
      { title: waiting ? "Cancelling recipient" : "Removing recipient", success: waiting ? "The recipient will not be approved" : "Recipient removed. Payments to it are blocked now." },
      walletCall(vault, "remove_recipient", { addr }),
      {
        vault,
        journal: { method: "remove_recipient", to: addr },
        verify: (s: WalletState) => !s.recipients.includes(addr) && !s.pending_recipients.some((p) => p.addr === addr),
      },
    );

  const daily = state.daily_limit;
  const spent = state.spent_today > daily ? daily : state.spent_today;
  const pct = daily > 0n ? Number((spent * 1000n) / daily) / 10 : 0;

  return (
    <main className="main">
      <div>
        <h1 className="h1">Policies</h1>
        <div className="small muted" style={{ marginTop: 6 }}>
          Every value here is read from your vault contract. Stricter changes apply at once. Looser ones take {delay}.
        </div>
      </div>

      <ScheduledBanner vault={vault} state={state} onChanged={refresh} />

      <div className="row" style={{ alignItems: "flex-start" }}>
        <section className="card" style={{ flex: "1 1 260px", overflow: "hidden" }}>
          <div className="card-head">
            <h2 className="h2">Per-payment limit</h2>
            <button type="button" className="btn sm" onClick={openEditor}>Edit</button>
          </div>
          <div className="pad">
            <div style={{ font: "800 40px/1.1 var(--display)", letterSpacing: "-0.03em" }}>
              {formatUsdc(state.tx_limit)} <span style={{ font: "500 15px/1 var(--mono)", letterSpacing: 0 }}>USDC</span>
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>Any single payment above this is blocked.</div>
            <div style={{ marginTop: 12 }}><Badge tone="ok">active</Badge></div>
          </div>
        </section>

        <section className="card" style={{ flex: "1 1 260px", overflow: "hidden" }}>
          <div className="card-head">
            <h2 className="h2">Daily limit</h2>
            <button type="button" className="btn sm" onClick={openEditor}>Edit</button>
          </div>
          <div className="pad">
            <div style={{ font: "800 40px/1.1 var(--display)", letterSpacing: "-0.03em" }}>
              {formatUsdc(state.daily_limit)} <span style={{ font: "500 15px/1 var(--mono)", letterSpacing: 0 }}>USDC</span>
            </div>
            <div className="meter" role="img" aria-label={`${formatUsdc(spent)} of ${formatUsdc(daily)} USDC spent today`} style={{ marginTop: 10, height: 16 }}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <div className="small mono" style={{ marginTop: 8 }}>
              {formatUsdc(state.spent_today)} spent · {formatUsdc(state.remaining_today)} left · resets 00:00 UTC
            </div>
            {pendingLimits && Number(pendingLimits.effective_at) > now && (
              <div style={{ marginTop: 12, padding: "10px 12px", border: "2px dashed var(--ink)", borderRadius: 12, background: "var(--warn-soft)" }}>
                <div className="between">
                  <span style={{ fontWeight: 700 }}>→ {formatUsdc(pendingLimits.tx_limit)} / {formatUsdc(pendingLimits.daily_limit)} scheduled</span>
                  <Badge tone="warn">in {countdown(Number(pendingLimits.effective_at) - now)}</Badge>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="card" style={{ overflow: "hidden" }}>
        <div className="card-head">
          <h2 className="h2">Approved recipients</h2>
          {unrestrictPending ? (
            <Badge tone="warn">turns off in {countdown(Number(state.pending_unrestrict_at) - now)}</Badge>
          ) : (
            <label className="switch">
              <input
                type="checkbox"
                checked={state.restrict}
                disabled={tx.active}
                onChange={(e) => setRestriction(e.target.checked)}
                aria-describedby="restrict-help"
              />
              {state.restrict ? "Approved only" : "Anyone"}
            </label>
          )}
        </div>
        <div className="pad small" id="restrict-help" style={{ borderBottom: "2px solid var(--ink)" }}>
          {unrestrictPending
            ? `Approved-only mode stays on until ${dateTimeUtc(Number(state.pending_unrestrict_at))}. To keep it on, cancel the change in the banner above.`
            : state.restrict
            ? `Payments can only go to the addresses below. Turning this off takes ${delay}.`
            : "Payments can go to any address. Your limits still apply. Turning approved-only mode on is instant."}
          {state.restrict && state.recipients.length === 0 && (
            <div style={{ marginTop: 8 }}><Badge tone="warn" icon="alert">All payments are blocked until a recipient is approved</Badge></div>
          )}
        </div>
        {state.recipients.length + state.pending_recipients.length > 0 && (
          <div style={{ overflowX: "auto" }}>
            <table className="tbl">
              <thead><tr><th>Name</th><th>Address</th><th>Status</th><th className="r">Action</th></tr></thead>
              <tbody>
                {state.recipients.map((a) => (
                  <tr key={a}>
                    <td><span className="who">{labels[a] ?? "—"}</span></td>
                    <td><Addr address={a} /></td>
                    <td><Badge tone="ok">approved</Badge></td>
                    <td className="r"><button type="button" className="btn sm ghost danger" disabled={tx.active} onClick={() => removeRecipient(a, false)}>Remove</button></td>
                  </tr>
                ))}
                {state.pending_recipients.map((p) => {
                  const at = Number(p.effective_at);
                  const ready = at <= now;
                  return (
                    <tr key={p.addr}>
                      <td><span className="who">{labels[p.addr] ?? "—"}</span></td>
                      <td><Addr address={p.addr} /></td>
                      <td>{ready ? <Badge tone="ok">approved</Badge> : <Badge tone="warn">active in {countdown(at - now)}</Badge>}</td>
                      <td className="r"><button type="button" className="btn sm ghost danger" disabled={tx.active} onClick={() => removeRecipient(p.addr, !ready)}>{ready ? "Remove" : "Cancel"}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <form
          className="pad row"
          style={{ gap: 12, alignItems: "flex-end", borderTop: "2px solid var(--ink)" }}
          onSubmit={(e) => {
            e.preventDefault();
            addRecipient();
          }}
        >
          <div style={{ flex: "2 1 320px" }}>
            <Field label="Add a recipient" htmlFor="add-addr" error={addError} hint={`Becomes approved ${delay} after you sign.`}>
              <input id="add-addr" className="input" placeholder="G… or C…" spellCheck={false} autoComplete="off" value={addText} onChange={(e) => setAddText(e.target.value)} aria-invalid={Boolean(addError)} />
            </Field>
          </div>
          <div style={{ flex: "1 1 160px" }}>
            <Field label="Name (optional)" htmlFor="add-label" hint="Kept in this browser only.">
              <input id="add-label" className="input" style={{ fontFamily: "var(--sans)" }} placeholder="Rent" value={addLabel} onChange={(e) => setAddLabel(e.target.value)} />
            </Field>
          </div>
          <button type="submit" className="btn primary" disabled={!addAddress || Boolean(addError) || tx.active} style={{ marginBottom: 26 }}>
            <Icon name="plus" /> Add
          </button>
        </form>
      </section>

      <div className="small muted mono">Loosening a rule takes {delay} · set when the vault was created · can't be changed</div>

      {editing && (
        <Modal title="Change limits" onClose={() => setEditing(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="row" style={{ gap: 12 }}>
              <div style={{ flex: "1 1 180px" }}>
                <Field label="Most per payment" htmlFor="tx-limit" error={txText && !txParsed.ok ? parseErrorText(txParsed.reason) : null}>
                  <div className="input-wrap"><input id="tx-limit" className="input" inputMode="decimal" value={txText} onChange={(e) => setTxText(e.target.value)} /><span className="unit">USDC</span></div>
                </Field>
              </div>
              <div style={{ flex: "1 1 180px" }}>
                <Field label="Most per day" htmlFor="daily-limit" error={dailyText && !dailyParsed.ok ? parseErrorText(dailyParsed.reason) : limitsInvalid}>
                  <div className="input-wrap"><input id="daily-limit" className="input" inputMode="decimal" value={dailyText} onChange={(e) => setDailyText(e.target.value)} /><span className="unit">USDC</span></div>
                </Field>
              </div>
            </div>

            {canReview && !unchanged && (
              <div style={{ border: "2px solid var(--ink)", borderRadius: 16, overflow: "hidden" }}>
                {reqTx !== state.tx_limit && (
                  <div className="between" style={{ padding: "12px 14px", borderBottom: "1.5px dashed var(--rule)" }}>
                    <span>Per payment <span className="mono">{formatUsdc(state.tx_limit)} → {formatUsdc(reqTx)}</span></span>
                    <span className="tag">{reqTx > state.tx_limit ? "▲ Loosens" : "▼ Tightens"}</span>
                  </div>
                )}
                {reqDaily !== state.daily_limit && (
                  <div className="between" style={{ padding: "12px 14px", borderBottom: "1.5px dashed var(--rule)" }}>
                    <span>Per day <span className="mono">{formatUsdc(state.daily_limit)} → {formatUsdc(reqDaily)}</span></span>
                    <span className="tag">{reqDaily > state.daily_limit ? "▲ Loosens" : "▼ Tightens"}</span>
                  </div>
                )}
                <div style={{ padding: "12px 14px", fontSize: 14 }}>
                  {lowers && <div>Lower values take effect <strong>immediately</strong>.</div>}
                  {raises && (
                    <div>
                      Higher values take effect <strong>{dateTimeUtc(effectiveAt)}</strong> (in {delay}). Until then the current values stay in force. You can cancel any time before.
                    </div>
                  )}
                  {reqDaily < state.spent_today && <div className="small muted" style={{ marginTop: 6 }}>Today's spending is already above the new daily limit, so nothing more can be sent today.</div>}
                </div>
              </div>
            )}
            {canReview && unchanged && <div className="small muted">These are the limits already in force.</div>}
            {canReview && !unchanged && pendingLimits && Number(pendingLimits.effective_at) > now && (
              <Notice tone="warn">
                <strong>This replaces your scheduled change</strong>
                The change to {formatUsdc(pendingLimits.tx_limit)} / {formatUsdc(pendingLimits.daily_limit)} USDC
                planned for {dateTimeUtc(Number(pendingLimits.effective_at))} will be dropped
                {raises ? ", and the new request waits the full delay again." : "."}
              </Notice>
            )}

            <div className="between">
              <button type="button" className="btn ghost" onClick={() => setEditing(false)}>Cancel</button>
              <button type="button" className="btn primary" disabled={!canReview || unchanged} onClick={saveLimits}>
                {raises ? "Schedule in your wallet" : "Sign change in your wallet"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {pending && tx.view.step && (
        <Modal title={pending.title} onClose={() => !tx.active && (tx.reset(), setPending(null))}>
          <TxProgress
            view={tx.view}
            successText={pending.success}
            verifyText="Confirming on contract…"
            onDone={() => {
              tx.reset();
              setPending(null);
              refresh();
            }}
          />
        </Modal>
      )}
    </main>
  );
}
