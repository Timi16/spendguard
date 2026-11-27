// The spending rules, in TypeScript, for the preview shown before anything is
// signed. The contract is the authority: this file only predicts what it will
// say. It runs the same vectors as contracts/wallet/src/policy.rs in its tests,
// so the two cannot drift apart unnoticed.

export const DAY_SECS = 86_400n;

export type RuleError =
  | "InvalidAmount"
  | "SelfTransfer"
  | "ExceedsTxLimit"
  | "ExceedsDailyLimit"
  | "RecipientNotApproved"
  | "InsufficientBalance"
  | "Overflow";

export interface Rules {
  tx_limit: bigint;
  daily_limit: bigint;
  restrict: boolean;
}

export interface Spend {
  day: bigint;
  spent: bigint;
}

export interface Request {
  amount: bigint;
  balance: bigint;
  to_is_self: boolean;
  to_is_approved: boolean;
}

const I128_MAX = (1n << 127n) - 1n;

export const dayOf = (timestamp: bigint) => timestamp / DAY_SECS;
export const resetsAt = (timestamp: bigint) => (dayOf(timestamp) + 1n) * DAY_SECS;

export function spentOn(stored: Spend, today: bigint): bigint {
  return stored.day === today ? stored.spent : 0n;
}

export function remaining(rules: Rules, stored: Spend, now: bigint): bigint {
  const left = rules.daily_limit - spentOn(stored, dayOf(now));
  return left > 0n ? left : 0n;
}

/** Same checks, same order, same first-failure result as the contract. */
export function evaluate(
  rules: Rules,
  stored: Spend,
  now: bigint,
  req: Request,
): { ok: true; spend: Spend } | { ok: false; error: RuleError } {
  if (req.amount <= 0n) return { ok: false, error: "InvalidAmount" };
  if (req.to_is_self) return { ok: false, error: "SelfTransfer" };
  if (req.amount > rules.tx_limit) return { ok: false, error: "ExceedsTxLimit" };
  const today = dayOf(now);
  const total = spentOn(stored, today) + req.amount;
  if (total > I128_MAX) return { ok: false, error: "Overflow" };
  if (total > rules.daily_limit) return { ok: false, error: "ExceedsDailyLimit" };
  if (rules.restrict && !req.to_is_approved) return { ok: false, error: "RecipientNotApproved" };
  if (req.amount > req.balance) return { ok: false, error: "InsufficientBalance" };
  return { ok: true, spend: { day: today, spent: total } };
}

export interface Check {
  id: "tx" | "daily" | "recipient" | "balance";
  pass: boolean;
}

/**
 * Every rule, judged separately, for the receipt. The contract stops at the
 * first failure; the receipt shows all of them so the person sees everything
 * that would need to change.
 */
export function checkAll(rules: Rules, stored: Spend, now: bigint, req: Request): Check[] {
  const left = remaining(rules, stored, now);
  return [
    { id: "tx", pass: req.amount > 0n && req.amount <= rules.tx_limit },
    { id: "daily", pass: req.amount > 0n && req.amount <= left },
    { id: "recipient", pass: !req.to_is_self && (!rules.restrict || req.to_is_approved) },
    { id: "balance", pass: req.amount <= req.balance },
  ];
}

/** The most that can be sent right now. */
export function maxSendable(rules: Rules, stored: Spend, now: bigint, balance: bigint): bigint {
  const left = remaining(rules, stored, now);
  let max = balance;
  if (rules.tx_limit < max) max = rules.tx_limit;
  if (left < max) max = left;
  return max > 0n ? max : 0n;
}
