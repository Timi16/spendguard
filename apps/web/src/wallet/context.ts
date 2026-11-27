import { createContext, useContext } from "react";

import { NETWORK } from "../config/network";

export interface WalletContextValue {
  /** The signer's public key (G…), or null when no wallet is connected. */
  address: string | null;
  /** True until the app has checked for a connection from an earlier visit. */
  restoring: boolean;
  /** The network the wallet says it is on, when the wallet reports it. */
  walletPassphrase: string | null;
  connect: () => Promise<string | null>;
  disconnect: () => Promise<void>;
  sign: (transactionXdr: string) => Promise<string>;
}

export const WalletContext = createContext<WalletContextValue | null>(null);

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}

/** True when the wallet reports a network other than Testnet. */
export function useWrongNetwork(): boolean {
  const { walletPassphrase } = useWallet();
  return walletPassphrase !== null && walletPassphrase !== NETWORK.passphrase;
}
