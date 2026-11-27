// The policy check, printed like a till slip.

import { formatExact } from "../lib/amount";

export interface ReceiptCheck {
  label: string;
  pass: boolean;
}

export function Receipt({
  number,
  rows,
  checks,
  total,
  footer,
  stamp,
  strip,
  stripBad,
  note,
}: {
  number?: string;
  rows: [string, string][];
  checks: ReceiptCheck[];
  total: bigint;
  footer?: [string, string][];
  stamp?: "pass" | "blocked" | null;
  strip: string;
  stripBad?: boolean;
  note: string;
}) {
  return (
    <div className="rcpt-wrap" aria-label="Policy check">
      <div className="rcpt">
        {stamp && <span className={`stamp${stamp === "blocked" ? " bad" : ""}`}>{stamp === "pass" ? "Pass" : "Blocked"}</span>}
        <div className="c"><b>SpendGuard</b></div>
        <div className="c">Policy check{number ? ` · #${number}` : ""}</div>
        <div className="c">Stellar Testnet</div>
        <hr />
        {rows.map(([k, v]) => (
          <div className="r" key={k}><span>{k}</span><span>{v}</span></div>
        ))}
        <hr />
        {checks.map((c) => (
          <div className="r" key={c.label}>
            <span>{c.label}</span>
            <span className={c.pass ? "pass" : "fail"}>{c.pass ? "PASS" : "FAIL"}</span>
          </div>
        ))}
        <hr className="dbl" />
        <div className="total"><span>TOTAL</span><span>{formatExact(total)} <small>USDC</small></span></div>
        {footer && footer.length > 0 && (
          <>
            <hr />
            {footer.map(([k, v]) => (
              <div className="r" key={k}><span>{k}</span><span className={k === "Reason" ? "fail" : undefined}>{v}</span></div>
            ))}
          </>
        )}
        <hr />
        <span className={`strip${stripBad ? " bad" : ""}`}>*** {strip} ***</span>
        <div className="c" style={{ marginTop: 8, color: "var(--muted)" }}>{note}</div>
      </div>
    </div>
  );
}
