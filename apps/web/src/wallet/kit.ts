// Stellar Wallets Kit is large, so it is loaded only when it is needed:
// connecting, signing, disconnecting, or reading the wallet's network.

type Kit = typeof import("@creit.tech/stellar-wallets-kit/sdk").StellarWalletsKit;
type KitTypes = typeof import("@creit.tech/stellar-wallets-kit/types");

let loading: Promise<{ kit: Kit; types: KitTypes }> | null = null;

export function loadKit(): Promise<{ kit: Kit; types: KitTypes }> {
  loading ??= import("../polyfills")
    .then(() =>
      Promise.all([
        import("@creit.tech/stellar-wallets-kit/sdk"),
        import("@creit.tech/stellar-wallets-kit/modules/utils"),
        import("@creit.tech/stellar-wallets-kit/types"),
      ]),
    )
    .then(([sdk, utils, types]) => {
      sdk.StellarWalletsKit.init({
        modules: utils.defaultModules(),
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

/** The address the kit remembered from an earlier visit, read without loading it. */
export function rememberedAddress(): string | null {
  try {
    return localStorage.getItem("@StellarWalletsKit/activeAddress");
  } catch {
    return null;
  }
}
