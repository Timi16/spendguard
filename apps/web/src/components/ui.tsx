import { useState, type ReactNode } from "react";

import { addressUrl } from "../config/network";
import { short } from "../lib/format";
import { Icon } from "./Icon";

export function CopyButton({ value, label, children }: { value: string; label: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn sm"
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      <Icon name={copied ? "check" : "copy"} />
      <span aria-live="polite">{copied ? "Copied" : (children ?? "Copy")}</span>
    </button>
  );
}

/** An address, shortened, with an explorer link and its full value on hover. */
export function Addr({ address }: { address: string }) {
  return (
    <a className="mono muted" href={addressUrl(address)} target="_blank" rel="noreferrer" title={address}>
      {short(address)}
    </a>
  );
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor: string }) {
  return (
    <div className="field">
      <label className="fld" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <div className="field-error" role="alert">{error}</div> : hint && <div className="small muted">{hint}</div>}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span className="spinner" role="status">
      <Icon name="loader" className="spin" />
      <span>{label}</span>
    </span>
  );
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "bad" | "info"; children: ReactNode }) {
  return <div className={`notice ${tone}`}>{children}</div>;
}
