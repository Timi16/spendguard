import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Burst, Donut } from "../art/Scene";
import { DepositFlow } from "../components/Deposit";
import { FlowView } from "../components/FlowView";
import { Icon } from "../components/Icon";
import { Logo } from "../components/Logo";
import { Sheet } from "../components/Sheet";
import { TxFlow } from "../components/TxFlow";
import { useOptionalVault, type VaultContextValue } from "../components/vaultContext";
import { Field, Notice, Spinner } from "../components/ui";
import { keys, useSigner } from "../hooks/queries";
import { useDeposit } from "../hooks/useDeposit";
import { useTitle } from "../hooks/useTitle";
import { useTx } from "../hooks/useTx";
import { formatShort, parseErrorText, parseUsdc } from "../lib/amount";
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
  { secs: 60, label: "1 min" },
  { secs: 3600, label: "1 hour" },
  { secs: 86_400, label: "24 hours" },
];

type Step = "limits" | "recipients" | "review";

function Page({ owner, step, children }: { owner: string; step: number; children: ReactNode }) {
  useTitle("Create your vault");
  const { disconnect } = useWallet();
  return (
    <div className="create">
      <header className="top">
        <div className="wrap">
          <Link to="/" className="brand-link"><Logo /></Link>
          <span className="row">
            <b className="small">Step {step} of 4</b>
            <button type="button" className="btn sm num" title={`${owner}. Disconnect`} onClick={() => void disconnect()}>{short(owner)} <Icon name="logout" /></button>
          </span>
        </div>
      </header>
      <main className="app">
        <Burst size={180} fill="#c9f04f" points={14} className="wide-only" style={{ left: -60, top: 80 }} />
        <Donut size={230} fill="#ffb0d6" hole="#fff6e9" className="wide-only" style={{ right: -70, bottom: -20 }} />
        <div className="wrap narrow">{children}</div>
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
  const [sheet, setSheet] = useState(false);

  const txParsed = parseUsdc(txText);
  const dailyParsed = parseUsdc(dailyText);
  const limitError = txParsed.ok && dailyParsed.ok && txParsed.value > dailyParsed.value ? "Can't be above the daily limit." : null;
  const limitsOk = txParsed.ok && dailyParsed.ok && !limitError;
  const delay = delayText(delaySecs);

  const addr = newAddr.trim();
  const addrError =
    addr && !looksLikeAddress(addr) ? "Addresses start with G or C and have 56 characters." : recipients.some((r) => r.address === addr) ? "Already on the list." : null;

  const create = () => {
    if (!txParsed.ok || !dailyParsed.ok) return;
    for (const r of recipients) if (r.label) setLabel(r.address, r.label);
    tx.reset();
    setSheet(true);
    // Move to the fund step the moment the ledger confirms. The vault is then
    // found by the app shell, which would otherwise leave the create page.
    void tx
      .run(
        factoryCall("create_wallet", {
          owner,
          tx_limit: txParsed.value,
          daily_limit: dailyParsed.value,
          restrict,
          recipients: recipients.map((r) => r.address),
          delay_secs: BigInt(delaySecs),
        }),
      )
      .then((outcome) => {
        if (outcome?.kind === "confirmed") navigate("/app/create/fund");
      });
  };
  const closeSheet = () => {
    tx.cancel();
    setSheet(false);
  };

  if (step === "limits") {
    return (
      <Page owner={owner} step={1}>
        <h1>Pick your limits</h1>
        <div className="g3 tight" role="radiogroup" aria-label="Limits">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} className="card pre" onClick={() => { setPreset(p.id); setTxText(String(p.tx)); setDailyText(String(p.daily)); }}>
              {p.name}
              <b>{p.tx} <span>a payment</span></b>
              <span className="small">{p.daily.toLocaleString("en-US")} a day</span>
            </button>
          ))}
        </div>
        <section className="card pad stack">
          <div className="g2 tight">
            <Field label="Per payment" htmlFor="tx" error={txText && !txParsed.ok ? parseErrorText(txParsed.reason) : limitError}>
              <input id="tx" className="in num" inputMode="decimal" autoComplete="off" value={txText} onChange={(e) => { setTxText(e.target.value); setPreset("custom"); }} />
            </Field>
            <Field label="Per day" htmlFor="daily" error={dailyText && !dailyParsed.ok ? parseErrorText(dailyParsed.reason) : null} hint="Resets at midnight UTC.">
              <input id="daily" className="in num" inputMode="decimal" autoComplete="off" value={dailyText} onChange={(e) => { setDailyText(e.target.value); setPreset("custom"); }} />
            </Field>
          </div>
          <div>
            <span className="fld">Wait before a rule can loosen</span>
            <div className="seg" role="radiogroup" aria-label="Wait before a rule can loosen">
              {DELAYS.map((d) => <button key={d.secs} type="button" role="radio" aria-checked={delaySecs === d.secs} onClick={() => setDelaySecs(d.secs)}>{d.label}</button>)}
            </div>
            <p className="small muted gap">
              {delaySecs === 60 ? "For trying things out. It gives almost no protection. " : "Time for you to spot and cancel a change you didn't make. "}
              You can't change this later.
            </p>
          </div>
        </section>
        <div className="row sp">
          <Link className="btn ghost" to="/">Back</Link>
          <button type="button" className="btn primary" disabled={!limitsOk} onClick={() => setStep("recipients")}>Next</button>
        </div>
      </Page>
    );
  }

  if (step === "recipients") {
    return (
      <Page owner={owner} step={2}>
        <div><h1>Who can you pay?</h1><p className="muted">Optional. You can change this later.</p></div>
        <section className="card list">
          <div className="row sp pad nowrap">
            <div><h3 id="only">Only pay people on my list</h3><p className="small muted">{restrict ? "Everyone else is blocked." : "Off. Anyone can be paid, within your limits."}</p></div>
            <button type="button" role="switch" aria-checked={restrict} aria-labelledby="only" className="tog" onClick={() => setRestrict(!restrict)}><i /></button>
          </div>
          {recipients.map((r) => (
            <div className="li" key={r.address}>
              <span className="ico lilac" aria-hidden="true"><b>{(r.label || r.address.slice(1)).charAt(0).toUpperCase()}</b></span>
              <div className="li-main"><b>{r.label || short(r.address)}</b><span className="mono muted" title={r.address}>{short(r.address)}</span></div>
              <button type="button" className="btn sm" onClick={() => setRecipients(recipients.filter((x) => x.address !== r.address))}>Remove</button>
            </div>
          ))}
          <form
            className="list-foot stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!looksLikeAddress(addr) || addrError) return;
              setRecipients([...recipients, { address: addr, label: newLabel.trim() }]);
              setNewAddr("");
              setNewLabel("");
            }}
          >
            <Field label="Address" htmlFor="r-addr" error={addrError}>
              <input id="r-addr" className="in mono" placeholder="G… or C…" spellCheck={false} autoComplete="off" value={newAddr} onChange={(e) => setNewAddr(e.target.value)} />
            </Field>
            <Field label="Name" htmlFor="r-label" hint="Only saved in this browser.">
              <input id="r-label" className="in" placeholder="Mum" autoComplete="off" maxLength={40} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
            </Field>
            <div><button type="submit" className="btn sm" disabled={!addr || Boolean(addrError)}><Icon name="plus" />Add</button></div>
          </form>
        </section>
        <p className="small muted">People you add now are on your list straight away. Later it takes {delay}.</p>
        {restrict && recipients.length === 0 && <Notice>Your list is empty, so every payment will be blocked.</Notice>}
        <div className="row sp">
          <button type="button" className="btn ghost" onClick={() => setStep("limits")}>Back</button>
          <button type="button" className="btn primary" onClick={() => setStep("review")}>Next</button>
        </div>
      </Page>
    );
  }

  // Review and create
  const unfunded = signer.data && !signer.data.exists;
  return (
    <Page owner={owner} step={3}>
      <div><h1>Look right?</h1><p className="muted">This makes a vault only you can sign for.</p></div>
      <section className="card">
        <div className="kv bare">
          <div><span>Per payment</span><b>{txParsed.ok ? formatShort(txParsed.value) : ""} USDC</b></div>
          <div><span>Per day</span><b>{dailyParsed.ok ? formatShort(dailyParsed.value) : ""} USDC</b></div>
          <div><span>Who you pay</span><b>{restrict ? `Only my list (${recipients.length})` : "Anyone"}</b></div>
          <div><span>Wait to loosen</span><b>{delay}</b></div>
          <div><span>Your wallet</span><b className="mono">{short(owner)}</b></div>
        </div>
      </section>
      {signer.isPending && <Spinner label="Checking your wallet…" />}
      {unfunded && (
        <Notice>
          <b>First, a little fuel</b>
          Stellar charges tiny fees in XLM. This is free test XLM.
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
              {friendbot === "busy" ? "Filling up…" : "Get free XLM"}
            </button>
          </div>
          {friendbot === "error" && <span className="field-error">The XLM faucet didn't answer. Try again in a moment.</span>}
        </Notice>
      )}
      <div className="row sp">
        <button type="button" className="btn ghost" onClick={() => setStep("recipients")}>Back</button>
        <button type="button" className="btn primary" disabled={!limitsOk || Boolean(unfunded) || signer.isPending} onClick={tx.active ? () => setSheet(true) : create}>{tx.active ? "See progress" : "Create my vault"}</button>
      </div>
      {sheet && tx.view.step && (
        <Sheet label="Create your vault" onClose={closeSheet} locked={tx.active}>
          <TxFlow
            tx={tx}
            ask="Create your vault"
            going={{ scene: "build", title: "Building your vault…" }}
            onRetry={create}
            onClose={closeSheet}
            done={(link) => <FlowView scene="built" rain title="Your vault is ready" actions={<><button type="button" className="btn primary" onClick={() => navigate("/app/create/fund")}>Add USDC</button>{link}</>} />}
          />
        </Sheet>
      )}
    </Page>
  );
}

function FundPanel({ vault }: { vault: VaultContextValue }) {
  const navigate = useNavigate();
  const deposit = useDeposit(vault.owner, vault.vault, vault.state.balance);
  const home = () => navigate("/app");
  return (
    <Page owner={vault.owner} step={4}>
      <div><h1>Your vault is ready</h1><p className="muted">Put some test USDC in.</p></div>
      <div className="sheet inline"><DepositFlow d={deposit} onDone={home} onClose={deposit.open} onSend={() => navigate("/app/send")} /></div>
      <div className="row sp"><span /><button type="button" className="btn ghost" onClick={home}>{vault.state.balance > 0n ? "Go to my vault" : "Skip for now"}</button></div>
    </Page>
  );
}

export function FundStep() {
  const { address } = useWallet();
  const vault = useOptionalVault();
  if (!address) return null;
  if (!vault) return <Page owner={address} step={4}><Spinner label="Your vault is confirmed. Loading it…" /></Page>;
  return <FundPanel vault={vault} />;
}
