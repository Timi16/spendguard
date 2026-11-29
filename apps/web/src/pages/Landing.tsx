import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { Burst, Donut, Guard, Quarter, Squiggle } from "../art/Scene";
import { Logo } from "../components/Logo";
import { NETWORK, contractUrl } from "../config/network";
import { Gate } from "../landing/Gate";
import { makeStickers } from "../landing/stickers";
import { Theft } from "../landing/Theft";
import { warmPath } from "../routes";
import { useWallet } from "../wallet/context";

const CODE = "https://github.com/Timi16/spendguard";

function Connect({ className = "btn primary", fresh = "Connect wallet", back = "Open my vault" }: { className?: string; fresh?: string; back?: string }) {
  const { address, connect } = useWallet();
  const navigate = useNavigate();
  return (
    <button type="button" className={className} onPointerEnter={() => warmPath("/app")} onFocus={() => warmPath("/app")} onClick={() => void (async () => { if (address ?? (await connect())) navigate("/app"); })()}>
      {address ? back : fresh}
    </button>
  );
}

const FAQ: [string, string][] = [
  ["Is this real money?", "No. SpendGuard runs on Stellar Testnet with test USDC, which has no value. It has not had an outside audit."],
  ["Can SpendGuard move my money?", "No. The vault is a contract you own, and only your wallet can sign for it."],
  ["What can't it do?", "It can't recover a stolen key or send you alerts. A thief could spend one day's limit just before midnight UTC and another just after."],
  ["Which wallets work?", "Varial (formerly Freighter), xBull, Albedo, Hana and Rabet, among others. Albedo runs in your browser with nothing to install."],
  ["Can I check the contract?", "Yes. The code is on GitHub and the contract is on stellar.expert. It has 88 automated tests."],
];

