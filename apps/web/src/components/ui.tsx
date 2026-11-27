import { useState, type ReactNode } from "react";

import { addressUrl, txUrl } from "../config/network";
import { short, shortHash } from "../lib/format";
import { Icon, type IconName } from "./Icon";

type Tone = "ok" | "bad" | "warn" | "neutral" | "outline";

const TONE_ICON: Record<Tone, IconName> = {
  ok: "check",
  bad: "x",
  warn: "clock",
  neutral: "clock",
  outline: "ban",
};

export function Badge({ tone, icon, children }: { tone: Tone; icon?: IconName | false; children: ReactNode }) {
  const name = icon === false ? null : (icon ?? TONE_ICON[tone]);
  return (
    <span className={`badge ${tone}`}>
      {name && <Icon name={name} />}
      {children}
    </span>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn sm ghost"
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      <Icon name={copied ? "check" : "copy"} />
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

/** An address, shortened, with an explorer link and its full value on hover. */
export function Addr({ address, label, link = true }: { address: string; label?: string; link?: boolean }) {
  const text = short(address);
  return (
    <span className="addr" title={address}>
      {label && <strong className="addr-label">{label}</strong>}
      {link ? (
        <a className="mono" href={addressUrl(address)} target="_blank" rel="noreferrer">
          {text}
        </a>
      ) : (
        <span className="mono">{text}</span>
      )}
    </span>
  );
}

export function TxLink({ hash }: { hash: string }) {
  return (
    <a className="mono" href={txUrl(hash)} target="_blank" rel="noreferrer" title={hash}>
      {shortHash(hash)}
    </a>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor: string;
}) {
  return (
    <div className="field">
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <div className="field-error" role="alert">
          {error}
        </div>
      ) : (
        hint && <div className="small muted field-hint">{hint}</div>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-head">
          <h2 className="h2">{title}</h2>
          <button type="button" className="btn sm ghost" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="pad">{children}</div>
      </div>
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

export function Notice({ tone = "warn", children }: { tone?: "warn" | "bad" | "ok" | "info"; children: ReactNode }) {
  return <div className={`notice ${tone}`}>{children}</div>;
}
