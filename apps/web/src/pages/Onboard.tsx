import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useOptionalVault } from "../components/vaultContext";
import { FundPanel } from "../components/FundPanel";
import { Icon } from "../components/Icon";
import { Logo } from "../components/Logo";
import { TxProgress } from "../components/TxProgress";
import { Addr, Badge, Field, Notice, Spinner } from "../components/ui";
import { keys, useSigner } from "../hooks/queries";
import { useTx } from "../hooks/useTx";
import { formatUsdc, parseErrorText, parseUsdc, usdc } from "../lib/amount";
import { factoryCall } from "../lib/chain";
import { fundWithFriendbot } from "../lib/classic";
import { delayText, looksLikeAddress, short } from "../lib/format";
import { setLabel } from "../lib/labels";
import { useWallet } from "../wallet/context";

const PRESETS = [
  { id: "careful", name: "Careful", tx: 25, daily: 100 },
  { id: "everyday", name: "Everyday", tx: 50, daily: 200 },
  { id: "generous", name: "Generous", tx: 250, daily: 1000 },
] as const;

const DELAYS = [
  { secs: 60, label: "1 minute · demo" },
  { secs: 3600, label: "1 hour" },
  { secs: 86_400, label: "24 hours · recommended" },
];

type Step = "limits" | "recipients" | "review";

function Page({ owner, step, children }: { owner: string; step: number; children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ borderBottom: "2px solid var(--ink)" }}>
        <div className="wrap between" style={{ paddingTop: 18, paddingBottom: 18 }}>
          <Link to="/" style={{ color: "inherit", textDecoration: "none" }}><Logo /></Link>
          <span className="chip" title={owner}><Icon name="key" />Signer · {short(owner)}</span>
        </div>
      </header>
      <main style={{ maxWidth: 780, margin: "0 auto", padding: "44px 16px 64px", display: "flex", flexDirection: "column", gap: 26 }}>
        <div className="seg" role="img" aria-label={`Step ${step} of 4`} style={{ alignSelf: "flex-start" }}>
          {["Limits", "Recipients", "Review", "Fund"].map((name, i) => (
            <span key={name} className={i + 1 === step ? "on" : ""}>0{i + 1} {name}</span>
          ))}
        </div>
        {children}
      </main>
    </div>
  );
}

