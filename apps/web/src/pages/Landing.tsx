import { useNavigate } from "react-router-dom";

import { Icon } from "../components/Icon";
import { Logo, Mark } from "../components/Logo";
import { Badge } from "../components/ui";
import { NETWORK, contractUrl } from "../config/network";
import { useWallet } from "../wallet/context";

function useConnect() {
  const { address, connect } = useWallet();
  const navigate = useNavigate();
  return {
    connected: Boolean(address),
    go: async () => {
      const a = address ?? (await connect());
      if (a) navigate("/app");
    },
  };
}

function ConnectButton({ size = "lg", label }: { size?: "sm" | "lg"; label?: string }) {
  const { connected, go } = useConnect();
  return (
    <button type="button" className={`btn primary ${size}`} onClick={() => void go()}>
      {label ?? (connected ? "Open my vault" : "Connect wallet")}
      {size === "lg" && <Icon name="arrow" />}
    </button>
  );
}

const CODE = `// contracts/wallet/src/lib.rs
pub fn transfer(env: Env, to: Address, amount: i128)
    -> Result<(), Error> {
    let mut st = State::load(&env);
    st.cfg.owner.require_auth();        // only you
    st.resolve(&env, now);              // apply due changes

    // amount, per-payment, daily, recipient, balance
    let spend = policy::evaluate(
        &st.rules(), st.spend(), now, &request,
    )?;                                 // any failure stops here

    st.daily = spend;                   // record first
    st.save(&env);
    token.transfer(&me, &to, &amount);  // then pay
    Ok(())
}`;

function Code() {
  // Comments and keywords coloured without parsing anything risky: the text is fixed.
  return (
    <div className="code" role="img" aria-label="The transfer function of the vault contract" style={{ flex: "1 1 520px", minWidth: 0 }}>
      {CODE.split("\n").map((line, i) => {
        const at = line.indexOf("//");
        const code = at >= 0 ? line.slice(0, at) : line;
        const comment = at >= 0 ? line.slice(at) : "";
        const parts = code.split(/(\bpub fn\b|\blet mut\b|\blet\b|\?)/);
        return (
          <div key={i}>
            {parts.map((p, j) =>
              p === "?" ? <span key={j} className="e">?</span> : ["pub fn", "let mut", "let"].includes(p) ? <span key={j} className="k">{p}</span> : p,
            )}
            {comment && <span className="c">{comment}</span>}
            {line === "" && " "}
          </div>
        );
      })}
    </div>
  );
}

