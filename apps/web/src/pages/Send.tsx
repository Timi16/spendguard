import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { Donut, Guard } from "../art/Scene";
import { FlowView, Receipt, Track } from "../components/FlowView";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { TxFlow } from "../components/TxFlow";
import { useVault } from "../components/vaultContext";
import { Notice } from "../components/ui";
import { useTitle } from "../hooks/useTitle";
import { useToday } from "../hooks/useToday";
import { useTx } from "../hooks/useTx";
import { formatShort, formatUsdc, parseErrorText, parseUsdc, toInput } from "../lib/amount";
import { simulate, walletCall } from "../lib/chain";
import { accountExists, hasUsdcTrustline } from "../lib/classic";
import { type ChainError, errorName } from "../lib/errors";
import { reasonText } from "../lib/flow";
import { countdown, delayText, looksLikeAddress, short, timeUtc } from "../lib/format";
import { addJournal } from "../lib/journal";
import { getLabels } from "../lib/labels";
import { checkAll, maxSendable } from "../lib/policy";

function useRecipientCheck(address: string) {
  return useQuery({
    queryKey: ["recipient", address],
    enabled: looksLikeAddress(address) && address.startsWith("G"),
    queryFn: async () => {
      const exists = await accountExists(address);
      return { exists, trustline: exists ? await hasUsdcTrustline(address) : false };
    },
    staleTime: 30_000,
  });
}

type SimResult = { status: "ok" } | { status: "blocked"; error: ChainError };

