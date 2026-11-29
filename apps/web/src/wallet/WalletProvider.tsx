// Connects to the person's own Stellar wallet (Freighter, xBull, Albedo, …)
// through Stellar Wallets Kit. The app never sees a secret key: the wallet
// signs, the app only sends the signed transaction to the network.
//
// Stellar wallets have no "add network" request (there is no equivalent of
// Ethereum's wallet_addEthereumChain), so the app cannot switch a wallet to
// Testnet. What it does instead:
// - Every signing request names Testnet. Wallets that sign for the network
//   they are asked for (xBull, Albedo, Hana, Rabet) just work.
// - Freighter (now called Varial) signs on the network chosen in its settings. If it reports
//   another network, the app says how to switch and re-checks on its own,
//   so the warning clears the moment the person switches.
// - MetaMask's Stellar support is mainnet-only, so it is not offered.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { NETWORK } from "../config/network";
import { WalletContext, type WalletProblem } from "./context";
import { kitRequested, loadKit, MAINNET_ONLY_WALLETS, rememberedAddress, rememberedWalletId } from "./kit";

async function readNetwork(): Promise<string | null> {
  try {
    const { kit } = await loadKit();
    const answer = kit.getNetwork().then((n) => n.networkPassphrase || null);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
    return await Promise.race([answer, timeout]);
  } catch {
    return null; // Not every wallet reports its network.
  }
}

async function readWallet(): Promise<{ id: string | null; name: string | null }> {
  try {
    const { kit } = await loadKit();
    const mod = kit.selectedModule;
    return { id: mod.productId, name: mod.productName };
  } catch {
    // No module for the remembered wallet, e.g. a MetaMask session from
    // before MetaMask was taken out of the picker.
    const id = rememberedWalletId();
    return { id, name: id ? (MAINNET_ONLY_WALLETS[id] ?? null) : null };
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  // A connection from an earlier visit is known straight away, without
  // loading the kit, so the landing page stays light.
  const [address, setAddress] = useState<string | null>(rememberedAddress);
  const [walletId, setWalletId] = useState<string | null>(rememberedWalletId);
  const [walletName, setWalletName] = useState<string | null>(null);
  const [walletPassphrase, setWalletPassphrase] = useState<string | null>(null);
  /** Bumped to ask the wallet for its network again. */
  const [check, setCheck] = useState(0);

  useEffect(() => {
    if (!address) return;
    let alive = true;
    let offState: (() => void) | undefined;
    let offDisconnect: (() => void) | undefined;
    // On a fresh visit the app is shown first. The wallet library is large, and
    // reading the vault doesn't need it.
    const ready = kitRequested() ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, 1500));
    void ready.then(() => (alive ? loadKit() : new Promise<never>(() => {}))).then(async ({ kit, types }) => {
      if (!alive) return;
      offState = kit.on(types.KitEventType.STATE_UPDATED, (event) => setAddress(event.payload.address ?? null));
      offDisconnect = kit.on(types.KitEventType.DISCONNECT, () => setAddress(null));
      const wallet = await readWallet();
      const passphrase = wallet.id && MAINNET_ONLY_WALLETS[wallet.id] ? null : await readNetwork();
      if (alive) {
        setWalletId(wallet.id);
        setWalletName(wallet.name);
        setWalletPassphrase(passphrase);
      }
    }).catch(() => {
      // The wallet library didn't load. The address is still known; signing
      // will try to load it again when needed.
    });
    return () => {
      alive = false;
      offState?.();
      offDisconnect?.();
    };
  }, [address, check]);

  const problem: WalletProblem | null = !address
    ? null
    : walletId && MAINNET_ONLY_WALLETS[walletId]
      ? "mainnet-only"
      : walletPassphrase !== null && walletPassphrase !== NETWORK.passphrase
        ? "wrong-network"
        : null;

  const recheckNetwork = useCallback(() => setCheck((n) => n + 1), []);

  // While the wallet is on the wrong network, keep asking it (and ask again
  // whenever the person comes back to this tab), so switching networks in the
  // wallet is enough: no reload needed.
  useEffect(() => {
    if (problem !== "wrong-network") return;
    let alive = true;
    const poll = async () => {
      const passphrase = await readNetwork();
      if (alive && passphrase !== null) setWalletPassphrase(passphrase);
    };
    const timer = setInterval(() => void poll(), 3000);
    window.addEventListener("focus", poll);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [problem]);

  const connect = useCallback(async () => {
    try {
      const { kit } = await loadKit();
      const { address: connected } = await kit.authModal();
      setAddress(connected);
      setCheck((n) => n + 1); // Same address from another wallet: check again.
      return connected;
    } catch {
      return null; // The person closed the wallet picker.
    }
  }, []);

  const disconnect = useCallback(async () => {
    const { kit } = await loadKit();
    await kit.disconnect().catch(() => {});
    setAddress(null);
    setWalletId(null);
    setWalletName(null);
    setWalletPassphrase(null);
  }, []);

  const sign = useCallback(
    async (transactionXdr: string) => {
      const { kit } = await loadKit();
      const { signedTxXdr } = await kit.signTransaction(transactionXdr, {
        networkPassphrase: NETWORK.passphrase,
        address: address ?? undefined,
      });
      return signedTxXdr;
    },
    [address],
  );

  const value = useMemo(
    () => ({ address, walletName, problem, connect, disconnect, recheckNetwork, sign }),
    [address, walletName, problem, connect, disconnect, recheckNetwork, sign],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
