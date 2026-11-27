// Connects to the person's own Stellar wallet (Freighter, xBull, LOBSTR, …)
// through Stellar Wallets Kit. The app never sees a secret key: the wallet
// signs, the app only sends the signed transaction to the network.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { NETWORK } from "../config/network";
import { WalletContext } from "./context";
import { loadKit, rememberedAddress } from "./kit";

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

export function WalletProvider({ children }: { children: ReactNode }) {
  // A connection from an earlier visit is known straight away, without
  // loading the kit, so the landing page stays light.
  const [address, setAddress] = useState<string | null>(rememberedAddress);
  const [restoring, setRestoring] = useState(() => rememberedAddress() !== null);
  const [walletPassphrase, setWalletPassphrase] = useState<string | null>(null);

  useEffect(() => {
    if (!address) return;
    let alive = true;
    let offState: (() => void) | undefined;
    let offDisconnect: (() => void) | undefined;
    void loadKit().then(async ({ kit, types }) => {
      if (!alive) return;
      offState = kit.on(types.KitEventType.STATE_UPDATED, (event) => setAddress(event.payload.address ?? null));
      offDisconnect = kit.on(types.KitEventType.DISCONNECT, () => setAddress(null));
      const passphrase = await readNetwork();
      if (alive) {
        setWalletPassphrase(passphrase);
        setRestoring(false);
      }
    }).catch(() => {
      // The wallet library didn't load. The address is still known; signing
      // will try to load it again when needed.
      if (alive) setRestoring(false);
    });
    return () => {
      alive = false;
      offState?.();
      offDisconnect?.();
    };
  }, [address]);

  const connect = useCallback(async () => {
    try {
      const { kit } = await loadKit();
      const { address: connected } = await kit.authModal();
      setAddress(connected);
      return connected;
    } catch {
      return null; // The person closed the wallet picker.
    }
  }, []);

  const disconnect = useCallback(async () => {
    const { kit } = await loadKit();
    await kit.disconnect().catch(() => {});
    setAddress(null);
    setWalletPassphrase(null);
    setRestoring(false);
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
    () => ({ address, restoring, walletPassphrase, connect, disconnect, sign }),
    [address, restoring, walletPassphrase, connect, disconnect, sign],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
