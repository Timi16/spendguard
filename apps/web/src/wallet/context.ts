import { createContext, useContext } from "react";

/**
 * Why the connected wallet can't be used for SpendGuard right now.
 * - "mainnet-only": the wallet cannot sign for Testnet at all (MetaMask).
 * - "wrong-network": the wallet reports a network other than Testnet and only
 *   the person can switch it (Freighter, now called Varial). Cleared automatically once they do.
 */
export type WalletProblem = "mainnet-only" | "wrong-network";

export interface WalletContextValue {
  /** The signer's public key (G…), or null when no wallet is connected. */
  address: string | null;
  /** True until the app has checked for a connection from an earlier visit. */
  restoring: boolean;
  /** The connected wallet's name as the wallet picker shows it (e.g. "Varial"). */
  walletName: string | null;
  problem: WalletProblem | null;
  /** Opens the wallet picker. Also used to switch to another wallet. */
  connect: () => Promise<string | null>;
  disconnect: () => Promise<void>;
  /** Asks the wallet for its network again (it is also re-checked on its own). */
  recheckNetwork: () => void;
  sign: (transactionXdr: string) => Promise<string>;
}

export const WalletContext = createContext<WalletContextValue | null>(null);

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}
