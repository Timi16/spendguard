// Stellar Wallets Kit is large, so it is loaded only when it is needed:
// connecting, signing, disconnecting, or reading the wallet's network.

type Kit = typeof import("@creit.tech/stellar-wallets-kit/sdk").StellarWalletsKit;
type KitTypes = typeof import("@creit.tech/stellar-wallets-kit/types");

const MODULE_ID_KEY = "@StellarWalletsKit/selectedModuleId";
const ADDRESS_KEY = "@StellarWalletsKit/activeAddress";

/**
 * Wallets that cannot sign for Stellar Testnet at all. MetaMask's Stellar
 * support is mainnet-only (its connector rejects any other network), so it is
 * left out of the wallet picker. Its module also contacts MetaMask as soon as
 * it is created, which is why the list below is built by hand rather than
 * filtering `defaultModules()`.
 *
 * LOBSTR is left out too: it ignores the network it is asked to sign for.
 * (Whatever a wallet does, lib/tx.ts refuses a signature made for mainnet.)
 */
export const MAINNET_ONLY_WALLETS: Record<string, string> = { metamask: "MetaMask" };

let loading: Promise<{ kit: Kit; types: KitTypes }> | null = null;

/** True once something has asked for the kit. */
export const kitRequested = () => loading !== null;

export function loadKit(): Promise<{ kit: Kit; types: KitTypes }> {
  loading ??= import("../polyfills")
    .then(() =>
      Promise.all([
        import("@creit.tech/stellar-wallets-kit/sdk"),
        import("@creit.tech/stellar-wallets-kit/types"),
        Promise.all([
          import("@creit.tech/stellar-wallets-kit/modules/varial").then((m) => new m.VarialModule()),
          import("@creit.tech/stellar-wallets-kit/modules/xbull").then((m) => new m.xBullModule()),
          import("@creit.tech/stellar-wallets-kit/modules/albedo").then((m) => new m.AlbedoModule()),
          import("@creit.tech/stellar-wallets-kit/modules/hana").then((m) => new m.HanaModule()),
          import("@creit.tech/stellar-wallets-kit/modules/rabet").then((m) => new m.RabetModule()),
          import("@creit.tech/stellar-wallets-kit/modules/klever").then((m) => new m.KleverModule()),
          import("@creit.tech/stellar-wallets-kit/modules/onekey").then((m) => new m.OneKeyModule()),
          import("@creit.tech/stellar-wallets-kit/modules/bitget").then((m) => new m.BitgetModule()),
          import("@creit.tech/stellar-wallets-kit/modules/fordefi").then((m) => new m.FordefiModule()),
          import("@creit.tech/stellar-wallets-kit/modules/cactuslink").then((m) => new m.CactusLinkModule()),
          import("@creit.tech/stellar-wallets-kit/modules/dcent").then((m) => new m.DcentModule()),
          import("@creit.tech/stellar-wallets-kit/modules/scopuly").then((m) => new m.ScopulyModule()),
          import("@creit.tech/stellar-wallets-kit/modules/ghostsig").then((m) => new m.GhostsigModule()),
        ]),
      ]),
    )
    .then(([sdk, types, modules]) => {
      sdk.StellarWalletsKit.init({
        modules,
        network: types.Networks.TESTNET,
        authModal: { showInstallLabel: true, hideUnsupportedWallets: false },
      });
      return { kit: sdk.StellarWalletsKit, types };
    })
    .catch((error: unknown) => {
      loading = null; // A failed download is retried on the next call.
      throw error;
    });
  return loading;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The address the kit remembered from an earlier visit, read without loading it. */
export function rememberedAddress(): string | null {
  return read(ADDRESS_KEY);
}

/** The id of the wallet the kit remembered (e.g. "varial", "xbull", "metamask"). */
export function rememberedWalletId(): string | null {
  return read(MODULE_ID_KEY);
}
