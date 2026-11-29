// Everything under /app: needs a connected wallet and (except on /app/create)
// a vault. Loads the vault once and hands it to the pages.

import { Suspense, useEffect, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { Scene } from "../art/Scene";
import { loadGsap } from "../art/motion";
import type { SceneName } from "../art/scenes";
import { useVaultAddress, useVaultState } from "../hooks/queries";
import { useWallet } from "../wallet/context";
import { warmPages } from "../routes";
import { Frame } from "./Frame";
import { PageSkeleton } from "./Skeleton";
import { Spinner } from "./ui";
import { VaultContext, type VaultContextValue } from "./vaultContext";

/** Pages load on demand; this keeps the sidebar in place while one loads. */
function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Outlet />
    </Suspense>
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
  const { address, problem, walletName, connect, recheckNetwork } = useWallet();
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
    const id = window.setTimeout(warmPages, 2500); // So the next page opens at once.
    return () => window.clearTimeout(id);
  }, []);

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
    if (onCreate) return <Page />;
    return <Frame owner={address}><PageSkeleton /></Frame>;
  }
  if (vaultQuery.isError && !vault) {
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
    return <Frame owner={address}><PageSkeleton /></Frame>;
  }
  if (stateQuery.isError && !stateQuery.data) {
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
      {onCreate ? <Page /> : <Frame owner={address} state={stateQuery.data} stale={stateQuery.isError}><Page /></Frame>}
    </VaultContext.Provider>
  );
}
