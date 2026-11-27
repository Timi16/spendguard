// Everything under /app: needs a connected wallet and (except on /app/create)
// a vault. Loads the vault once and hands it to the pages.

import { Suspense, useEffect, type ReactNode } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";

import { useVaultAddress, useVaultState } from "../hooks/queries";
import { short } from "../lib/format";
import { useWallet } from "../wallet/context";
import { Icon, type IconName } from "./Icon";
import { Logo } from "./Logo";
import { Notice, Spinner } from "./ui";
import { VaultContext, type VaultContextValue } from "./vaultContext";

/** Pages load on demand; this keeps the sidebar in place while one loads. */
function Page() {
  return (
    <Suspense fallback={<main className="main"><Spinner label="Loading…" /></main>}>
      <Outlet />
    </Suspense>
  );
}

const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: "/app", label: "Home", icon: "home" },
  { to: "/app/send", label: "Send", icon: "send" },
  { to: "/app/policies", label: "Policies", icon: "sliders" },
  { to: "/app/activity", label: "Activity", icon: "list" },
];

function Nav({ owner, onDisconnect }: { owner: string; onDisconnect: () => void }) {
  return (
    <nav className="nav" aria-label="Main">
      <Link to="/" style={{ color: "inherit", textDecoration: "none", padding: "4px 10px 20px" }} aria-label="SpendGuard home page">
        <Logo size={26} onDark tag />
      </Link>
      {LINKS.map((l) => (
        <NavLink key={l.to} to={l.to} end={l.to === "/app"} className={({ isActive }) => (isActive ? "on" : "")}>
          <Icon name={l.icon} />
          {l.label}
        </NavLink>
      ))}
      <div className="signer">
        <div className="eyebrow">Signer · you</div>
        <div className="mono" style={{ fontSize: 13, marginTop: 4, display: "flex", alignItems: "center", gap: 8 }} title={owner}>
          <Icon name="key" />
          {short(owner)}
        </div>
        <div className="small" style={{ marginTop: 4 }}>Approves actions, pays network fees</div>
        <button type="button" onClick={onDisconnect}>
          <Icon name="logout" />
          Disconnect
        </button>
      </div>
    </nav>
  );
}

function BottomBar() {
  return (
    <nav className="bottombar" aria-label="Main">
      {LINKS.map((l) => (
        <NavLink key={l.to} to={l.to} end={l.to === "/app"} className={({ isActive }) => (isActive ? "on" : "")}>
          <Icon name={l.icon} />
          <span>{l.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function Frame({ owner, children }: { owner: string; children: ReactNode }) {
  const { disconnect } = useWallet();
  const navigate = useNavigate();
  const onDisconnect = () => {
    void disconnect().then(() => navigate("/"));
  };
  return (
    <div className="shell app-shell">
      <Nav owner={owner} onDisconnect={onDisconnect} />
      <div style={{ flex: "999 1 560px", minWidth: 0 }}>
        <div className="topbar">
          <Link to="/" style={{ color: "inherit", textDecoration: "none" }}>
            <Logo size={26} tag />
          </Link>
          <button type="button" className="chip" onClick={onDisconnect} title={`${owner} · tap to disconnect`}>
            <Icon name="key" />
            {short(owner)}
          </button>
        </div>
        {children}
      </div>
      <BottomBar />
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="main" style={{ alignItems: "flex-start" }}>
      {children}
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

  if (restoring) return <Centered><Spinner label="Checking for a connected wallet…" /></Centered>;
  if (!address) return <Navigate to="/" replace />;

  if (problem === "mainnet-only") {
    return (
      <Frame owner={address}>
        <Centered>
          <Notice tone="bad">
            <strong>{walletName ?? "This wallet"} can't be used on Testnet</strong>
            Its Stellar support only works on Stellar mainnet, and SpendGuard runs on Stellar Testnet, so it
            can't sign anything here. Connect a wallet that supports Testnet instead: Varial (formerly Freighter), xBull,
            LOBSTR or Hana, or Albedo, which works in the browser with nothing to install.
            <div><button type="button" className="btn sm primary" onClick={() => void connect()}>Choose another wallet</button></div>
          </Notice>
        </Centered>
      </Frame>
    );
  }

  if (problem === "wrong-network") {
    return (
      <Frame owner={address}>
        <Centered>
          <Notice tone="warn">
            <strong>Switch {walletName ?? "your wallet"} to Testnet</strong>
            SpendGuard runs on Stellar Testnet, and {walletName ?? "your wallet"} is set to another network. Stellar
            wallets don't let a website change this for you. Open {walletName ?? "your wallet"}, open its network
            menu and choose Testnet. This page carries on by itself as soon as you switch. Nothing will be signed
            until then.
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <Spinner label="Waiting for Testnet…" />
              <button type="button" className="btn sm" onClick={recheckNetwork}>Check now</button>
              <button type="button" className="btn sm ghost" onClick={() => void connect()}>Use another wallet</button>
            </div>
          </Notice>
        </Centered>
      </Frame>
    );
  }

  if (vaultQuery.isPending) {
    return <Frame owner={address}><Centered><Spinner label="Looking for your vault…" /></Centered></Frame>;
  }
  if (vaultQuery.isError) {
    return (
      <Frame owner={address}>
        <Centered>
          <Notice tone="bad">
            <strong>Couldn't reach Stellar Testnet</strong>
            {String(vaultQuery.error.message)}
            <div><button type="button" className="btn sm" onClick={() => void vaultQuery.refetch()}>Try again</button></div>
          </Notice>
        </Centered>
      </Frame>
    );
  }

  if (!vault) {
    if (!onCreate) return <Navigate to="/app/create" replace />;
    return <Page />;
  }
  if (onCreate && !location.pathname.endsWith("/fund")) return <Navigate to="/app" replace />;

  if (stateQuery.isPending) {
    return (
      <Frame owner={address}>
        <main className="main">
          <div className="skeleton" style={{ height: 40, width: 220 }} />
          <div className="row">
            <div className="skeleton" style={{ height: 220, flex: "1 1 380px" }} />
            <div className="skeleton" style={{ height: 220, flex: "1 1 380px" }} />
          </div>
          <div className="skeleton" style={{ height: 120 }} />
        </main>
      </Frame>
    );
  }
  if (stateQuery.isError) {
    return (
      <Frame owner={address}>
        <Centered>
          <Notice tone="bad">
            <strong>Couldn't read your vault</strong>
            Stellar Testnet did not answer. If Testnet was reset since your vault was created, the vault no longer exists and you will need to create a new one.
            <div><button type="button" className="btn sm" onClick={() => void stateQuery.refetch()}>Try again</button></div>
          </Notice>
        </Centered>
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
      {onCreate ? <Page /> : <Frame owner={address}><Page /></Frame>}
    </VaultContext.Provider>
  );
}
