import { useState } from "react";
import { Link } from "react-router-dom";

import { useVault } from "../components/vaultContext";
import { FundPanel } from "../components/FundPanel";
import { HistoryTable } from "../components/HistoryTable";
import { Icon } from "../components/Icon";
import { AllowanceCard, ScheduledBanner } from "../components/VaultBits";
import { Addr, Badge, CopyButton, Modal, Spinner } from "../components/ui";
import { contractUrl } from "../config/network";
import { useHistory } from "../hooks/queries";
import { useNow } from "../hooks/useNow";
import { formatUsdc } from "../lib/amount";
import { delayText } from "../lib/format";

export default function Home() {
  const { owner, vault, state, refresh, updatedAt } = useVault();
  const history = useHistory(vault);
  const now = useNow();
  const [depositOpen, setDepositOpen] = useState(false);
  const age = Math.max(0, now - Math.floor(updatedAt / 1000));

  return (
    <main className="main">
      <div className="between">
        <div>
          <h1 className="h1">Home</h1>
          <div className="small muted" style={{ marginTop: 6 }}>Read from the contract {age < 3 ? "just now" : `${age} seconds ago`}</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <button type="button" className="btn" onClick={() => setDepositOpen(true)}>
            <Icon name="deposit" />
            Deposit
          </button>
          <Link className="btn primary" to="/app/send">
            Send USDC <Icon name="arrow" />
          </Link>
        </div>
      </div>

      <ScheduledBanner vault={vault} state={state} onChanged={refresh} />

      <div className="row">
        <section className="card pad" style={{ flex: "1 1 380px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="between">
            <div className="eyebrow">Vault · SpendGuard</div>
            <Badge tone="ok">Rules enforced on-chain</Badge>
          </div>
          <div>
            <div style={{ font: "800 56px/1 var(--display)", letterSpacing: "-0.04em" }}>
              {formatUsdc(state.balance)} <span style={{ font: "500 20px/1 var(--mono)", letterSpacing: 0 }}>USDC</span>
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>Held by your vault contract, not by this website.</div>
          </div>
          {state.balance === 0n && (
            <div>
              <button type="button" className="btn sm primary" onClick={() => setDepositOpen(true)}>Fund your vault</button>
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: "auto" }}>
            <span className="chip"><Icon name="shield" /><Addr address={vault} link={false} /></span>
            <CopyButton value={vault} label="Copy vault address" />
            <a className="small" href={contractUrl(vault)} target="_blank" rel="noreferrer">View on stellar.expert</a>
          </div>
        </section>
        <AllowanceCard state={state} />
      </div>

      <section className="card stats" aria-label="Rules in force">
        <div className="stat"><div className="lbl">Per payment</div><div className="val">{formatUsdc(state.tx_limit)}</div><div className="small muted mono">USDC at most</div></div>
        <div className="stat"><div className="lbl">Per day (UTC)</div><div className="val">{formatUsdc(state.daily_limit)}</div><div className="small muted mono">USDC at most</div></div>
        <div className="stat" style={{ background: "var(--accent)" }}>
          <div className="lbl">Recipients</div>
          <div className="val">{state.restrict ? "Approved only" : "Anyone"}</div>
          <div className="small mono" style={{ color: "#3b2c1c" }}>
            {state.recipients.length} approved{state.pending_recipients.length ? ` · ${state.pending_recipients.length} waiting` : ""}
          </div>
        </div>
        <div className="stat"><div className="lbl">Loosening a rule takes</div><div className="val">{delayText(Number(state.delay_secs))}</div><div className="small muted mono">set at creation</div></div>
      </section>

      <section className="card" style={{ overflow: "hidden" }}>
        <div className="card-head"><h2 className="h2">Recent activity</h2><Link className="small" to="/app/activity">See all</Link></div>
        {history.isPending && <div className="pad"><Spinner label="Reading the vault's history from Stellar…" /></div>}
        {history.isError && <div className="pad small">Couldn't load the history. <button type="button" className="btn sm" onClick={() => void history.refetch()}>Retry</button></div>}
        {history.data && history.data.rows.length === 0 && (
          <div className="pad small muted">No activity yet. Your first payment will appear here with a link to check it on the ledger.</div>
        )}
        {history.data && history.data.rows.length > 0 && <HistoryTable rows={history.data.rows.slice(0, 5)} groupByDay={false} />}
      </section>

      {depositOpen && (
        <Modal title="Deposit USDC" onClose={() => setDepositOpen(false)}>
          <FundPanel owner={owner} vault={vault} onFunded={() => setDepositOpen(false)} />
        </Modal>
      )}
    </main>
  );
}
