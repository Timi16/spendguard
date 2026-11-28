// Getting USDC into the vault, one step at a time. The vault is a contract, so
// it needs no trustline; the person's wallet does, to hold USDC on the way in.

import { useQueryClient } from "@tanstack/react-query";

import { keys, useSigner } from "../hooks/queries";
import type { Deposit } from "../hooks/useDeposit";
import { formatShort, formatUsdc, parseErrorText, parseUsdc, toInput, usdc } from "../lib/amount";
import { addressVal, i128Val, tokenCall } from "../lib/chain";
import { fundWithFriendbot, getTestUsdcOps } from "../lib/classic";
import { CountUp, FlowView, Track } from "./FlowView";
import { TxFlow } from "./TxFlow";
import { CopyButton } from "./ui";

const MOST = usdc(1000);

function Amount({ id, value, onChange, chips, error }: { id: string; value: string; onChange: (v: string) => void; chips: [string, string][]; error: string | null }) {
  return (
    <div>
      <label className="fld" htmlFor={id}>Amount</label>
      <div className="bigin">
        <input id={id} className="num" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={`${id}-e`} />
        <b>USDC</b>
      </div>
      <div className="chips">
        {chips.map(([label, v]) => <button key={label} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{label}</button>)}
      </div>
      <div className="err" id={`${id}-e`} role="status">{error}</div>
    </div>
  );
}

