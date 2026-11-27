// Getting USDC into the vault. The vault is a contract, so it needs no
// trustline; the signer does, to hold USDC before moving it in.

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { NETWORK } from "../config/network";
import { keys, useSigner } from "../hooks/queries";
import { useTx } from "../hooks/useTx";
import { formatUsdc, parseErrorText, parseUsdc, toInput, usdc } from "../lib/amount";
import { addressVal, i128Val, tokenCall } from "../lib/chain";
import { fundWithFriendbot, getTestUsdcOps } from "../lib/classic";
import { Icon } from "./Icon";
import { TxProgress } from "./TxProgress";
import { CopyButton, Field, Notice, Spinner } from "./ui";

export function FundPanel({ owner, vault, onFunded }: { owner: string; vault: string; onFunded?: () => void }) {
  const signer = useSigner(owner);
  const queryClient = useQueryClient();
  const buy = useTx();
  const move = useTx();
  const [friendbot, setFriendbot] = useState<"idle" | "busy" | "error">("idle");
  const [buyText, setBuyText] = useState("100");
  const [moveText, setMoveText] = useState("");

  const info = signer.data;
  const buyAmount = parseUsdc(buyText);
  const moveAmount = parseUsdc(moveText || (info ? toInput(info.usdc) : ""));
  const moveTooMuch = moveAmount.ok && info ? moveAmount.value > info.usdc : false;

  const runFriendbot = async () => {
    setFriendbot("busy");
    try {
      await fundWithFriendbot(owner);
      await queryClient.invalidateQueries({ queryKey: keys.signer(owner) });
      setFriendbot("idle");
    } catch {
      setFriendbot("error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <div className="eyebrow">Your vault's address</div>
        <div className="between" style={{ marginTop: 6, gap: 8 }}>
          <div className="full-addr" style={{ flex: "1 1 260px" }}>{vault}</div>
          <CopyButton value={vault} label="Copy vault address" />
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>
          Anyone can send Testnet USDC here. Deposits never count as spending.
        </div>
      </div>

      {signer.isPending && <Spinner label="Checking your signer account…" />}
      {signer.isError && (
        <Notice tone="bad">
          <strong>Couldn't check your signer account</strong>
          Stellar Testnet didn't answer.
          <div><button type="button" className="btn sm" onClick={() => void signer.refetch()}>Try again</button></div>
        </Notice>
      )}

      {info && !info.exists && (
        <Notice tone="warn">
          <strong>Your signer account isn't on Testnet yet</strong>
          It needs test XLM to pay network fees. Friendbot gives you 10,000 test XLM for free.
          <div>
            <button type="button" className="btn sm primary" onClick={() => void runFriendbot()} disabled={friendbot === "busy"}>
              {friendbot === "busy" ? "Asking Friendbot…" : "Fund with Friendbot"}
            </button>
          </div>
          {friendbot === "error" && <span className="field-error">Friendbot didn't answer. Try again in a moment.</span>}
        </Notice>
      )}

      {info?.exists && (
        <section className="card pad" style={{ boxShadow: "3px 3px 0 var(--ink)", display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="between">
            <h3 className="h2">1. Get test USDC</h3>
            <span className="mono small">You hold {formatUsdc(info.usdc)} USDC</span>
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            Buys Testnet USDC with your test XLM on the Testnet exchange{info.trustline ? "" : ", and adds a USDC trustline to your signer so it can hold USDC"}. No real money is involved.
          </p>
          {buy.view.step ? (
            <TxProgress view={buy.view} successText="Test USDC is in your signer account" onDone={buy.reset} />
          ) : (
            <div className="row" style={{ gap: 12, alignItems: "flex-end" }}>
              <div style={{ flex: "1 1 180px" }}>
                <Field label="Amount" htmlFor="buy-amount" error={!buyAmount.ok && buyText ? parseErrorText(buyAmount.reason) : null}>
                  <div className="input-wrap">
                    <input id="buy-amount" className="input" inputMode="decimal" value={buyText} onChange={(e) => setBuyText(e.target.value)} aria-invalid={!buyAmount.ok} />
                    <span className="unit">USDC</span>
                  </div>
                </Field>
              </div>
              <button
                type="button"
                className="btn"
                disabled={!buyAmount.ok || (buyAmount.ok && buyAmount.value > usdc(1000))}
                onClick={() => buyAmount.ok && void buy.run(getTestUsdcOps(owner, buyAmount.value, !info.trustline))}
              >
                Get test USDC
              </button>
            </div>
          )}
          <div className="small muted">
            Or use <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">Circle's faucet</a> (choose Stellar Testnet) or{" "}
            <a href={`https://lab.stellar.org/account/fund?$=network$id=testnet`} target="_blank" rel="noreferrer">Stellar Lab</a>, which can send USDC straight to the vault address above.
          </div>
        </section>
      )}

      {info?.exists && info.usdc > 0n && (
        <section className="card hl pad" style={{ boxShadow: "3px 3px 0 var(--ink)", display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 className="h2">2. Move USDC into your vault</h3>
          {move.view.step ? (
            <TxProgress
              view={move.view}
              successText="USDC is in your vault"
              onDone={() => {
                move.reset();
                setMoveText("");
                onFunded?.();
              }}
              doneLabel={onFunded ? "Continue" : "Done"}
            />
          ) : (
            <div className="row" style={{ gap: 12, alignItems: "flex-end" }}>
              <div style={{ flex: "1 1 180px" }}>
                <Field
                  label="Amount"
                  htmlFor="move-amount"
                  error={moveTooMuch ? `You hold ${formatUsdc(info.usdc)} USDC.` : moveText && !moveAmount.ok ? parseErrorText(moveAmount.reason) : null}
                >
                  <div className="input-wrap">
                    <input
                      id="move-amount"
                      className="input"
                      inputMode="decimal"
                      value={moveText || toInput(info.usdc)}
                      onChange={(e) => setMoveText(e.target.value)}
                      aria-invalid={moveTooMuch || !moveAmount.ok}
                    />
                    <span className="unit">USDC</span>
                  </div>
                </Field>
              </div>
              <button
                type="button"
                className="btn primary"
                disabled={!moveAmount.ok || moveTooMuch}
                onClick={() =>
                  moveAmount.ok &&
                  void move.run(tokenCall("transfer", [addressVal(owner), addressVal(vault), i128Val(moveAmount.value)]))
                }
              >
                Move into vault <Icon name="arrow" />
              </button>
            </div>
          )}
        </section>
      )}

      <div className="small muted mono">USDC contract {NETWORK.usdc}</div>
    </div>
  );
}
