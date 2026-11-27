import { useQuery } from "@tanstack/react-query";

import { fetchUsdcBalance, fetchVaultAddress, fetchVaultState } from "../lib/chain";
import { accountExists, hasUsdcTrustline } from "../lib/classic";
import { loadHistory } from "../lib/history";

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
    queryFn: () => fetchVaultAddress(owner!),
    enabled: Boolean(owner),
    staleTime: 60_000,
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
