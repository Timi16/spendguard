// USDC amounts. The contract works in whole base units (1 USDC = 10,000,000).
// Everything here goes through strings and bigint, never floating point, so an
// amount is always exactly what the person typed.

export const DECIMALS = 7;
export const UNIT = 10_000_000n;

/**
 * The largest amount any Stellar balance can hold (2^63 - 1 base units).
 * Anything above it cannot exist, and would overflow the contract's types.
 */
export const MAX_AMOUNT = 9_223_372_036_854_775_807n;

export type ParseReason = "empty" | "format" | "decimals" | "zero" | "too_large";

export type ParseResult = { ok: true; value: bigint } | { ok: false; reason: ParseReason };

/** Parses what a person typed ("30", "30.5", "1,240.50") into base units. */
export function parseUsdc(input: string): ParseResult {
  const text = input.trim().replace(/,/g, "");
  if (text === "") return { ok: false, reason: "empty" };
  if (!/^\d*(\.\d*)?$/.test(text) || text === ".") return { ok: false, reason: "format" };
  const [whole = "", fraction = ""] = text.split(".");
  if (fraction.length > DECIMALS) return { ok: false, reason: "decimals" };
  const value = BigInt(whole || "0") * UNIT + BigInt(fraction.padEnd(DECIMALS, "0") || "0");
  if (value === 0n) return { ok: false, reason: "zero" };
  if (value > MAX_AMOUNT) return { ok: false, reason: "too_large" };
  return { ok: true, value };
}

export function parseErrorText(reason: ParseReason): string {
  switch (reason) {
    case "empty":
      return "Enter an amount.";
    case "format":
      return "Use digits and one decimal point, like 30 or 30.50.";
    case "decimals":
      return "USDC supports up to 7 decimal places.";
    case "zero":
      return "Enter an amount above zero.";
    case "too_large":
      return "That is more than any Stellar balance can hold.";
  }
}

function group(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** All seven decimals, as the ledger records it: "30.0000000". */
export function formatExact(value: bigint): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = (abs / UNIT).toString();
  const fraction = (abs % UNIT).toString().padStart(DECIMALS, "0");
  return `${negative ? "-" : ""}${group(whole)}.${fraction}`;
}

/**
 * For reading at a glance: at least two decimals, and more only when the
 * amount needs them. Never rounds: "30.00", "30.5", "0.0000001".
 */
export function formatUsdc(value: bigint): string {
  const exact = formatExact(value);
  const [whole, fraction] = exact.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return `${whole}.${trimmed.padEnd(2, "0")}`;
}

/** For labels: whole amounts without decimals ("50"), anything else in full ("50.25"). */
export function formatShort(value: bigint): string {
  const text = formatUsdc(value);
  return text.endsWith(".00") ? text.slice(0, -3) : text;
}

/** A plain number string a person can edit, without separators: "50" or "12.5". */
export function toInput(value: bigint): string {
  const whole = (value / UNIT).toString();
  const fraction = (value % UNIT).toString().padStart(DECIMALS, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

/** The classic-operation form of an amount ("100.0000000"), without separators. */
export function toStellarAmount(value: bigint): string {
  return formatExact(value).replace(/,/g, "");
}

export const usdc = (whole: number) => BigInt(whole) * UNIT;