export default function Send() {
  useTitle("Send");
  const { owner, vault, state, refresh } = useVault();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const labels = getLabels();
  const tx = useTx();
  const today = useToday(state);
  const now = today.now;

  const [to, setTo] = useState(params.get("to") ?? "");
  const [amountText, setAmountText] = useState("");
  const [reviewing, setReviewing] = useState(false);
  /** The payment being sent, fixed when the wallet is asked, for the receipt. */
  const [sent, setSent] = useState<{ amount: bigint; name: string; at: number; left: bigint } | null>(null);
  // The simulation result for one exact payment. A result for a different
  // payment than the one on screen means a fresh check is running.
  const [simResult, setSimResult] = useState<{ key: string; result: SimResult } | null>(null);
  const [simRun, setSimRun] = useState(0);
  const journaled = useRef(new Set<string>());

  const rules = { tx_limit: state.tx_limit, daily_limit: state.daily_limit, restrict: state.restrict };
  const stored = { day: state.day, spent: state.spent_today };
  const ledgerNow = BigInt(Math.max(now, Number(state.ledger_time)));
  const max = maxSendable(rules, stored, ledgerNow, state.balance);

  const trimmed = to.trim();
  const validAddress = looksLikeAddress(trimmed);
  const isSelf = trimmed === vault;
  const approved = state.recipients.includes(trimmed) || state.pending_recipients.some((p) => p.addr === trimmed && Number(p.effective_at) <= now);
  const pending = state.pending_recipients.find((p) => p.addr === trimmed && Number(p.effective_at) > now);
  const recipientCheck = useRecipientCheck(trimmed);
  const cannotHold = Boolean(recipientCheck.data && (!recipientCheck.data.exists || !recipientCheck.data.trustline));
  const name = labels[trimmed] ?? short(trimmed);

  const amount = parseUsdc(amountText);
  const amountValue = amount.ok ? amount.value : 0n;
  const checks = checkAll(rules, stored, ledgerNow, { amount: amountValue, balance: state.balance, to_is_self: isSelf, to_is_approved: approved });
  const pass = (id: string) => checks.find((c) => c.id === id)!.pass;

  // Simulate against the live contract whenever a payment is reviewed.
  const simKey = reviewing && amount.ok ? `${trimmed}|${amount.value}|${simRun}` : null;
  useEffect(() => {
    if (!simKey || !amount.ok) return;
    let alive = true;
    const finish = (result: SimResult) => alive && setSimResult({ key: simKey, result });
    simulate(walletCall(vault, "transfer", { to: trimmed, amount: amount.value }), owner)
      .then((r) => {
        if (r.ok) return finish({ status: "ok" });
        finish({ status: "blocked", error: r.error });
        // Record a blocked payment once per exact payment, not per re-render.
        const once = `${trimmed}|${amount.value}`;
        if (!alive || r.error.kind === "unknown" || journaled.current.has(once)) return;
        journaled.current.add(once);
        addJournal({ vault, kind: "blocked", method: "transfer", to: trimmed, amount: amount.value.toString(), errorName: errorName(r.error) });
      })
      .catch((e: unknown) => finish({ status: "blocked", error: { kind: "unknown", raw: e instanceof Error ? e.message : String(e) } }));
    return () => {
      alive = false;
    };
    // Re-run only when the payment being reviewed changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simKey]);
  const sim: { status: "running" } | SimResult = simKey && simResult?.key === simKey ? simResult.result : { status: "running" };

  const entered = amount.ok && validAddress;
  const failing = checks.find((c) => !c.pass && (c.id !== "recipient" || validAddress) && (c.id === "recipient" || amount.ok));
  const listWait = delayText(Number(state.delay_secs));
  const verdict: { mood: "ok" | "no" | "idle"; title: string; line: string } =
    validAddress && isSelf
      ? { mood: "no", title: "Blocked", line: "That's your vault's own address." }
      : validAddress && !pass("recipient")
        ? { mood: "no", title: "Blocked", line: pending ? `On your list in ${countdown(Number(pending.effective_at) - now)}.` : "Not on your list." }
        : amount.ok && failing?.id === "tx"
          ? { mood: "no", title: "Blocked", line: `Over your ${formatShort(state.tx_limit)} USDC payment limit.` }
          : amount.ok && failing?.id === "daily"
            ? { mood: "no", title: "Blocked", line: "More than you have left today." }
            : amount.ok && failing?.id === "balance"
              ? { mood: "no", title: "Blocked", line: "More than your vault holds." }
              : validAddress && cannotHold
                ? { mood: "no", title: "They can't get USDC yet", line: "See the note about their wallet." }
                : entered
                  ? { mood: "ok", title: "Good to go", line: "Passes all your rules." }
                  : { mood: "idle", title: "Ready when you are", line: "Your rules are checked as you type." };

  const rows: { label: string; value: string; state: "ok" | "no" | "idle" }[] = [
    { label: "Per payment", value: `max ${formatShort(state.tx_limit)}`, state: amount.ok ? (pass("tx") ? "ok" : "no") : "idle" },
    { label: "Today", value: `${formatShort(today.left)} left`, state: amount.ok ? (pass("daily") ? "ok" : "no") : "idle" },
    { label: state.restrict ? "On your list" : "Anyone allowed", value: validAddress ? name : "", state: validAddress ? (pass("recipient") ? "ok" : "no") : "idle" },
    { label: "Vault balance", value: formatShort(state.balance), state: amount.ok ? (pass("balance") ? "ok" : "no") : "idle" },
  ];

  const amountError = amountText && !amount.ok ? parseErrorText(amount.reason) : null;
  const close = () => {
    tx.cancel();
    setReviewing(false);
    refresh();
  };
  const open = () => {
    if (!tx.active) tx.reset();
    setSimRun((n) => n + 1);
    setReviewing(true);
  };
  const finish = () => {
    setReviewing(false);
    tx.reset();
    refresh();
    navigate("/app");
  };
  const send = () => {
    setSent({ amount: amountValue, name, at: now, left: today.left > amountValue ? today.left - amountValue : 0n });
    void tx.run(walletCall(vault, "transfer", { to: trimmed, amount: amountValue }), {
      vault,
      journal: { method: "transfer", to: trimmed, amount: amountValue },
    });
  };

  const changeAmount = (
    <>
      <button type="button" className="btn primary" onClick={close}>Change it</button>
      <Link className="btn" to="/app/rules">See my rules</Link>
    </>
  );

  return (
    <main className="app">
      <div className="wrap">
        <h1>Send USDC</h1>
        <div className="send">
          <section className="card pad stack">
            <div>
              <label className="fld" htmlFor="to">Who to</label>
              {state.recipients.length > 0 && (
                <div className="chips">
                  {state.recipients.map((a) => (
                    <button key={a} type="button" aria-pressed={trimmed === a} title={a} onClick={() => setTo(a)}>{labels[a] ?? short(a)}</button>
                  ))}
                </div>
              )}
              <input id="to" className="in mono" value={to} autoComplete="off" spellCheck={false} placeholder="G… address" onChange={(e) => setTo(e.target.value)} aria-invalid={Boolean(trimmed) && !validAddress} />
              {trimmed && !validAddress && !trimmed.startsWith("S") && <div className="field-error" role="alert">Addresses start with G or C and have 56 characters.</div>}
            </div>

            {trimmed.startsWith("S") && trimmed.length === 56 && (
              <Notice tone="bad"><b>That's a secret key</b>Clear it now and don't share it. Paste an address that starts with G.</Notice>
            )}
            {validAddress && !isSelf && state.restrict && !approved && (
              <Notice tone="bad">
                <b>Not on your list</b>
                {pending ? `They're added in ${countdown(Number(pending.effective_at) - now)}.` : `Adding them takes ${listWait}.`}
                {!pending && <div><Link className="btn sm" to={`/app/rules?add=${trimmed}`}>Add to my list</Link></div>}
              </Notice>
            )}
            {validAddress && !isSelf && cannotHold && (
              <Notice>
                <b>{recipientCheck.data?.exists ? "They can't hold USDC yet" : "This account isn't on Testnet yet"}</b>
                {recipientCheck.data?.exists ? "Ask them to add USDC in their wallet first." : "Ask them to get test XLM and add USDC first."}
              </Notice>
            )}
            {validAddress && !isSelf && recipientCheck.isError && <Notice><b>Couldn't check this account</b>Stellar didn't answer. It's checked again before you sign.</Notice>}

            <div>
              <label className="fld" htmlFor="amount">How much</label>
              <div className="bigin">
                <input id="amount" className="num" inputMode="decimal" autoComplete="off" placeholder="0" value={amountText} onChange={(e) => setAmountText(e.target.value)} aria-invalid={Boolean(amountError)} />
                <b>USDC</b>
              </div>
              {amountError && <div className="field-error" role="alert">{amountError}</div>}
            </div>
            <div className="row sp">
              <span>You can send up to <b className="num">{formatUsdc(max)}</b></span>
              <button type="button" className="btn sm" disabled={max === 0n} onClick={() => setAmountText(toInput(max))}>Use {formatShort(max)}</button>
            </div>
            <button type="button" className={`btn wide ${verdict.mood === "no" ? "" : "primary"}`} disabled={(!entered || cannotHold) && !tx.active} onClick={open}>
              {tx.active ? "See progress" : verdict.mood === "no" && entered ? "Ask the vault anyway" : "Review payment"}
            </button>
          </section>

          <aside className="card" aria-label="Your rules, checked">
            <div className={`guardbox ${verdict.mood === "no" ? "tomato" : verdict.mood === "ok" ? "lime" : "sky"}`}>
              <Donut size={130} fill="#ffb0d6" style={{ left: -30, bottom: -40 }} />
              <Guard key={verdict.mood} mood={verdict.mood} width={116} className="guard-pop" />
            </div>
            <div className="pad" aria-live="polite">
              <h3>{verdict.title}</h3>
              <p className="muted">{verdict.line}</p>
              <div className="checks">
                {rows.map((r) => (
                  <div className="check" key={r.label}>
                    <span className={`dot ${r.state === "ok" ? "lime" : r.state === "no" ? "tomato" : ""}`}>{r.state !== "idle" && <Icon name={r.state === "ok" ? "check" : "x"} label={r.state === "ok" ? "passes" : "fails"} size={13} />}</span>
                    {r.label}
                    <span className="check-v muted num">{r.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {reviewing && (
        <Sheet label="Send USDC" onClose={tx.view.step === "done" && tx.view.outcome?.kind === "confirmed" ? finish : close} locked={tx.active}>
          {tx.view.step ? (
            <TxFlow
              tx={tx}
              ask={`Send ${formatShort(sent?.amount ?? 0n)} USDC to ${sent?.name ?? ""}`}
              going={{ scene: "goP", title: `On its way to ${sent?.name ?? "them"}…` }}
              onRetry={() => { tx.reset(); setSimRun((n) => n + 1); }}
              onClose={close}
              blocked={changeAmount}
              done={(link) => (
                <FlowView
                  scene="sent"
                  rain
                  title="Sent!"
                  line={`${sent?.name ?? "They"} has it now.`}
                  actions={<><button type="button" className="btn primary" onClick={finish}>Done</button>{link}</>}
                >
                  <Receipt
                    rows={[["To", sent?.name ?? ""], ["Time", `${timeUtc(sent?.at ?? now).slice(0, 5)} UTC`], ["Left today", formatUsdc(sent?.left ?? 0n)]]}
                    total={`${formatUsdc(sent?.amount ?? 0n)} USDC`}
                    stamp="Sent"
                  />
                </FlowView>
              )}
            />
          ) : sim.status === "running" ? (
            <FlowView scene="key" title="Checking with your vault…"><Track /></FlowView>
          ) : sim.status === "blocked" && sim.error.kind === "unknown" ? (
            <FlowView scene="look" title="Couldn't check it" line="Nothing was signed or sent." actions={<><button type="button" className="btn primary" onClick={() => setSimRun((n) => n + 1)}>Try again</button><button type="button" className="btn ghost" onClick={close}>Close</button></>}>
              <p className="why">{reasonText(sim.error)}</p>
            </FlowView>
          ) : sim.status === "blocked" ? (
            <FlowView
              scene="blocked"
              shake
              title="Your vault said no"
              line={<>{reasonText(sim.error)} Nothing was signed or sent.</>}
              actions={
                <>
                  {["ExceedsTxLimit", "ExceedsDailyLimit", "InsufficientBalance"].includes(errorName(sim.error)) && max > 0n && (
                    <button type="button" className="btn primary" onClick={() => { setAmountText(toInput(max)); close(); }}>Use {formatShort(max)} instead</button>
                  )}
                  {errorName(sim.error) === "RecipientNotApproved" && <Link className="btn primary" to={`/app/rules?add=${trimmed}`}>Add to my list</Link>}
                  <button type="button" className="btn ghost" onClick={close}>Back</button>
                </>
              }
            />
          ) : (
            <FlowView
              scene="review"
              title={`Send ${formatShort(amountValue)} USDC?`}
              line={`To ${name}`}
              actions={<><button type="button" className="btn primary" onClick={send}>Approve in wallet</button><button type="button" className="btn ghost" onClick={close}>Back</button></>}
            >
              <div className="kv">
                <div><span>From</span><b>Your vault</b></div>
                <div><span>Left today after</span><b className="num">{formatUsdc(today.left > amountValue ? today.left - amountValue : 0n)} USDC</b></div>
                <div><span>Network fee</span><b>A fraction of 1 XLM</b></div>
              </div>
              <div className="full-addr">{trimmed}</div>
            </FlowView>
          )}
        </Sheet>
      )}
    </main>
  );
}
