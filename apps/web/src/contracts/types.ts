// Shapes of the values the vault contract returns. They mirror
// contracts/wallet/src/types.rs. Amounts are bigint in token base units
// (7 decimals); times are bigint Unix seconds as the contract returns them.

export interface PendingLimits {
  tx_limit: bigint;
  daily_limit: bigint;
  effective_at: bigint;
}

export interface PendingRecipient {
  addr: string;
  effective_at: bigint;
}

export interface WalletState {
  version: number;
  owner: string;
  token: string;
  tx_limit: bigint;
  daily_limit: bigint;
  restrict: boolean;
  delay_secs: bigint;
  balance: bigint;
  ledger_time: bigint;
  day: bigint;
  spent_today: bigint;
  remaining_today: bigint;
  resets_at: bigint;
  recipients: string[];
  /** Empty, or exactly one request. */
  pending_limits: PendingLimits[];
  pending_unrestrict_at: bigint | undefined;
  pending_recipients: PendingRecipient[];
}

export type PendingKind =
  | { tag: "Limits"; values: void }
  | { tag: "Unrestrict"; values: void }
  | { tag: "Recipient"; values: readonly [string] };
