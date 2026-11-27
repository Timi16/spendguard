import deployment from "./deployment.gen.json";

/** Where the contracts live. Comes from deployments/testnet.json via `pnpm gen`. */
export const NETWORK = {
  name: "Testnet",
  passphrase: deployment.networkPassphrase,
  rpcUrl: deployment.rpcUrl,
  factory: deployment.factory,
  usdc: deployment.usdcSac,
  /** "USDC:ISSUER", the classic asset behind the USDC contract. */
  usdcAsset: deployment.usdcAsset,
  /** An account that exists on the network, used as the source of read-only calls. */
  reader: deployment.deployer,
  deployedAtLedger: deployment.deployedAtLedger,
  explorer: "https://stellar.expert/explorer/testnet",
} as const;

export const txUrl = (hash: string) => `${NETWORK.explorer}/tx/${hash}`;
export const contractUrl = (id: string) => `${NETWORK.explorer}/contract/${id}`;
export const accountUrl = (id: string) => `${NETWORK.explorer}/account/${id}`;
export const addressUrl = (id: string) => (id.startsWith("C") ? contractUrl(id) : accountUrl(id));
