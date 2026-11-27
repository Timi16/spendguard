// Classic (non-contract) Stellar operations the app needs around the vault:
// the USDC trustline on the signer, getting test USDC, and Friendbot.

import { Asset, Operation, type xdr } from "@stellar/stellar-sdk";

import { NETWORK } from "../config/network";
import { toStellarAmount } from "./amount";
import { server, withRetry } from "./chain";

const [usdcCode, usdcIssuer] = NETWORK.usdcAsset.split(":");
export const USDC = new Asset(usdcCode, usdcIssuer);

/** Whether an account can hold USDC. Contracts (C…) never need a trustline. */
export async function hasUsdcTrustline(account: string): Promise<boolean> {
  if (account.startsWith("C")) return true;
  try {
    await withRetry(() => server.getTrustline(account, USDC));
    return true;
  } catch (error) {
    if (isNotFound(error)) return false;
    throw error; // Couldn't check: don't claim it has no trustline.
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && /not found/i.test(error.message);
}

/** Whether the account exists on the network at all. */
export async function accountExists(account: string): Promise<boolean> {
  try {
    await withRetry(() => server.getAccount(account));
    return true;
  } catch (error) {
    if (isNotFound(error)) return false;
    throw error; // Couldn't check: don't claim the account is missing.
  }
}

/**
 * Operations that leave `account` holding `amount` more test USDC, bought with
 * its test XLM on the Testnet exchange. Adds the trustline first if needed.
 */
export function getTestUsdcOps(account: string, amount: bigint, addTrustline: boolean): xdr.Operation[] {
  const ops: xdr.Operation[] = [];
  if (addTrustline) ops.push(Operation.changeTrust({ asset: USDC }));
  ops.push(
    Operation.pathPaymentStrictReceive({
      sendAsset: Asset.native(),
      // Never pay more than 20 test XLM per test USDC.
      sendMax: toStellarAmount(amount * 20n),
      destination: account,
      destAsset: USDC,
      destAmount: toStellarAmount(amount),
      path: [],
    }),
  );
  return ops;
}

/** Asks Friendbot to create and fund the account with test XLM. */
export async function fundWithFriendbot(account: string): Promise<void> {
  const res = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(account)}`);
  if (!res.ok && res.status !== 400) {
    throw new Error(`Friendbot answered ${res.status}. Try again in a moment.`);
  }
}
