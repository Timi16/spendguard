import { useQuery } from "@tanstack/react-query";

import { fetchUsdcBalance, fetchVaultAddress, fetchVaultState } from "../lib/chain";
import { accountExists, hasUsdcTrustline } from "../lib/classic";
import { loadHistory, rememberedHistory } from "../lib/history";
import { rememberedVault, rememberVault } from "../lib/vaultCache";

export const keys = {
  vault: (owner: string | null) => ["vault", owner] as const,
  state: (vault: string | null) => ["state", vault] as const,
  history: (vault: string | null) => ["history", vault] as const,
  signer: (address: string | null) => ["signer", address] as const,
};

/** The vault this signer owns, or null if they have none yet. */
export function useVaultAddress(owner: string | null) {
  return useQuery({
    queryKey: keys.vault(owner),
    queryFn: async () => {
      const vault = await fetchVaultAddress(owner!);
      rememberVault(owner!, vault);
      return vault;
    },
    enabled: Boolean(owner),
    staleTime: 60_000,
    // An owner's vault never moves, so the one found last time is used at once
    // while the factory is asked again.
    initialData: () => (owner ? rememberedVault(owner) : undefined),
    initialDataUpdatedAt: 0,
  });
}

/** The vault as the contract reports it. Re-read every 10 seconds. */
export function useVaultState(vault: string | null) {
  return useQuery({
    queryKey: keys.state(vault),
    queryFn: () => fetchVaultState(vault!),
    enabled: Boolean(vault),
    refetchInterval: 10_000,
  });
}

export function useHistory(vault: string | null) {
  return useQuery({
    queryKey: keys.history(vault),
    queryFn: () => loadHistory(vault!),
    enabled: Boolean(vault),
    placeholderData: () => (vault ? rememberedHistory(vault) : undefined),
    refetchInterval: 30_000,
  });
}

export interface SignerInfo {
  exists: boolean;
  trustline: boolean;
  usdc: bigint;
}

/** What the signer account needs before it can fund a vault. */
export function useSigner(address: string | null) {
  return useQuery({
    queryKey: keys.signer(address),
    queryFn: async (): Promise<SignerInfo> => {
      const exists = await accountExists(address!);
      if (!exists) return { exists, trustline: false, usdc: 0n };
      const trustline = await hasUsdcTrustline(address!);
      const usdc = trustline ? await fetchUsdcBalance(address!).catch(() => 0n) : 0n;
      return { exists, trustline, usdc };
    },
    enabled: Boolean(address),
    refetchInterval: 15_000,
  });
}
