import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useVault } from "../components/vaultContext";
import { Icon } from "../components/Icon";
import { Receipt } from "../components/Receipt";
import { ErrorText, TxProgress } from "../components/TxProgress";
import { Addr, Badge, Field, Notice, Spinner } from "../components/ui";
import { contractUrl } from "../config/network";
import { useNow } from "../hooks/useNow";
import { useTx } from "../hooks/useTx";
import { formatExact, formatUsdc, parseErrorText, parseUsdc, toInput } from "../lib/amount";
import { simulate, walletCall } from "../lib/chain";
import { accountExists, hasUsdcTrustline } from "../lib/classic";
import { type ChainError, errorName } from "../lib/errors";
import { countdown, delayText, looksLikeAddress, short, timeUtc } from "../lib/format";
import { addJournal } from "../lib/journal";
import { getLabels } from "../lib/labels";
import { checkAll, maxSendable } from "../lib/policy";

type Step = "recipient" | "amount" | "review";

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

export default function Send() {
  const { owner, vault, state, refresh } = useVault();
  const navigate = useNavigate();
  const now = useNow();
  const labels = getLabels();
  const tx = useTx();

  const [step, setStep] = useState<Step>("recipient");
  const [to, setTo] = useState("");
  const [amountText, setAmountText] = useState("");
  // The simulation result for one exact payment. A result for a different
  // payment than the one on screen means a fresh check is running.
  type SimResult = { status: "ok" } | { status: "blocked"; error: ChainError };
  const [simResult, setSimResult] = useState<{ key: string; result: SimResult } | null>(null);
  const journaled = useRef(new Set<string>());

  const rules = { tx_limit: state.tx_limit, daily_limit: state.daily_limit, restrict: state.restrict };
  const stored = { day: state.day, spent: state.spent_today };
  const ledgerNow = BigInt(Math.max(now, Number(state.ledger_time)));
  const max = maxSendable(rules, stored, ledgerNow, state.balance);

  const trimmed = to.trim();
  const validAddress = looksLikeAddress(trimmed);
  const isSelf = trimmed === vault;
  const approved = state.recipients.includes(trimmed);
  const pending = state.pending_recipients.find((p) => p.addr === trimmed);
  const recipientCheck = useRecipientCheck(trimmed);
  const cannotHold = recipientCheck.data && (!recipientCheck.data.exists || !recipientCheck.data.trustline);
  const recipientBlocked = isSelf || (state.restrict && !approved);

  const amount = parseUsdc(amountText);
  const amountValue = amount.ok ? amount.value : 0n;
  const checks = useMemo(
    () =>
      checkAll(rules, stored, ledgerNow, {
        amount: amountValue,
        balance: state.balance,
        to_is_self: isSelf,
        to_is_approved: approved,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [amountValue, state, isSelf, approved, ledgerNow],
  );
  const name = labels[trimmed];

  // Simulate against the live contract whenever a payment is reviewed.
  const simKey = step === "review" && amount.ok ? `${trimmed}|${amount.value}` : null;
  useEffect(() => {
    if (!simKey || !amount.ok) return;
    let alive = true;
    const finish = (result: SimResult) => alive && setSimResult({ key: simKey, result });
    simulate(walletCall(vault, "transfer", { to: trimmed, amount: amount.value }), owner)
      .then((r) => {
        if (r.ok) return finish({ status: "ok" });
        finish({ status: "blocked", error: r.error });
        // Record a blocked payment once per exact payment, not per re-render.
        if (!alive || journaled.current.has(simKey)) return;
        journaled.current.add(simKey);
        addJournal({
          vault,
          kind: "blocked",
          method: "transfer",
          to: trimmed,
          amount: amount.value.toString(),
          errorName: errorName(r.error),
        });
      })
      .catch((e: unknown) => finish({ status: "blocked", error: { kind: "unknown", raw: e instanceof Error ? e.message : String(e) } }));
    return () => {
      alive = false;
    };
    // Re-run only when the payment being reviewed changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simKey]);
  const sim: { status: "idle" | "running" } | SimResult =
    !simKey ? { status: "idle" } : simResult?.key === simKey ? simResult.result : { status: "running" };

  const ruleLabels: Record<string, string> = {
    tx: `Per payment ≤ ${formatUsdc(state.tx_limit)}`,
    daily: `Left today ${formatUsdc(state.remaining_today)}`,
    recipient: state.restrict ? "Recipient approved" : "Any recipient",
    balance: `Balance ${formatUsdc(state.balance)}`,
  };
  const receiptChecks = checks.map((c) => ({ label: ruleLabels[c.id], pass: c.pass }));
  const leftAfter = state.remaining_today - amountValue;

  const stepper = (
    <div className="seg" role="img" aria-label={`Step ${step === "recipient" ? 1 : step === "amount" ? 2 : 3} of 3`}>
      <span className={step === "recipient" ? "on" : ""}>01 Recipient</span>
      <span className={step === "amount" ? "on" : ""}>02 Amount</span>
      <span className={step === "review" ? "on" : ""}>03 Review</span>
    </div>
  );

  const header = (
    <div className="between">
      <div>
        <h1 className="h1">Send USDC</h1>
        <div className="small muted" style={{ marginTop: 6 }}>From your vault, within your rules</div>
      </div>
      {stepper}
    </div>
  );

  if (step === "recipient") {
    const chips = state.recipients;
    return (
      <main className="main">
        {header}
        <section className="card pad" style={{ maxWidth: 760, display: "flex", flexDirection: "column", gap: 18 }}>
          {chips.length > 0 && (
            <div>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Approved recipients</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {chips.map((a) => (
                  <button key={a} type="button" className="chip" style={{ cursor: "pointer" }} onClick={() => setTo(a)}>
                    {labels[a] && <strong style={{ fontFamily: "var(--sans)" }}>{labels[a]}</strong>}
                    {short(a)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Field
            label="Recipient's Stellar address"
            htmlFor="to"
            error={trimmed && !validAddress ? "A Stellar address starts with G (an account) or C (a contract) and is 56 characters." : null}
            hint="Paste a public address. Never a secret key: SpendGuard never asks for one."
          >
            <input
              id="to"
              className="input"
              value={to}
              autoComplete="off"
              spellCheck={false}
              placeholder="G…"
              onChange={(e) => setTo(e.target.value)}
              aria-invalid={Boolean(trimmed) && !validAddress}
            />
          </Field>
          {trimmed.startsWith("S") && trimmed.length === 56 && (
            <Notice tone="bad"><strong>That is a secret key</strong>Clear it now and don't share it. Paste the public address, which starts with G.</Notice>
          )}
          {validAddress && isSelf && <Notice tone="bad"><strong>That's your vault's own address</strong>Paying the vault from itself is refused by the contract.</Notice>}
          {validAddress && !isSelf && state.restrict && !approved && (
            <Notice tone="bad">
              <strong>This address isn't on your approved list</strong>
              {pending
                ? `It becomes approved at ${timeUtc(Number(pending.effective_at))} UTC (in ${countdown(Number(pending.effective_at) - now)}). The contract will block payments to it until then.`
                : `Approved-only mode is on, so the contract will block this payment. Adding it takes ${delayText(Number(state.delay_secs))}.`}
              {!pending && (
                <div><Link className="btn sm" to={`/app/policies?add=${trimmed}`}>Add to approved list</Link></div>
              )}
            </Notice>
          )}
          {validAddress && !isSelf && cannotHold && (
            <Notice tone="warn">
              <strong>{recipientCheck.data?.exists ? "This account can't hold USDC yet" : "This account doesn't exist on Testnet yet"}</strong>
              {recipientCheck.data?.exists
                ? "It has no USDC trustline, so the USDC contract would refuse the payment. Ask them to add USDC in their wallet first."
                : "It has never been funded. Ask them to fund it with test XLM and add USDC first."}
            </Notice>
          )}
          {validAddress && !isSelf && recipientCheck.isError && (
            <Notice tone="warn">
              <strong>Couldn't check this account</strong>
              Stellar Testnet didn't answer, so we can't tell whether it can hold USDC. You can continue; the payment will be checked again before you sign.
            </Notice>
          )}
          {validAddress && !isSelf && approved && <div><Badge tone="ok">approved{name ? ` · ${name}` : ""}</Badge></div>}
          <div className="between">
            <Link className="btn ghost" to="/app">Cancel</Link>
            <button type="button" className="btn primary" disabled={!validAddress || recipientBlocked || Boolean(cannotHold)} onClick={() => setStep("amount")}>
              Continue <Icon name="arrow" />
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (step === "amount") {
    const amountError = amountText && !amount.ok ? parseErrorText(amount.reason) : null;
    return (
      <main className="main">
        {header}
        <div className="row" style={{ alignItems: "flex-start" }}>
          <section className="card pad" style={{ flex: "1 1 440px", display: "flex", flexDirection: "column", gap: 18 }}>
            <div className="small">To <Addr address={trimmed} label={name} /></div>
            <Field label="Amount" htmlFor="amount" error={amountError}>
              <div className="input-wrap">
                <input
                  id="amount"
                  className="input amount-input"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amountText}
                  autoFocus
                  onChange={(e) => setAmountText(e.target.value)}
                  aria-invalid={Boolean(amountError)}
                />
                <span className="unit">USDC</span>
              </div>
            </Field>
            <div className="between small">
              <span>You can send up to <strong>{formatUsdc(max)} USDC</strong> right now.</span>
              <button type="button" className="btn sm" disabled={max === 0n} onClick={() => setAmountText(toInput(max))}>Max</button>
            </div>
            <div className="small muted">The smallest of: vault balance, per-payment limit, what is left today.</div>
            <div className="between">
              <button type="button" className="btn ghost" onClick={() => setStep("recipient")}><Icon name="back" />Back</button>
              <button type="button" className="btn primary" disabled={!amount.ok} onClick={() => setStep("review")}>
                Review <Icon name="arrow" />
              </button>
            </div>
          </section>
          <aside className="card pad" style={{ flex: "0 1 360px", minWidth: 280 }} aria-label="Policy check preview">
            <div className="between"><h2 className="h2">Policy check</h2><span className="eyebrow">preview</span></div>
            <ul className="list" style={{ marginTop: 14, gap: 10 }}>
              {checks.map((c) => (
                <li key={c.id} style={{ fontSize: 14 }}>
                  <span style={{ color: !amount.ok ? "var(--muted)" : c.pass ? "var(--ok)" : "var(--bad)" }}>
                    <Icon name={!amount.ok ? "clock" : c.pass ? "check" : "x"} />
                  </span>
                  <span>{ruleLabels[c.id]}</span>
                </li>
              ))}
            </ul>
            <div className="small muted" style={{ marginTop: 12 }}>The contract checks these again when the payment executes.</div>
          </aside>
        </div>
      </main>
    );
  }

  // Review
  const blocked = sim.status === "blocked" ? sim.error : null;
  const done = tx.view.step === "done";
  const stamp = sim.status === "ok" ? "pass" : blocked ? "blocked" : null;
  const blockedName = blocked ? errorName(blocked) : "";
  const canSendMaxInstead = blocked && (blockedName === "ExceedsTxLimit" || blockedName === "ExceedsDailyLimit") && max > 0n;

  return (
    <main className="main">
      {header}
      <div className="row" style={{ alignItems: "flex-start" }}>
        <section className={`card${blocked ? " blocked" : ""}`} style={{ flex: "1 1 440px", overflow: "hidden" }} role={blocked ? "alert" : undefined}>
          <div className="card-head">
            <h2 className="h2">{blocked ? "Blocked by your rules" : "Review payment"}</h2>
            {sim.status === "running" && <Spinner label="Checking with the contract…" />}
            {sim.status === "ok" && <Badge tone="ok">Simulated on-chain</Badge>}
            {blocked && <Badge tone="bad">Nothing was signed</Badge>}
          </div>
          <div className="pad" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div>
              <div className="eyebrow">{blocked ? "You tried to send" : "You send"}</div>
              <div style={{ font: "800 60px/1.05 var(--display)", letterSpacing: "-0.04em", marginTop: 6 }}>
                {formatUsdc(amountValue)} <span style={{ font: "500 20px/1 var(--mono)", letterSpacing: 0 }}>USDC</span>
              </div>
            </div>

            {blocked && (
              <div style={{ fontSize: 17, lineHeight: 1.5 }}>
                {blockedName === "ExceedsTxLimit" && <>This payment is <strong>{formatUsdc(amountValue)} USDC</strong>. Your limit for a single payment is <strong>{formatUsdc(state.tx_limit)} USDC</strong>.</>}
                {blockedName === "ExceedsDailyLimit" && <>You have <strong>{formatUsdc(state.remaining_today)} USDC</strong> left today. It resets at 00:00 UTC (in {countdown(Number(state.resets_at) - now)}).</>}
                {blockedName === "RecipientNotApproved" && <>Approved-only mode is on and this address isn't on your list.</>}
                {blockedName === "InsufficientBalance" && <>Your vault holds <strong>{formatUsdc(state.balance)} USDC</strong>.</>}
                {!["ExceedsTxLimit", "ExceedsDailyLimit", "RecipientNotApproved", "InsufficientBalance"].includes(blockedName) && (
                  <>The network refused this payment: <ErrorText error={blocked} />.</>
                )}
              </div>
            )}

            {!blocked && (
              <div style={{ border: "2px solid var(--ink)", borderRadius: 16, overflow: "hidden", background: "var(--surface)" }}>
                <div className="between" style={{ padding: "14px 16px", borderBottom: "1.5px dashed var(--rule)" }}>
                  <span className="eyebrow">From</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}><Icon name="shield" /><strong>Vault</strong><Addr address={vault} /></span>
                </div>
                <div className="between" style={{ padding: "14px 16px", borderBottom: "1.5px dashed var(--rule)" }}>
                  <span className="eyebrow">To</span>
                  <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <Addr address={trimmed} label={name} />
                    {approved && <Badge tone="ok">approved</Badge>}
                  </span>
                </div>
                <div className="between" style={{ padding: "14px 16px" }}>
                  <span className="eyebrow">Network fee</span>
                  <span className="small">a fraction of 1 XLM, paid by your signer <span className="mono">{short(owner)}</span></span>
                </div>
              </div>
            )}

            {tx.view.step ? (
              <TxProgress
                view={tx.view}
                successText={`${formatUsdc(amountValue)} USDC sent`}
                onDone={() => {
                  tx.reset();
                  refresh();
                  navigate("/app");
                }}
              />
            ) : blocked ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                {canSendMaxInstead && (
                  <button type="button" className="btn primary" onClick={() => { setAmountText(toInput(max)); setStep("amount"); }}>
                    Send {formatUsdc(max)} instead
                  </button>
                )}
                {(blockedName === "ExceedsTxLimit" || blockedName === "ExceedsDailyLimit") && <Link className="btn" to="/app/policies">Change limit</Link>}
                {blockedName === "RecipientNotApproved" && <Link className="btn" to={`/app/policies?add=${trimmed}`}>Add recipient</Link>}
                <button type="button" className="btn ghost" onClick={() => setStep("amount")}><Icon name="back" />Back</button>
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                <button
                  type="button"
                  className="btn primary"
                  style={{ flex: "1 1 240px" }}
                  disabled={sim.status !== "ok"}
                  onClick={() =>
                    void tx.run(walletCall(vault, "transfer", { to: trimmed, amount: amountValue }), {
                      vault,
                      journal: { method: "transfer", to: trimmed, amount: amountValue },
                    })
                  }
                >
                  Sign and send in your wallet <Icon name="arrow" />
                </button>
                <button type="button" className="btn" onClick={() => setStep("amount")}>Back</button>
              </div>
            )}

            {!done && (
              <div className="small muted">
                These rules are checked by your vault contract{" "}
                <a href={contractUrl(vault)} target="_blank" rel="noreferrer">{short(vault)}</a> when the payment executes, not by this app.
                The payment shows as sent only after the ledger confirms it.
              </div>
            )}
          </div>
        </section>

        <aside style={{ flex: "0 1 400px", minWidth: 300 }}>
          <Receipt
            key={`${amountText}-${sim.status}`}
            rows={[
              ["Time", `${timeUtc(now)} UTC`],
              ["From", `Vault ${short(vault)}`],
              ["To", `${name ? `${name} ` : ""}${short(trimmed)}`],
            ]}
            checks={receiptChecks}
            total={amountValue}
            footer={
              blocked
                ? [["Reason", blockedName], ["Contract error", blocked.kind === "contract" || blocked.kind === "token" ? `#${blocked.code}` : "—"]]
                : [["Left today after", formatExact(leftAfter > 0n ? leftAfter : 0n)], ["Resets", `00:00 UTC · ${countdown(Number(state.resets_at) - now)}`]]
            }
            stamp={stamp}
            strip={blocked ? "Not submitted" : sim.status === "ok" ? `All ${receiptChecks.length} rules pass` : "Checking"}
            stripBad={Boolean(blocked)}
            note="Checked by contract, not this app"
          />
        </aside>
      </div>
    </main>
  );
}
