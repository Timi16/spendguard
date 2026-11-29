// The sidebar around every app screen. Small on purpose: it is shown while
// everything else is still loading.

import type { ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";

import { Guard } from "../art/Scene";
import type { WalletState } from "../contracts/types";
import { useToday } from "../hooks/useToday";
import { formatUsdc } from "../lib/amount";
import { short } from "../lib/format";
import { useWallet } from "../wallet/context";
import { Icon, type IconName } from "./Icon";
import { Logo, Mark } from "./Logo";

const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: "/app", label: "Home", icon: "home" },
  { to: "/app/send", label: "Send", icon: "send" },
  { to: "/app/rules", label: "Rules", icon: "sliders" },
  { to: "/app/activity", label: "Activity", icon: "list" },
];

function Links() {
  return LINKS.map((l) => (
    <NavLink key={l.to} to={l.to} end={l.to === "/app"} className={({ isActive }) => (isActive ? "on" : "")}>
      <Icon name={l.icon} />
      {l.label}
    </NavLink>
  ));
}

function LeftToday({ state }: { state: WalletState }) {
  const { left } = useToday(state);
  return (
    <div className="left">
      <Guard mood={left === 0n ? "no" : "ok"} width={66} className="bob" />
      <div><b className="num">{formatUsdc(left)}</b><span className="small">left today</span></div>
    </div>
  );
}

export function Frame({ owner, state, stale = false, children }: { owner: string; state?: WalletState; /** The last read failed; what is shown is older. */ stale?: boolean; children: ReactNode }) {
  const { disconnect } = useWallet();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const leave = () => void disconnect().then(() => navigate("/"));
  return (
    <div className="shell">
      <aside className="side">
        <Link to="/" className="brand-link" aria-label="SpendGuard home page"><Logo size={34} /></Link>
        <nav className="tabs" aria-label="Main"><Links /></nav>
        <div className="sidefoot">
          {state && pathname !== "/app" && <LeftToday state={state} />}
          <div className="who">
            <div className="row sp"><span className="small">Your wallet</span><span className="pill lilac">Testnet</span></div>
            <b className="mono" title={owner}>{short(owner)}</b>
            <button type="button" className="btn sm wide" onClick={leave}>Disconnect</button>
          </div>
        </div>
      </aside>
      <div className="shell-main">
        <header className="app-top">
          <div className="wrap">
            <Link to="/" aria-label="SpendGuard home page"><Mark size={30} /></Link>
            <span className="pill lilac">Testnet</span>
            <button type="button" className="btn sm num" title={`${owner}. Disconnect`} aria-label={`Disconnect ${short(owner)}`} onClick={leave}>{short(owner)} <Icon name="logout" /></button>
          </div>
        </header>
        {stale && <div className="stale" role="status">Can't reach Stellar. Showing what we last read.</div>}
        {children}
      </div>
      <nav className="bot" aria-label="Main, bottom"><Links /></nav>
    </div>
  );
}
