// Everything under /app: needs a connected wallet and (except on /app/create)
// a vault. Loads the vault once and hands it to the pages.

import { Suspense, useEffect, type ReactNode } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";

import { Guard, Scene } from "../art/Scene";
import { loadGsap } from "../art/motion";
import type { SceneName } from "../art/scenes";
import type { WalletState } from "../contracts/types";
import { useVaultAddress, useVaultState } from "../hooks/queries";
import { useToday } from "../hooks/useToday";
import { formatUsdc } from "../lib/amount";
import { short } from "../lib/format";
import { useWallet } from "../wallet/context";
import { Icon, type IconName } from "./Icon";
import { Logo, Mark } from "./Logo";
import { Spinner } from "./ui";
import { VaultContext, type VaultContextValue } from "./vaultContext";

/** Pages load on demand; this keeps the sidebar in place while one loads. */
function Page() {
  return (
    <Suspense fallback={<main className="app"><div className="wrap"><Spinner label="Loading…" /></div></main>}>
      <Outlet />
    </Suspense>
  );
}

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

function Frame({ owner, state, children }: { owner: string; state?: WalletState; children: ReactNode }) {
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
        {children}
      </div>
      <nav className="bot" aria-label="Main, bottom"><Links /></nav>
    </div>
  );
}

/** A full-page message with a picture: something to fix before going on. */
function Message({ scene, title, children }: { scene: SceneName; title: string; children: ReactNode }) {
  return (
    <main className="app">
      <div className="wrap">
        <section className="sheet inline"><Scene name={scene} /><div className="fb"><h1>{title}</h1>{children}</div></section>
      </div>
    </main>
  );
}

export default function AppShell() {
  const { address, restoring, problem, walletName, connect, recheckNetwork } = useWallet();
  const location = useLocation();
  const onCreate = location.pathname.startsWith("/app/create");
  const vaultQuery = useVaultAddress(address);
  const vault = vaultQuery.data ?? null;
  const stateQuery = useVaultState(vault);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    void loadGsap(); // So the first picture moves as soon as it is shown.
  }, []);

  if (restoring) return <main className="app"><div className="wrap"><Spinner label="Checking your wallet…" /></div></main>;
  if (!address) return <Navigate to="/" replace />;

  if (problem === "mainnet-only") {
    return (
      <Frame owner={address}>
        <Message scene="blocked" title={`${walletName ?? "This wallet"} can't use Testnet`}>
          <p className="line">It only works on Stellar mainnet, and SpendGuard runs on Testnet. Try Varial (formerly Freighter), xBull, Hana or Albedo. Albedo needs no install.</p>
          <div className="acts"><button type="button" className="btn primary" onClick={() => void connect()}>Choose another wallet</button></div>
        </Message>
      </Frame>
    );
  }

  if (problem === "wrong-network") {
    const wallet = walletName ?? "your wallet";
    return (
      <Frame owner={address}>
        <Message scene="sign" title={`Switch ${wallet} to Testnet`}>
          <p className="line">Open {wallet}, find its network menu and choose Testnet. This page carries on by itself.</p>
          <Spinner label="Waiting for Testnet…" />
          <div className="acts">
            <button type="button" className="btn primary" onClick={recheckNetwork}>Check now</button>
            <button type="button" className="btn ghost" onClick={() => void connect()}>Use another wallet</button>
          </div>
        </Message>
      </Frame>
    );
  }

  if (vaultQuery.isPending) {
    return <Frame owner={address}><main className="app"><div className="wrap"><Spinner label="Finding your vault…" /></div></main></Frame>;
  }
  if (vaultQuery.isError) {
    return (
      <Frame owner={address}>
        <Message scene="look" title="Couldn't reach Stellar">
          <p className="line">Testnet didn't answer.</p>
          <p className="why">{String(vaultQuery.error.message)}</p>
          <div className="acts"><button type="button" className="btn primary" onClick={() => void vaultQuery.refetch()}>Try again</button></div>
        </Message>
      </Frame>
    );
  }

  if (!vault) {
    if (!onCreate) return <Navigate to="/app/create" replace />;
    return <Page />;
  }
  if (onCreate && !location.pathname.endsWith("/fund")) return <Navigate to="/app" replace />;

  if (stateQuery.isPending) {
    if (onCreate) return <Page />;
    return (
      <Frame owner={address}>
        <main className="app"><div className="wrap"><div className="skeleton" style={{ height: 290 }} /><div className="skeleton" style={{ height: 88 }} /><div className="skeleton" style={{ height: 220 }} /></div></main>
      </Frame>
    );
  }
  if (stateQuery.isError) {
    return (
      <Frame owner={address}>
        <Message scene="look" title="Couldn't read your vault">
          <p className="line">Testnet didn't answer. If Testnet was reset since you made your vault, it's gone and you'll need a new one.</p>
          <div className="acts"><button type="button" className="btn primary" onClick={() => void stateQuery.refetch()}>Try again</button></div>
        </Message>
      </Frame>
    );
  }

  const value: VaultContextValue = {
    owner: address,
    vault,
    state: stateQuery.data,
    refresh: () => void stateQuery.refetch(),
    updatedAt: stateQuery.dataUpdatedAt,
  };
  return (
    <VaultContext.Provider value={value}>
      {onCreate ? <Page /> : <Frame owner={address} state={stateQuery.data}><Page /></Frame>}
    </VaultContext.Provider>
  );
}