export function DepositFlow({ d, onDone, onSend, onClose }: { d: Deposit; onDone: () => void; onSend?: () => void; onClose: () => void }) {
  const queryClient = useQueryClient();
  const signer = useSigner(d.owner);
  const info = signer.data;
  const buyAmount = parseUsdc(d.buyText);
  const moveShown = d.moveText || (info ? toInput(info.usdc) : "");
  const moveAmount = parseUsdc(moveShown);

  if (d.buy.view.step) {
    const amount = buyAmount.ok ? formatShort(buyAmount.value) : "";
    return (
      <TxFlow
        tx={d.buy}
        ask={`Get ${amount} test USDC`}
        going={{ scene: "goW", title: "Getting your USDC…" }}
        onRetry={d.buy.reset}
        onClose={onClose}
        done={() => (
          <FlowView
            scene="got"
            steps={[1, 2]}
            title={`${amount} USDC in your wallet`}
            line="One more step: put it in your vault."
            actions={
              <>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    const text = d.buyText;
                    void signer.refetch().finally(() => {
                      d.buy.reset();
                      d.setMoveText(text);
                      d.setStage("move");
                    });
                  }}
                >
                  Add it to my vault
                </button>
                <button type="button" className="btn ghost" onClick={onClose}>Later</button>
              </>
            }
          />
        )}
      />
    );
  }

  if (d.move.view.step) {
    const moved = moveAmount.ok ? moveAmount.value : 0n;
    const after = d.balance > d.before ? d.balance : d.before + moved;
    return (
      <TxFlow
        tx={d.move}
        ask={`Add ${formatShort(moved)} USDC to your vault`}
        going={{ scene: "goV", title: "Moving it in…" }}
        onRetry={d.move.reset}
        onClose={onClose}
        done={(link) => (
          <FlowView
            scene="doneV"
            rain
            title={`${formatShort(moved)} USDC added`}
            line="Adding money never uses up your limits."
            actions={
              <>
                <button type="button" className="btn primary" onClick={onDone}>Done</button>
                {onSend && <button type="button" className="btn ghost" onClick={onSend}>Send USDC</button>}
                {link}
              </>
            }
          >
            <div className="kv"><div><span>In your vault</span><b><CountUp from={d.before} to={after} /></b></div></div>
          </FlowView>
        )}
      />
    );
  }

  if (d.stage === "other") {
    return (
      <FlowView
        scene="phone"
        title="Send from another wallet"
        line="Send test USDC on Stellar Testnet to your vault."
        actions={<><CopyButton value={d.vault} label="Copy vault address">Copy address</CopyButton><button type="button" className="btn ghost" onClick={() => d.setStage("auto")}>Back</button></>}
      >
        <div className="full-addr">{d.vault}</div>
      </FlowView>
    );
  }

  if (signer.isPending) return <FlowView scene="key" title="Checking your wallet…"><Track /></FlowView>;
  if (signer.isError || !info) {
    return <FlowView scene="look" title="Couldn't check your wallet" line="Stellar Testnet didn't answer." actions={<button type="button" className="btn primary" onClick={() => void signer.refetch()}>Try again</button>} />;
  }

  if (!info.exists) {
    const busy = d.friendbot === "busy";
    const fill = async () => {
      d.setFriendbot("busy");
      try {
        await fundWithFriendbot(d.owner);
        await queryClient.invalidateQueries({ queryKey: keys.signer(d.owner) });
        d.setFriendbot("idle");
      } catch {
        d.setFriendbot("error");
      }
    };
    return (
      <FlowView
        scene="gas"
        steps={[1, 3]}
        title={busy ? "Filling up…" : "First, a little fuel"}
        line={busy ? "This takes a few seconds." : "Stellar charges tiny fees in XLM. This is free test XLM."}
        actions={!busy && <button type="button" className="btn primary" onClick={() => void fill()}>Get free XLM</button>}
      >
        {busy && <Track />}
        {d.friendbot === "error" && <p className="field-error" role="alert">The XLM faucet didn't answer. Try again in a moment.</p>}
      </FlowView>
    );
  }

  const stage = d.stage === "auto" ? (info.usdc > 0n ? "move" : "get") : d.stage;

  if (stage === "get") {
    const error = d.buyText && !buyAmount.ok ? parseErrorText(buyAmount.reason) : buyAmount.ok && buyAmount.value > MOST ? "1,000 at a time." : null;
    const ready = buyAmount.ok && !error;
    return (
      <FlowView
        scene="tap"
        steps={[1, 2]}
        title="Get test USDC"
        line="Free and for testing only. You swap some test XLM for it."
        actions={
          <>
            <button type="button" className="btn primary" disabled={!ready} onClick={() => ready && void d.buy.run(getTestUsdcOps(d.owner, buyAmount.value, !info.trustline))}>
              {ready ? `Get ${formatShort(buyAmount.value)} test USDC` : "Get test USDC"}
            </button>
            {info.usdc > 0n && <button type="button" className="lnk" onClick={() => d.setStage("move")}>Use the {formatShort(info.usdc)} USDC I have</button>}
            <button type="button" className="lnk" onClick={() => d.setStage("other")}>Send from another wallet</button>
          </>
        }
      >
        <Amount id="buy-amount" value={d.buyText} onChange={d.setBuyText} chips={[["50", "50"], ["100", "100"], ["500", "500"]]} error={error} />
      </FlowView>
    );
  }

  const error = d.moveText && !moveAmount.ok ? parseErrorText(moveAmount.reason) : moveAmount.ok && moveAmount.value > info.usdc ? `You have ${formatUsdc(info.usdc)} USDC.` : null;
  const ready = moveAmount.ok && !error;
  return (
    <FlowView
      scene="vault"
      steps={[2, 2]}
      title="Add to your vault"
      line={`You have ${formatUsdc(info.usdc)} USDC in your wallet.`}
      actions={
        <>
          <button
            type="button"
            className="btn primary"
            disabled={!ready}
            onClick={() => {
              if (!ready) return;
              d.setMoveText(moveShown);
              d.setBefore(d.balance);
              void d.move.run(tokenCall("transfer", [addressVal(d.owner), addressVal(d.vault), i128Val(moveAmount.value)]));
            }}
          >
            {ready ? `Add ${formatShort(moveAmount.value)} to vault` : "Add to vault"}
          </button>
          <button type="button" className="lnk" onClick={() => d.setStage("get")}>Get more test USDC</button>
          <button type="button" className="lnk" onClick={() => d.setStage("other")}>Send from another wallet</button>
        </>
      }
    >
      <Amount id="move-amount" value={moveShown} onChange={d.setMoveText} chips={info.usdc > 1n ? [["Half", toInput(info.usdc / 2n)], ["All", toInput(info.usdc)]] : []} error={error} />
    </FlowView>
  );
}