export default function Landing() {
  return (
    <div style={{ background: "var(--bg)" }}>
      <header style={{ borderBottom: "2px solid var(--ink)" }}>
        <div className="wrap between" style={{ paddingTop: 18, paddingBottom: 18 }}>
          <Logo size={30} />
          <nav aria-label="Site" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 26, fontWeight: 600 }}>
            <a href="#how" style={{ color: "var(--ink)", textDecoration: "none" }}>How it works</a>
            <a href="#wallet" style={{ color: "var(--ink)", textDecoration: "none" }}>The wallet</a>
            <a href="#rules" style={{ color: "var(--ink)", textDecoration: "none" }}>The rules</a>
            <a href="#proof" style={{ color: "var(--ink)", textDecoration: "none" }}>Proof</a>
            <ConnectButton size="sm" />
          </nav>
        </div>
      </header>

      <section className="wrap hero" style={{ paddingTop: 72, paddingBottom: 48, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 56 }}>
        <div style={{ flex: "1 1 520px", display: "flex", flexDirection: "column", gap: 24, alignItems: "flex-start" }}>
          <span className="mono" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "4px 12px", border: "2px solid var(--ink)", borderRadius: 999, background: "var(--hl)", fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase" }}>
            <span className="livedot" style={{ width: 8, height: 8, borderRadius: 999, background: "var(--ok)" }} />
            Live on Stellar Testnet
          </span>
          <h1 className="hero-title" style={{ margin: 0, font: "800 78px/0.98 var(--display)", letterSpacing: "-0.045em" }}>
            Spending limits your wallet can't{" "}
            <span className="pop" style={{ display: "inline-block", padding: "0 14px 6px", background: "var(--primary)", color: "#fff", border: "2px solid var(--ink)", borderRadius: 16, boxShadow: "4px 4px 0 var(--ink)", transform: "rotate(-1.5deg)" }}>
              ignore.
            </span>
          </h1>
          <p style={{ margin: 0, maxWidth: 560, fontSize: 19, lineHeight: 1.55, color: "var(--muted)" }}>
            Set a cap per payment, a daily budget and a list of people you pay. A contract on Stellar checks every USDC payment against them and refuses the ones that break a rule. The rules live on-chain, not in this website.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            <ConnectButton />
            <a className="btn lg" href="#how">See how it works</a>
          </div>
          <div className="mono small muted">Freighter, xBull, Albedo, LOBSTR, Hana · Testnet USDC only · Open source</div>
        </div>
        <div className="float" style={{ flex: "0 1 400px", minWidth: 280, transform: "rotate(2deg)" }} aria-label="Example of a blocked payment">
          <div className="rcpt-wrap">
            <div className="rcpt">
              <span className="stamp bad">Blocked</span>
              <div className="c"><b>SpendGuard</b></div>
              <div className="c">Policy check · example</div>
              <div className="c">Stellar Testnet</div>
              <hr />
              <div className="r"><span>Time</span><span>17:50:17 UTC</span></div>
              <div className="r"><span>From</span><span>Your vault</span></div>
              <div className="r"><span>To</span><span>GC5Z…Q2LM</span></div>
              <hr />
              <div className="r"><span>Per payment ≤ 50</span><span className="fail">FAIL</span></div>
              <div className="r"><span>Left today 60</span><span className="fail">FAIL</span></div>
              <div className="r"><span>Recipient approved</span><span className="fail">FAIL</span></div>
              <hr className="dbl" />
              <div className="total"><span>TOTAL</span><span>75.0000000 <small>USDC</small></span></div>
              <hr />
              <span className="strip bad">*** Refused by contract ***</span>
              <div className="c" style={{ marginTop: 8, color: "var(--muted)" }}>Nothing left the vault</div>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap facts" style={{ paddingBottom: 88, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 20 }}>
        <div className="card pad"><div className="h2" style={{ fontSize: 24 }}>On-chain</div><div className="small" style={{ marginTop: 6 }}>The contract refuses the payment. No website, script or other app can skip the check.</div></div>
        <div className="card hl pad"><div className="h2" style={{ fontSize: 24 }}>UTC day</div><div className="small" style={{ marginTop: 6 }}>The daily budget resets at 00:00 UTC, the same moment for everyone.</div></div>
        <div className="card accent pad"><div className="h2" style={{ fontSize: 24 }}>7 decimals</div><div className="small" style={{ marginTop: 6 }}>Exact USDC amounts, never rounded. 50.0000001 is over a limit of 50.</div></div>
        <div className="card pad"><div className="h2" style={{ fontSize: 24 }}>Free</div><div className="small" style={{ marginTop: 6 }}>On testnet while you try it. You need a Stellar wallet and test XLM for fees.</div></div>
      </section>

      <section id="how" className="wrap" style={{ paddingBottom: 96 }}>
        <div className="eyebrow accent">How it works</div>
        <h2 className="big" style={{ marginTop: 10, maxWidth: 900 }}>Three steps. No custody, no server, no trust in this website.</h2>
        <div className="card steps" style={{ marginTop: 32 }}>
          <div className="step"><div className="eyebrow accent">01 · Create</div><h3>Create your vault</h3><p>One signature deploys a contract that only you control. It starts with your limits already set, so it never exists without rules.</p></div>
          <div className="step"><div className="eyebrow accent">02 · Fund</div><h3>Move USDC in</h3><p>Send testnet USDC to the vault's address. Deposits are open to anyone and never count as spending.</p></div>
          <div className="step"><div className="eyebrow accent">03 · Spend</div><h3>Pay within your rules</h3><p>Every payment is checked when it executes. Inside the rules it goes through. Outside them it is refused, with the reason.</p></div>
        </div>
        <div className="card" style={{ marginTop: 28, overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            <table className="tbl">
              <thead><tr><th>Time (UTC)</th><th>To</th><th className="r">Amount</th><th>Left today</th><th>Result</th></tr></thead>
              <tbody>
                <tr><td>17:41:08</td><td>Rent</td><td className="r">50.0000000 USDC</td><td>60.0000000</td><td><Badge tone="ok">sent</Badge></td></tr>
                <tr><td>17:50:17</td><td>GC5Z…Q2LM</td><td className="r">75.0000000 USDC</td><td>60.0000000</td><td><Badge tone="bad">over per-payment limit</Badge></td></tr>
                <tr><td>18:02:40</td><td>Mum</td><td className="r">40.0000000 USDC</td><td>20.0000000</td><td><Badge tone="ok">sent</Badge></td></tr>
                <tr><td>18:02:46</td><td>Mum</td><td className="r">45.0000000 USDC</td><td>20.0000000</td><td><Badge tone="bad">over daily limit</Badge></td></tr>
                <tr><td>00:00:05</td><td>Rent</td><td className="r">50.0000000 USDC</td><td>150.0000000</td><td><Badge tone="ok">sent · new UTC day</Badge></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section id="wallet" className="wrap" style={{ paddingBottom: 96 }}>
        <div className="eyebrow accent">The wallet</div>
        <h2 className="big" style={{ marginTop: 10 }}>Balance, allowance and rules on one screen.</h2>
        <p className="muted" style={{ margin: "14px 0 0", maxWidth: 700, fontSize: 18, lineHeight: 1.55 }}>
          See what you can still spend today, the largest payment allowed, and any rule change that is waiting to take effect.
        </p>
        <div className="card" style={{ marginTop: 32, overflow: "hidden", boxShadow: "8px 8px 0 var(--ink)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 18px", borderBottom: "2px solid var(--ink)" }}>
            {["#b4231a", "#ffc633", "#0d6b4c"].map((c) => <span key={c} style={{ width: 12, height: 12, borderRadius: 999, background: c, border: "1.5px solid var(--ink)" }} />)}
            <span className="mono small" style={{ marginLeft: 10, padding: "2px 12px", border: "1.5px solid var(--rule-strong)", borderRadius: 999, background: "var(--bg)" }}>spendguard · home</span>
          </div>
          <div style={{ background: "var(--bg)", padding: "24px 28px 28px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="card stats" style={{ boxShadow: "4px 4px 0 var(--ink)" }}>
              <div className="stat" style={{ background: "var(--hl)" }}><div className="lbl">Left today</div><div className="val">60.00</div><div className="small mono">of 200.00 USDC</div></div>
              <div className="stat"><div className="lbl">Vault balance</div><div className="val">1,240.50</div><div className="small muted mono">USDC</div></div>
              <div className="stat" style={{ background: "var(--accent)" }}><div className="lbl">Per payment</div><div className="val">50.00</div><div className="small mono">USDC at most</div></div>
              <div className="stat"><div className="lbl">Resets in</div><div className="val">6h 12m</div><div className="small muted mono">00:00 UTC</div></div>
            </div>
            <div className="card" style={{ boxShadow: "4px 4px 0 var(--ink)", overflow: "hidden" }}>
              <div className="card-head"><div className="h2">Spent per UTC day</div><div className="mono small muted">dashed line: daily limit 200</div></div>
              <div className="pad">
                <div className="bars" role="img" aria-label="Example: spending for seven UTC days, never above the 200 USDC daily limit">
                  <div className="limit" style={{ top: 10 }} />
                  {[45, 94, 20, 62, 94, 14].map((h, i) => <div key={i} className="bar" style={{ height: `${h}%` }} />)}
                  <div className="bar now" style={{ height: "66%" }} />
                </div>
                <div className="between mono small muted" style={{ marginTop: 8 }}><span>Sat 21</span><span>Mon 23</span><span>Wed 25</span><span>today</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="rules" className="wrap" style={{ paddingBottom: 96 }}>
        <div className="eyebrow accent">The rules</div>
        <h2 className="big" style={{ marginTop: 10 }}>Four rules. Every payment meets all of them.</h2>
        <div className="row" style={{ marginTop: 32 }}>
          <div className="card feat"><div className="eyebrow">Rule 1</div><h3>A cap on every payment</h3><p>Choose the most a single payment can be. With a cap of 50, a payment of 30 goes through and a payment of 75 is refused.</p><div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}><Badge tone="ok">30.00 pass</Badge><Badge tone="bad">75.00 fail</Badge><Badge tone="neutral" icon={false}>ExceedsTxLimit</Badge></div></div>
          <div className="card hl feat"><div className="eyebrow" style={{ color: "var(--ink)" }}>Rule 2</div><h3>A budget for the day</h3><p style={{ color: "var(--ink)" }}>A total for each UTC calendar day. It resets at 00:00 UTC, not 24 hours after your first payment. A refused payment never uses any of it.</p><div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}><Badge tone="warn" icon="alert">70% used</Badge><Badge tone="neutral" icon={false}>resets 00:00 UTC</Badge></div></div>
          <div className="card accent feat"><div className="eyebrow" style={{ color: "var(--ink)" }}>Rule 3</div><h3>Only people you approved</h3><p style={{ color: "var(--ink)" }}>Optional. Turn it on and payments only reach addresses on your list. Turn it off and the other rules still apply.</p><div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}><Badge tone="ok">approved</Badge><Badge tone="warn">active in 3h 20m</Badge></div></div>
          <div className="card feat"><div className="eyebrow">Rule 4</div><h3>Tighten now, loosen later</h3><p>Lowering a limit or removing a recipient is instant. Raising a limit or adding a recipient waits out a delay you chose, and you can cancel during the wait.</p><div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}><Badge tone="ok">stricter: now</Badge><Badge tone="warn">looser: after 24h</Badge></div></div>
        </div>
      </section>

      <section className="wrap" style={{ paddingBottom: 96, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 48 }}>
        <div style={{ flex: "1 1 420px" }}>
          <div className="eyebrow accent">Under the hood</div>
          <h2 className="big" style={{ marginTop: 10 }}>One function moves money. It checks everything first.</h2>
          <p className="muted" style={{ margin: "16px 0 0", fontSize: 18, lineHeight: 1.55 }}>
            The vault has no approve, no upgrade and no second way out. If any rule fails, the whole transaction is undone, so nothing is spent and nothing is recorded.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 24 }}>
            <a className="btn primary" href={contractUrl(NETWORK.factory)} target="_blank" rel="noreferrer">See the contract on-chain</a>
          </div>
          <div className="mono small muted" style={{ marginTop: 18 }}>88 contract tests · 2 property tests · every rule mutation-checked</div>
        </div>
        <Code />
      </section>

      <section id="proof" className="wrap" style={{ paddingBottom: 96 }}>
        <div className="eyebrow accent">Honest about limits</div>
        <h2 className="big" style={{ marginTop: 10 }}>What it protects, and what it doesn't.</h2>
        <div className="row" style={{ marginTop: 32 }}>
          <div className="card feat" style={{ background: "var(--ok-soft)" }}>
            <h3 style={{ marginTop: 0 }}>It does</h3>
            <ul className="list">
              {[
                "Stop a mistyped amount or a payment far above your normal spending.",
                "Stop a malicious or buggy website from draining the vault in one go.",
                "Keep a thief with your key to your daily budget, and to people you already approved when that rule is on.",
                "Give you the delay to notice and cancel a rule change you didn't make.",
              ].map((t) => <li key={t}><span style={{ color: "var(--ok)" }}><Icon name="check" /></span><span>{t}</span></li>)}
            </ul>
          </div>
          <div className="card feat" style={{ background: "var(--bad-soft)" }}>
            <h3 style={{ marginTop: 0 }}>It doesn't</h3>
            <ul className="list">
              {[
                "Get a stolen key back. You and the thief hold the same key.",
                "Send alerts. You see a scheduled change when you open the app.",
                "Stop two full days of spending either side of 00:00 UTC.",
                "Hold real money. This is testnet, and it has had no outside audit.",
              ].map((t) => <li key={t}><span style={{ color: "var(--bad)" }}><Icon name="x" /></span><span>{t}</span></li>)}
            </ul>
          </div>
        </div>
        <div className="card" style={{ marginTop: 28, overflow: "hidden" }}>
          <div className="card-head"><div className="h2">Check it yourself</div><span className="tag">testnet</span></div>
          <div className="row pad" style={{ gap: 28 }}>
            <div style={{ flex: "1 1 300px" }}><div className="eyebrow">Factory contract</div><div className="mono" style={{ marginTop: 6, overflowWrap: "anywhere" }}><a href={contractUrl(NETWORK.factory)} target="_blank" rel="noreferrer">{NETWORK.factory}</a></div></div>
            <div style={{ flex: "1 1 300px" }}><div className="eyebrow">Testnet USDC</div><div className="mono" style={{ marginTop: 6, overflowWrap: "anywhere" }}><a href={contractUrl(NETWORK.usdc)} target="_blank" rel="noreferrer">{NETWORK.usdc}</a></div></div>
          </div>
        </div>
      </section>

      <section className="wrap" style={{ paddingBottom: 96 }}>
        <div className="card" style={{ background: "var(--primary)", color: "#fff", padding: "64px 24px", textAlign: "center", boxShadow: "8px 8px 0 var(--ink)", display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
          <h2 style={{ margin: 0, font: "800 64px/1 var(--display)", letterSpacing: "-0.045em" }} className="big">Put a limit on it.</h2>
          <p style={{ margin: 0, maxWidth: 560, fontSize: 19, lineHeight: 1.5 }}>Free on testnet. All you need is a Stellar wallet and a minute to choose your limits.</p>
          <CtaButton />
        </div>
      </section>

      <footer style={{ borderTop: "2px solid var(--ink)", background: "var(--ink)", color: "var(--bg)" }}>
        <div className="wrap row" style={{ paddingTop: 44, paddingBottom: 44, gap: 48 }}>
          <div style={{ flex: "2 1 320px" }}>
            <span className="brand"><Mark size={30} onDark /><span>spendguard</span></span>
            <p style={{ margin: "14px 0 0", maxWidth: 360, color: "rgba(255,244,230,0.72)" }}>Programmable wallet security on Stellar. Spending rules enforced by a contract you own.</p>
          </div>
          <div style={{ flex: "1 1 160px", display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="eyebrow" style={{ color: "rgba(255,244,230,0.6)" }}>Product</div>
            <a href="#how" style={{ color: "var(--bg)" }}>How it works</a>
            <a href="#wallet" style={{ color: "var(--bg)" }}>The wallet</a>
            <a href="#rules" style={{ color: "var(--bg)" }}>The rules</a>
          </div>
          <div style={{ flex: "1 1 220px" }}>
            <div className="eyebrow" style={{ color: "rgba(255,244,230,0.6)" }}>Note</div>
            <p className="small" style={{ margin: "10px 0 0", color: "rgba(255,244,230,0.72)" }}>Stellar Testnet resets on 16 Dec 2026. Contract addresses change after a reset.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function CtaButton() {
  const { connected, go } = useConnect();
  return (
    <button type="button" className="btn lg" onClick={() => void go()}>
      {connected ? "Open my vault" : "Connect wallet"} <Icon name="arrow" />
    </button>
  );
}