export default function Landing() {
  const hero = useRef<HTMLElement>(null);
  useEffect(() => {
    let undo: (() => void) | undefined;
    let alive = true;
    if (hero.current) {
      void makeStickers(hero.current).then((f) => {
        if (alive) undo = f;
        else f();
      });
    }
    return () => {
      alive = false;
      undo?.();
    };
  }, []);

  return (
    <div className="landing">
      <header className="top">
        <div className="wrap">
          <a href="/" className="brand-link" aria-label="SpendGuard"><Logo /></a>
          <nav aria-label="Site"><a href="#rules">Rules</a><a href="#how">How it works</a><a href="#faq">FAQ</a></nav>
          <Connect className="btn primary sm" fresh="Open app" back="Open app" />
        </div>
      </header>

      <main>
        <section className="hero" ref={hero}>
          <div className="wrap">
            <Donut size={190} fill="#ff6a4d" hole="#c3d0ff" className="wide-only stick" style={{ left: -92, bottom: -66 }} />
            <Burst size={86} fill="#c9f04f" className="wide-only stick" style={{ left: "44%", top: 40 }} />
            <Quarter size={120} fill="#ffb0d6" className="wide-only stick" style={{ right: -70, top: 34 }} />
            <Squiggle className="wide-only stick" style={{ left: "38%", bottom: 34 }} />
            <div className="hero-text">
              <h1>The wallet that knows when to say no.</h1>
              <p>Set your limits once. Every USDC payment has to pass them, even one made with a stolen key.</p>
              <div className="row"><Connect /><a className="btn" href="#rules">See the rules</a></div>
              <p className="small">Free to try with test USDC on Stellar.</p>
            </div>
            <Gate />
          </div>
        </section>

        <section className="band" id="rules">
          <div className="wrap">
            <h2>Three rules. You set them.</h2>
            <div className="g3">
              <article className="card rule">
                <div className="art lime">
                  <svg viewBox="0 0 340 158" preserveAspectRatio="xMidYMid slice" stroke="#16110c" strokeWidth="3" aria-hidden="true">
                    <circle cx="150" cy="86" r="50" fill="#fff" /><circle cx="150" cy="86" r="36" fill="none" /><text className="svgt" x="150" y="103" fontSize="48" textAnchor="middle">$</text>
                    <path d="M20 30h300" strokeWidth="5" strokeDasharray="14 10" /><rect x="228" y="12" width="82" height="36" rx="10" fill="#ff6a4d" /><text className="svgt" x="269" y="36" fontSize="17" textAnchor="middle">max 50</text>
                  </svg>
                </div>
                <div className="tx"><h3>Per payment</h3><p>Nothing bigger than this leaves.</p></div>
              </article>
              <article className="card rule">
                <div className="art pink">
                  <svg viewBox="0 0 340 158" preserveAspectRatio="xMidYMid slice" stroke="#16110c" strokeWidth="3" aria-hidden="true">
                    <path d="M70 138a100 100 0 0 1 200 0h-38a62 62 0 0 0-124 0z" fill="#fff" /><path d="M70 138a100 100 0 0 1 149-87l-19 33a62 62 0 0 0-92 54z" fill="#2b4bff" /><path d="m170 138 38-52" strokeWidth="7" strokeLinecap="round" /><circle cx="170" cy="138" r="13" fill="#16110c" />
                  </svg>
                </div>
                <div className="tx"><h3>Per day</h3><p>Resets at midnight UTC.</p></div>
              </article>
              <article className="card rule">
                <div className="art lilac">
                  <svg viewBox="0 0 340 158" preserveAspectRatio="xMidYMid slice" stroke="#16110c" strokeWidth="3" aria-hidden="true">
                    <circle cx="92" cy="66" r="25" fill="#c9f04f" /><path d="M50 160c0-38 18-56 42-56s42 18 42 56z" fill="#c9f04f" /><circle cx="174" cy="66" r="25" fill="#c9f04f" /><path d="M132 160c0-38 18-56 42-56s42 18 42 56z" fill="#c9f04f" />
                    <g strokeDasharray="7 6"><circle cx="256" cy="66" r="25" fill="#fff" /><path d="M214 160c0-38 18-56 42-56s42 18 42 56z" fill="#fff" /></g>
                    <polygon points="268,22 286,22 298,34 298,52 286,64 268,64 256,52 256,34" fill="#ff6a4d" /><path d="m268 34 18 18m0-18-18 18" strokeWidth="5" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="tx"><h3>Who you pay</h3><p>Only people on your list. Optional.</p></div>
              </article>
            </div>
            <div className="card wait">
              <div className="lime"><span className="n">↓</span><div><h3>Tighten a rule</h3><span>Happens now.</span></div></div>
              <div className="sky"><span className="n">↑</span><div><h3>Loosen a rule</h3><span>Waits as long as you chose. Cancel any time before.</span></div></div>
            </div>
          </div>
        </section>

        <section className="band white" id="how">
          <Burst size={230} fill="#ffb0d6" points={16} className="wide-only" style={{ right: -110, bottom: -120 }} />
          <div className="wrap">
            <h2>Set up in three steps.</h2>
            <ol className="g3 how">
              <li><span className="n lime">1</span><div><h3>Pick your limits</h3><p>Your vault is created with them. One signature.</p></div></li>
              <li><span className="n pink">2</span><div><h3>Add test USDC</h3><p>Get it inside the app.</p></div></li>
              <li><span className="n sky">3</span><div><h3>Pay people</h3><p>The vault checks, then sends.</p></div></li>
            </ol>
          </div>
        </section>

        <section className="band lilac theft">
          <div className="wrap g2">
            <div><h2>Someone steals your key. Then what?</h2><p>A normal wallet is empty in seconds. A SpendGuard vault still follows your rules.</p></div>
            <Theft />
          </div>
        </section>

        <section className="band" id="faq">
          <div className="wrap faq">
            <div><h2>Good to know</h2><Guard width={130} className="bob wide-only" /></div>
            <div className="card">
              {FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}
            </div>
          </div>
        </section>

        <section className="last">
          <div className="wrap">
            <div className="card cta cobalt">
              <Donut size={140} fill="#ff6a4d" className="wide-only" style={{ left: "46%", top: -62 }} />
              <Burst size={150} fill="#c9f04f" points={10} className="wide-only" style={{ right: -34, bottom: -40 }} />
              <div><h2>Put a limit on it.</h2><p>Takes about two minutes.</p></div>
              <Connect className="btn" />
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap row sp">
          <Logo size={28} />
          <nav aria-label="Footer">
            <a href={contractUrl(NETWORK.factory)} target="_blank" rel="noreferrer">Contract</a>
            <a href={CODE} target="_blank" rel="noreferrer">Code</a>
          </nav>
          <span className="small muted">Stellar Testnet. Resets 16 Dec 2026.</span>
        </div>
      </footer>
    </div>
  );
}