export default function Onboard() {
  const { address } = useWallet();
  const owner = address!;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const signer = useSigner(owner);
  const tx = useTx();

  const [step, setStep] = useState<Step>("limits");
  const [preset, setPreset] = useState<string>("everyday");
  const [txText, setTxText] = useState("50");
  const [dailyText, setDailyText] = useState("200");
  const [delaySecs, setDelaySecs] = useState(86_400);
  const [restrict, setRestrict] = useState(false);
  const [recipients, setRecipients] = useState<{ address: string; label: string }[]>([]);
  const [newAddr, setNewAddr] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [friendbot, setFriendbot] = useState<"idle" | "busy" | "error">("idle");

  const txParsed = parseUsdc(txText);
  const dailyParsed = parseUsdc(dailyText);
  const limitError =
    txParsed.ok && dailyParsed.ok && txParsed.value > dailyParsed.value ? "The per-payment limit can't be above the daily limit." : null;
  const limitsOk = txParsed.ok && dailyParsed.ok && !limitError;
  const delay = delayText(delaySecs);

  const addr = newAddr.trim();
  const addrError =
    addr && !looksLikeAddress(addr)
      ? "A Stellar address starts with G or C and is 56 characters."
      : recipients.some((r) => r.address === addr)
        ? "Already on the list."
        : null;

  const choosePreset = (id: string) => {
    setPreset(id);
    const p = PRESETS.find((x) => x.id === id);
    if (p) {
      setTxText(String(p.tx));
      setDailyText(String(p.daily));
    }
  };

  const create = () => {
    if (!txParsed.ok || !dailyParsed.ok) return;
    for (const r of recipients) if (r.label) setLabel(r.address, r.label);
    // Move to the fund step the moment the ledger confirms. The vault is then
    // found by the app shell, which would otherwise leave the create page.
    void tx.run(
      factoryCall("create_wallet", {
        owner,
        tx_limit: txParsed.value,
        daily_limit: dailyParsed.value,
        restrict,
        recipients: recipients.map((r) => r.address),
        delay_secs: BigInt(delaySecs),
      }),
    ).then((outcome) => {
      if (outcome?.kind === "confirmed") navigate("/app/create/fund");
    });
  };

  if (step === "limits") {
    return (
      <Page owner={owner} step={1}>
        <div>
          <div className="eyebrow accent">Create your vault</div>
          <h1 style={{ margin: "8px 0 0", font: "800 44px/1.02 var(--display)", letterSpacing: "-0.04em" }}>Set your limits before any money goes in.</h1>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: 17 }}>
            You are creating a contract you own. It starts with these rules, so the vault never exists without limits.
          </p>
        </div>

        <div role="radiogroup" aria-label="Limit preset" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 16 }}>
          {PRESETS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} className="card pad preset" onClick={() => choosePreset(p.id)}>
              <div className="eyebrow">{p.name}</div>
              <div className="h2" style={{ fontSize: 26, marginTop: 8 }}>{p.tx} / {p.daily.toLocaleString("en-US")}</div>
              <div className="small muted mono">per payment / per day</div>
            </button>
          ))}
          <button type="button" role="radio" aria-checked={preset === "custom"} className="card pad preset" onClick={() => setPreset("custom")}>
            <div className="eyebrow">Custom</div>
            <div className="h2" style={{ fontSize: 26, marginTop: 8 }}>Your own</div>
            <div className="small muted mono">type the amounts</div>
          </button>
        </div>

        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="row" style={{ gap: 16 }}>
            <div style={{ flex: "1 1 220px" }}>
              <Field label="Most per payment" htmlFor="tx" error={txText && !txParsed.ok ? parseErrorText(txParsed.reason) : null}>
                <div className="input-wrap">
                  <input id="tx" className="input" inputMode="decimal" value={txText} onChange={(e) => { setTxText(e.target.value); setPreset("custom"); }} />
                  <span className="unit">USDC</span>
                </div>
              </Field>
            </div>
            <div style={{ flex: "1 1 220px" }}>
              <Field label="Most per day" htmlFor="daily" error={dailyText && !dailyParsed.ok ? parseErrorText(dailyParsed.reason) : limitError}>
                <div className="input-wrap">
                  <input id="daily" className="input" inputMode="decimal" value={dailyText} onChange={(e) => { setDailyText(e.target.value); setPreset("custom"); }} />
                  <span className="unit">USDC</span>
                </div>
              </Field>
            </div>
          </div>
          <div className="small muted">The daily limit resets at 00:00 UTC, not 24 hours after your first payment.</div>
          <hr style={{ border: 0, borderTop: "1.5px dashed var(--rule-strong)", margin: 0, width: "100%" }} />
          <div>
            <div className="label">How long should loosening a rule take?</div>
            <div className="seg" role="radiogroup" aria-label="Delay before a looser rule applies">
              {DELAYS.map((d) => (
                <button key={d.secs} type="button" role="radio" aria-checked={delaySecs === d.secs} onClick={() => setDelaySecs(d.secs)}>
                  {d.label}
                </button>
              ))}
            </div>
            <div className="small muted" style={{ marginTop: 10, maxWidth: 620 }}>
              Making your rules stricter is always instant. Raising a limit, adding a recipient or turning off approved-only mode waits this long, and you can cancel during the wait. This protects you if someone gets hold of your key. It can't be changed later.
            </div>
            {delaySecs === 60 && <div className="small" style={{ marginTop: 8 }}><Badge tone="warn" icon="alert">1 minute is for trying things out. It gives almost no protection.</Badge></div>}
          </div>
        </div>

        <div className="between">
          <Link className="btn ghost" to="/">Back</Link>
          <button type="button" className="btn primary" disabled={!limitsOk} onClick={() => setStep("recipients")}>
            Continue to recipients <Icon name="arrow" />
          </button>
        </div>
      </Page>
    );
  }

  if (step === "recipients") {
    return (
      <Page owner={owner} step={2}>
        <div>
          <div className="eyebrow accent">Create your vault</div>
          <h1 style={{ margin: "8px 0 0", font: "800 44px/1.02 var(--display)", letterSpacing: "-0.04em" }}>Who can you pay?</h1>
          <p className="muted" style={{ margin: "10px 0 0", fontSize: 17 }}>
            Optional. With approved-only mode on, payments can only reach addresses on your list. A thief with your key couldn't pay a new address without waiting {delay}.
          </p>
        </div>
        <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <label className="switch">
            <input type="checkbox" checked={restrict} onChange={(e) => setRestrict(e.target.checked)} />
            Only allow payments to approved addresses <Badge tone="neutral" icon="shield">recommended</Badge>
          </label>
          {recipients.length > 0 && (
            <ul className="list">
              {recipients.map((r) => (
                <li key={r.address} className="between" style={{ display: "flex" }}>
                  <Addr address={r.address} label={r.label || undefined} link={false} />
                  <button type="button" className="btn sm ghost danger" onClick={() => setRecipients(recipients.filter((x) => x.address !== r.address))}>Remove</button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="row"
            style={{ gap: 12, alignItems: "flex-end" }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!looksLikeAddress(addr) || addrError) return;
              setRecipients([...recipients, { address: addr, label: newLabel.trim() }]);
              setNewAddr("");
              setNewLabel("");
            }}
          >
            <div style={{ flex: "2 1 300px" }}>
              <Field label="Address" htmlFor="r-addr" error={addrError}>
                <input id="r-addr" className="input" placeholder="G… or C…" spellCheck={false} autoComplete="off" value={newAddr} onChange={(e) => setNewAddr(e.target.value)} />
              </Field>
            </div>
            <div style={{ flex: "1 1 160px" }}>
              <Field label="Name (optional)" htmlFor="r-label">
                <input id="r-label" className="input" style={{ fontFamily: "var(--sans)" }} placeholder="Rent" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
              </Field>
            </div>
            <button type="submit" className="btn" disabled={!addr || Boolean(addrError)}><Icon name="plus" />Add</button>
          </form>
          <div className="small muted">Recipients you add now are approved straight away. Ones you add later wait {delay}. Names stay in this browser and are never stored on-chain.</div>
          {restrict && recipients.length === 0 && (
            <Notice tone="warn">With approved-only mode on and no recipients, every payment is blocked until you add one, which takes {delay}.</Notice>
          )}
        </div>
        <div className="between">
          <button type="button" className="btn ghost" onClick={() => setStep("limits")}><Icon name="back" />Back</button>
          <button type="button" className="btn primary" onClick={() => setStep("review")}>Review <Icon name="arrow" /></button>
        </div>
      </Page>
    );
  }

  // Review and create
  const unfunded = signer.data && !signer.data.exists;
  return (
    <Page owner={owner} step={3}>
      <div>
        <div className="eyebrow accent">Create your vault</div>
        <h1 style={{ margin: "8px 0 0", font: "800 44px/1.02 var(--display)", letterSpacing: "-0.04em" }}>Check, then create.</h1>
      </div>
      <section className="card" style={{ overflow: "hidden" }}>
        <div className="card-head"><h2 className="h2">Your vault</h2><span className="tag">testnet</span></div>
        <div className="pad" style={{ display: "flex", flexDirection: "column", gap: 0 }}>
          {[
            ["Most per payment", `${formatUsdc(txParsed.ok ? txParsed.value : usdc(0))} USDC`],
            ["Most per day (UTC)", `${formatUsdc(dailyParsed.ok ? dailyParsed.value : usdc(0))} USDC`],
            ["Recipients", restrict ? `approved only · ${recipients.length} on the list` : "anyone"],
            ["Loosening a rule takes", delay],
            ["Owner (only signer)", short(owner)],
          ].map(([k, v]) => (
            <div key={k} className="between" style={{ padding: "12px 0", borderBottom: "1.5px dashed var(--rule)" }}>
              <span className="eyebrow">{k}</span>
              <span className="mono" style={{ fontWeight: 500 }}>{v}</span>
            </div>
          ))}
          <p className="small muted" style={{ margin: "14px 0 0" }}>
            You're deploying a contract you own. Only your signer can move funds or change these rules, and it can only move funds within them.
          </p>
        </div>
      </section>

      {signer.isPending && <Spinner label="Checking your signer account…" />}
      {unfunded && (
        <Notice tone="warn">
          <strong>Your signer account isn't on Testnet yet</strong>
          Creating the vault costs a small network fee in test XLM. Friendbot gives you test XLM for free.
          <div>
            <button
              type="button"
              className="btn sm primary"
              disabled={friendbot === "busy"}
              onClick={() => {
                setFriendbot("busy");
                fundWithFriendbot(owner)
                  .then(() => queryClient.invalidateQueries({ queryKey: keys.signer(owner) }))
                  .then(() => setFriendbot("idle"))
                  .catch(() => setFriendbot("error"));
              }}
            >
              {friendbot === "busy" ? "Asking Friendbot…" : "Fund with Friendbot"}
            </button>
          </div>
          {friendbot === "error" && <span className="field-error">Friendbot didn't answer. Try again in a moment.</span>}
        </Notice>
      )}

      {tx.view.step ? (
        <TxProgress view={tx.view} successText="Your vault exists" doneLabel="Fund it" onDone={() => { tx.reset(); navigate("/app/create/fund"); }} />
      ) : (
        <div className="between">
          <button type="button" className="btn ghost" onClick={() => setStep("recipients")}><Icon name="back" />Back</button>
          <button type="button" className="btn primary lg" disabled={!limitsOk || Boolean(unfunded) || signer.isPending} onClick={create}>
            Create vault in your wallet <Icon name="arrow" />
          </button>
        </div>
      )}
    </Page>
  );
}

export function FundStep() {
  const { address } = useWallet();
  const vault = useOptionalVault();
  const navigate = useNavigate();
  if (!address) return null;
  if (!vault) {
    return (
      <Page owner={address} step={4}>
        <Spinner label="Your vault is confirmed. Loading it…" />
      </Page>
    );
  }
  return (
    <Page owner={address} step={4}>
      <div>
        <div className="eyebrow accent">Your vault is live</div>
        <h1 style={{ margin: "8px 0 0", font: "800 44px/1.02 var(--display)", letterSpacing: "-0.04em" }}>Put some test USDC in.</h1>
        <p className="muted" style={{ margin: "10px 0 0", fontSize: 17 }}>
          Your vault holds {formatUsdc(vault.state.balance)} USDC. A contract can hold USDC directly; your signer only needs it to move some in.
        </p>
      </div>
      <FundPanel owner={address} vault={vault.vault} onFunded={() => navigate("/app")} />
      <div className="between">
        <span />
        <button type="button" className="btn" onClick={() => navigate("/app")}>{vault.state.balance > 0n ? "Go to my vault" : "Skip for now"} <Icon name="arrow" /></button>
      </div>
    </Page>
  );
}
