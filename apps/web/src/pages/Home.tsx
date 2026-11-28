import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Donut, Guard, Quarter } from "../art/Scene";
import { DepositFlow } from "../components/Deposit";
import { HistoryList } from "../components/HistoryList";
import { Sheet } from "../components/Sheet";
import { ScheduledBanner } from "../components/VaultBits";
import { useVault } from "../components/vaultContext";
import { CopyButton, Spinner } from "../components/ui";
import { contractUrl } from "../config/network";
import { useHistory } from "../hooks/queries";
import { useDeposit } from "../hooks/useDeposit";
import { useTitle } from "../hooks/useTitle";
import { useToday } from "../hooks/useToday";
import { formatShort, formatUsdc } from "../lib/amount";
import { delayText, localTime, short } from "../lib/format";

export default function Home() {
  useTitle("Home");
  const { owner, vault, state, refresh } = useVault();
  const history = useHistory(vault);
  const navigate = useNavigate();
  const today = useToday(state);
  const deposit = useDeposit(owner, vault, state.balance);
  const [open, setOpen] = useState(false);
  const openDeposit = () => {
    deposit.open();
    setOpen(true);
  };
  const close = () => {
    deposit.close();
    setOpen(false);
    refresh();
  };

  return (
    <main className="app">
      <div className="wrap">
        <h1 className="sr">Home</h1>
        <ScheduledBanner vault={vault} state={state} onChanged={refresh} />

        <div className="hm">
          <section className={`card spend ${today.left === 0n ? "tomato" : "lime"}`}>
            <Donut size={190} fill="#fff" style={{ right: -46, top: -72 }} />
            <Guard mood={today.left === 0n ? "no" : "ok"} width={80} className="shape bob" style={{ right: 26, top: 12 }} />
            <div>
              <b>Left to spend today</b>
              <div className="huge num">{formatUsdc(today.left)} <small>USDC</small></div>
            </div>
            <div>
              <div className="meter" role="img" aria-label={`${formatUsdc(today.spent)} of ${formatUsdc(state.daily_limit)} USDC spent today`}>
                <i style={{ width: `${today.pct}%` }} />
              </div>
              <div className="row sp small meter-text">
                <span>{formatShort(today.spent)} of {formatShort(state.daily_limit)} spent</span>
                <span title={`00:00 UTC, which is ${localTime(today.resets)} your time`}>Resets in {today.resetsIn}</span>
              </div>
              <div className="row">
                <Link className="btn primary" to="/app/send">Send USDC</Link>
                <button type="button" className="btn" onClick={openDeposit}>{deposit.active ? "See progress" : "Add USDC"}</button>
              </div>
            </div>
          </section>

          <section className="card spend">
            <Quarter size={120} fill="#c3d0ff" style={{ right: -22, top: -24, transform: "rotate(180deg)" }} />
            <div>
              <b>In your vault</b>
              <div className="huge mid num">{formatUsdc(state.balance)} <small>USDC</small></div>
            </div>
            <div className="row over">
              <CopyButton value={vault} label="Copy vault address">Copy {short(vault)}</CopyButton>
              <a className="small" href={contractUrl(vault)} target="_blank" rel="noreferrer">View contract</a>
            </div>
          </section>
        </div>

        <Link className="card rl" to="/app/rules" aria-label="Your rules">
          <div><span className="small muted">Per payment</span><b>{formatShort(state.tx_limit)} USDC</b></div>
          <div><span className="small muted">Per day</span><b>{formatShort(state.daily_limit)} USDC</b></div>
          <div><span className="small muted">Who you pay</span><b>{state.restrict ? `${state.recipients.length} ${state.recipients.length === 1 ? "person" : "people"}` : "Anyone"}</b></div>
          <div><span className="small muted">Wait to loosen</span><b>{delayText(Number(state.delay_secs))}</b></div>
        </Link>

        <div className="row sp">
          <h2 className="h-sub">Recent</h2>
          <Link to="/app/activity"><b>See all</b></Link>
        </div>
        <section className="card list">
          {history.isPending && <div className="pad"><Spinner label="Reading from Stellar…" /></div>}
          {history.isError && <div className="pad row sp"><span>Couldn't load your activity.</span><button type="button" className="btn sm" onClick={() => void history.refetch()}>Try again</button></div>}
          {history.data?.rows.length === 0 && (
            <div className="empty"><Guard mood="idle" width={64} /><span>Nothing yet. Add some USDC to get going.</span></div>
          )}
          {history.data && history.data.rows.length > 0 && <HistoryList rows={history.data.rows.slice(0, 5)} now={today.now} groupByDay={false} />}
        </section>
      </div>

      {open && (
        <Sheet label="Add USDC" onClose={close} locked={deposit.locked}>
          <DepositFlow d={deposit} onDone={close} onClose={close} onSend={() => { close(); navigate("/app/send"); }} />
        </Sheet>
      )}
    </main>
  );
}
