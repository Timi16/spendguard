// Which vault belongs to which owner, kept in this browser so the app can open
// without asking first. The factory is always asked again in the background.

import { NETWORK } from "../config/network";

const key = (owner: string) => `spendguard.vault.v1.${NETWORK.factory}.${owner}`;

export function rememberedVault(owner: string): string | undefined {
  try {
    const vault = localStorage.getItem(key(owner));
    return vault && /^C[A-Z2-7]{55}$/.test(vault) ? vault : undefined;
  } catch {
    return undefined;
  }
}

export function rememberVault(owner: string, vault: string | null): void {
  try {
    if (vault) localStorage.setItem(key(owner), vault);
    else localStorage.removeItem(key(owner));
  } catch {
    // Storage can be unavailable. The factory knows.
  }
}
