import { createContext, useContext } from "react";

import type { WalletState } from "../contracts/types";

export interface VaultContextValue {
  owner: string;
  vault: string;
  state: WalletState;
  refresh: () => void;
  updatedAt: number;
}

export const VaultContext = createContext<VaultContextValue | null>(null);

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used inside a vault page");
  return ctx;
}

/** For /app/create/fund, which runs both with and without a vault loaded. */
export function useOptionalVault(): VaultContextValue | null {
  return useContext(VaultContext);
}
