// The SpendGuard mark: the guard's face on a shield.

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <path d="M16 2.5 28 7v9c0 7-5 11.5-12 14C9 27.5 4 23 4 16V7z" fill="#2b4bff" stroke="#16110c" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="11.8" cy="13.5" r="2.2" fill="#fff" />
      <circle cx="20.2" cy="13.5" r="2.2" fill="#fff" />
      <path d="M11.5 20.5h9" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="brand">
      <Mark size={size} />
      <span>spendguard</span>
    </span>
  );
}
