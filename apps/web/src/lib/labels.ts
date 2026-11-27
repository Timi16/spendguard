// Names for addresses ("Rent", "Mum"). They live in this browser only and are
// never sent anywhere or stored on-chain.

const KEY = "spendguard.labels.v1";

function read(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export function getLabels(): Record<string, string> {
  return read();
}

export function setLabel(address: string, label: string): void {
  const all = read();
  const name = label.trim();
  if (name) all[address] = name.slice(0, 40);
  else delete all[address];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage can be unavailable (private windows). Labels are a convenience.
  }
}
