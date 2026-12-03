"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, Trophy, Wallet } from "lucide-react";
import {
  buildClaimActions,
  buildTradeInstructions,
  getPairUsdcBalance,
} from "../lib/sequitur-tx";
import { describeTxError, useWalletTx } from "../hooks/useWalletTx";

type Scenario = "auto_refund" | "win_both";
type Step = "idle" | "ready" | "traded" | "resolved" | "claimed";

interface LogLine {
  title: string;
  detail: string;
  signature?: string;
}

const STAKE = 100;

/**
 * Judge walkthrough with the judge's own wallet:
 * 1. server spawns a short-expiry pair and funds the wallet,
 * 2. wallet signs a $100 protected IF A=YES → THEN B=YES trade,
 * 3. server resolves the condition once the trading window closes,
 * 4. wallet signs the refund / win claim.
 */
export function WalletSandboxFlow({ onRefresh }: { onRefresh: () => Promise<void> }) {
  const wallet = useWalletTx();
  const [step, setStep] = useState<Step>("idle");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pairId, setPairId] = useState<number | null>(null);
  const [closesAt, setClosesAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [usdcBefore, setUsdcBefore] = useState<number | null>(null);
  const [usdcAfter, setUsdcAfter] = useState<number | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);

  useEffect(() => {
    if (!closesAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [closesAt]);

  const secondsLeft = closesAt ? Math.max(0, Math.ceil((closesAt - now) / 1000)) : 0;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(describeTxError(err));
    } finally {
      setBusy(null);
    }
  };

  const setup = () =>
    run("setup", async () => {
      if (!wallet.publicKey) throw new Error("Connect a wallet first");
      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setup", wallet: wallet.publicKey.toBase58() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sandbox setup failed");
      setPairId(data.pairId);
      setClosesAt(Date.now() + (data.expiry - data.chainNow) * 1000);
      setScenario(null);
      setUsdcAfter(null);
      setLog([
        {
          title: `1. Sandbox pair #${data.pairId} created`,
          detail: `Trading closes in ${data.windowSeconds}s. Your wallet was funded with $${data.fundedUsdc} test USDC and SOL for fees.`,
          signature: data.signature,
        },
      ]);
      setStep("ready");
      await onRefresh();
    });

  const trade = () =>
    run("trade", async () => {
      if (!wallet.publicKey || pairId === null) return;
      const before = await getPairUsdcBalance(wallet.connection, wallet.publicKey, pairId);
      const ixs = await buildTradeInstructions(wallet.connection, wallet.publicKey, {
        pairId,
        mode: "if_then",
        amountUsdc: STAKE,
        conditionYes: true,
        targetBYes: true,
      });
      const { signature, computeUnits } = await wallet.send(ixs);
      setUsdcBefore(before);
      setLog((l) => [
        ...l,
        {
          title: `2. You signed a $${STAKE} IF A=YES → THEN B=YES trade`,
          detail: `One atomic transaction (${computeUnits.toLocaleString()} CUs). Your wallet now holds ${STAKE} A_NO refund tokens plus B|A shares.`,
          signature,
        },
      ]);
      setStep("traded");
      await onRefresh();
    });

  const resolve = (s: Scenario) =>
    run(`resolve-${s}`, async () => {
      setScenario(s);
      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resolve", pairId, scenario: s }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Resolution failed");
      setLog((l) => [
        ...l,
        {
          title:
            s === "auto_refund" ? "3. Condition A resolved NO" : "3. A resolved YES and B | A resolved YES",
          detail:
            s === "auto_refund"
              ? "The condition failed, so your A_NO protection tokens now redeem 1:1 for USDC."
              : "Both legs hit, so your B|A shares are winners.",
          signature: data.signatures?.[0],
        },
      ]);
      setStep("resolved");
      await onRefresh();
    });

  const claim = () =>
    run("claim", async () => {
      if (!wallet.publicKey || pairId === null) return;
      const actions = await buildClaimActions(wallet.connection, wallet.publicKey, pairId);
      if (actions.length === 0) throw new Error("Nothing to claim for this wallet on this pair");
      const action = actions[0];
      const { signature } = await wallet.send(action.instructions);
      const after = await getPairUsdcBalance(wallet.connection, wallet.publicKey, pairId);
      setUsdcAfter(after);
      setLog((l) => [
        ...l,
        { title: `4. You signed: ${action.label}`, detail: action.detail, signature },
      ]);
      setStep("claimed");
      await onRefresh();
    });

  const returned = usdcBefore !== null && usdcAfter !== null ? usdcAfter - (usdcBefore - STAKE) : null;
  const windowOpen = secondsLeft > 0;

  const button =
    "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-40";

  return (
    <div className="rounded-xl border border-emerald-500/40 bg-[#0b1312] p-6 space-y-5">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-300">
          <Wallet className="h-3.5 w-3.5" /> With your own wallet
        </div>
        <h2 className="mt-2.5 text-xl font-bold text-white">
          Trade, settle and claim with your connected wallet
        </h2>
        <p className="mt-1 text-sm text-slate-400 max-w-3xl">
          You sign the trade and the claim. The server only creates the short-lived sandbox pair
          and resolves it when trading closes, the same job an oracle does in production.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <button
          type="button"
          className={`${button} bg-slate-200 hover:bg-white`}
          disabled={busy !== null}
          onClick={setup}
        >
          {busy === "setup" && <Loader2 className="h-4 w-4 animate-spin" />}
          {step === "idle" ? "1. Create pair + fund wallet" : "1. Start over"}
        </button>
        <button
          type="button"
          className={`${button} bg-emerald-500 hover:bg-emerald-400`}
          disabled={busy !== null || step !== "ready" || !windowOpen}
          onClick={trade}
        >
          {busy === "trade" && <Loader2 className="h-4 w-4 animate-spin" />}
          {busy === "trade"
            ? "Approve in wallet..."
            : step === "ready" && !windowOpen
            ? "Window closed: start over"
            : `2. Sign $${STAKE} IF → THEN`}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={`${button} bg-sky-400 hover:bg-sky-300 px-2`}
            disabled={busy !== null || step !== "traded"}
            onClick={() => resolve("auto_refund")}
            title="Resolve Condition A = NO"
          >
            {busy === "resolve-auto_refund" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            3. A = NO
          </button>
          <button
            type="button"
            className={`${button} bg-amber-400 hover:bg-amber-300 px-2`}
            disabled={busy !== null || step !== "traded"}
            onClick={() => resolve("win_both")}
            title="Resolve A = YES and B | A = YES"
          >
            {busy === "resolve-win_both" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trophy className="h-4 w-4" />
            )}
            3. Both YES
          </button>
        </div>
        <button
          type="button"
          className={`${button} bg-emerald-300 hover:bg-emerald-200`}
          disabled={busy !== null || step !== "resolved"}
          onClick={claim}
        >
          {busy === "claim" && <Loader2 className="h-4 w-4 animate-spin" />}
          {busy === "claim"
            ? "Approve in wallet..."
            : scenario === "win_both"
            ? "4. Sign win claim"
            : "4. Sign refund claim"}
        </button>
      </div>

      {closesAt && step !== "claimed" && (
        <div className="font-mono text-xs text-slate-400">
          {windowOpen
            ? `Trading window closes in ${secondsLeft}s.`
            : busy?.startsWith("resolve")
            ? "Resolving on-chain..."
            : "Trading window closed; the condition can now be resolved."}
          {busy?.startsWith("resolve") && windowOpen &&
            " Resolution waits for the window to close."}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {returned !== null && (
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
          <div className="text-sm text-white">
            {scenario === "auto_refund"
              ? `Refunded $${returned.toFixed(2)} of your $${STAKE} stake to your wallet.`
              : `Paid $${returned.toFixed(2)} USDC on a $${STAKE} stake to your wallet.`}
            <span className="ml-2 font-mono text-xs text-emerald-300/80">
              Wallet USDC: ${usdcBefore!.toFixed(2)} → ${usdcAfter!.toFixed(2)}
            </span>
          </div>
        </div>
      )}

      {log.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {log.map((line) => (
            <div
              key={line.title}
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-1.5"
            >
              <div className="text-xs font-bold text-emerald-300">{line.title}</div>
              <div className="text-xs text-slate-300">{line.detail}</div>
              {line.signature && (
                <div className="font-mono text-[10px] text-slate-500 truncate">
                  Tx: {line.signature}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
