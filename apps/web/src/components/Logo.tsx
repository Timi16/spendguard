// The SpendGuard mark: a cobalt tile holding a shield that is part full —
// the guard, and the allowance it keeps.

export function Mark({ size = 28, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#2b4bff" stroke={onDark ? "#fff4e6" : "#1b1209"} strokeWidth="2" />
      <path d="M16 6.6l7.4 2.7v5.8c0 4.6-3 7.9-7.4 9.9-4.4-2-7.4-5.3-7.4-9.9V9.3z" fill="#ffffff" />
      <path d="M8.7 16h14.6c-.4 4-3.2 7-7.3 9-4.1-2-6.9-5-7.3-9z" fill="#1b1209" />
    </svg>
  );
}

export function Logo({ size = 28, onDark = false, tag = false }: { size?: number; onDark?: boolean; tag?: boolean }) {
  return (
    <span className="brand">
      <Mark size={size} onDark={onDark} />
      <span>spendguard</span>
      {tag && <span className="tag">testnet</span>}
    </span>
  );
}
