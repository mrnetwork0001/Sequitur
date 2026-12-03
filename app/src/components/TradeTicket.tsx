"use client";

import React, { useState } from "react";
import { ShieldCheck, Zap, ArrowRight, CheckCircle2, AlertCircle } from "lucide-react";
import type { ConditionalPairView, TradeQuote } from "../lib/types";
import { buildTradeInstructions } from "../lib/sequitur-tx";
import { describeTxError, useWalletTx } from "../hooks/useWalletTx";

/** Accept at most this much worse than the quoted shares before the program reverts. */
const SLIPPAGE_TOLERANCE = 0.03;

interface TradeTicketProps {
  pair: ConditionalPairView;
  mode: "if_then" | "parlay";
  conditionYes: boolean;
  targetBYes: boolean;
  stakeUsdc: number;
  quote: TradeQuote;
  traderUsdc: number;
  walletMode: "connected" | "demo";
  cluster: string;
  online: boolean;
  onChangeMode: (m: "if_then" | "parlay") => void;
  onChangeCondition: (v: boolean) => void;
  onChangeTarget: (v: boolean) => void;
  onChangeStake: (v: number) => void;
  onTradeSuccess: (info: {
    signature: string;
    computeUnits: number;
    mode: "if_then" | "parlay";
    stakeUsdc: number;
    sharesOut: number;
    refundKept: number;
  }) => void;
}

export function TradeTicket({
  pair,
  mode,
  conditionYes,
  targetBYes,
  stakeUsdc,
  quote,
  traderUsdc,
  walletMode,
  cluster,
  online,
  onChangeMode,
  onChangeCondition,
  onChangeTarget,
  onChangeStake,
  onTradeSuccess,
}: TradeTicketProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<{
    signature: string;
    computeUnits: number;
  } | null>(null);

  const wallet = useWalletTx();
  const useConnectedWallet = wallet.connected && walletMode === "connected";

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const params = {
        pairId: pair.pairId,
        mode,
        amountUsdc: stakeUsdc,
        conditionYes,
        targetBYes,
        minSharesOut: quote.sharesOut * (1 - SLIPPAGE_TOLERANCE),
      };
      let data: { signature: string; computeUnits: number };
      if (useConnectedWallet && wallet.publicKey) {
        // The user's own wallet signs: instructions are built here in the browser.
        const ixs = await buildTradeInstructions(wallet.connection, wallet.publicKey, params);
        data = await wallet.send(ixs);
      } else {
        // No wallet connected: the server-held demo wallet signs instead.
        const res = await fetch("/api/trade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body.error || "Trade failed");
        }
        data = body;
      }
      setLastTx({
        signature: data.signature,
        computeUnits: data.computeUnits || 0,
      });
      onTradeSuccess({
        signature: data.signature,
        computeUnits: data.computeUnits || 0,
        mode,
        stakeUsdc,
        sharesOut: quote.sharesOut,
        refundKept: quote.refundTokensKept,
      });
    } catch (err) {
      setError(describeTxError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-5 flex flex-col gap-4">
      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => onChangeMode("if_then")}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-all ${
            mode === "if_then"
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>IF → THEN (Auto-Refund)</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeMode("parlay")}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-all ${
            mode === "parlay"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Zap className="h-3.5 w-3.5" />
          <span>Correlated Parlay (A ∧ B)</span>
        </button>
      </div>

      {/* Plain English Thesis Pill */}
      <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs leading-relaxed text-slate-300">
        {mode === "if_then" ? (
          <>
            <span className="font-mono font-bold text-emerald-400">
              IF [{pair.eventATitle}] = {conditionYes ? "YES" : "NO"}
            </span>
            <span className="mx-1.5 text-slate-500">→</span>
            <span className="font-mono font-bold text-white">
              THEN [{pair.eventBTitle}] = {targetBYes ? "YES" : "NO"}
            </span>
            <div className="mt-1.5 text-[11px] text-sky-300">
              If Condition A resolves {conditionYes ? "NO" : "YES"}, your{" "}
              <span className="font-mono font-semibold">
                {stakeUsdc.toFixed(2)} {conditionYes ? "A_NO" : "A_YES"}
              </span>{" "}
              tokens redeem 1:1 for <span className="font-semibold">100% USDC refund</span>.
            </div>
          </>
        ) : (
          <>
            <span className="font-mono font-bold text-amber-300">
              JOINT PARLAY: [{pair.eventATitle} = {conditionYes ? "YES" : "NO"}] ∧ [
              {pair.eventBTitle} = {targetBYes ? "YES" : "NO"}]
            </span>
            <div className="mt-1.5 text-[11px] text-slate-400">
              Both A and B legs compound atomically via pm-AMM at true joint probability{" "}
              <span className="font-mono text-amber-300">
                {(quote.jointProbability * 100).toFixed(1)}%
              </span>
              .
            </div>
          </>
        )}
      </div>

      {/* Condition & Target Selectors */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
            Condition (Event A)
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeCondition(true)}
              className={`rounded-md border py-1.5 font-mono text-xs font-semibold ${
                conditionYes
                  ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                  : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
              }`}
            >
              A = YES
            </button>
            <button
              type="button"
              onClick={() => onChangeCondition(false)}
              className={`rounded-md border py-1.5 font-mono text-xs font-semibold ${
                !conditionYes
                  ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                  : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
              }`}
            >
              A = NO
            </button>
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
            Target (Event B)
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onChangeTarget(true)}
              className={`rounded-md border py-1.5 font-mono text-xs font-semibold ${
                targetBYes
                  ? "border-sky-500 bg-sky-500/20 text-sky-300"
                  : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
              }`}
            >
              B = YES
            </button>
            <button
              type="button"
              onClick={() => onChangeTarget(false)}
              className={`rounded-md border py-1.5 font-mono text-xs font-semibold ${
                !targetBYes
                  ? "border-sky-500 bg-sky-500/20 text-sky-300"
                  : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
              }`}
            >
              B = NO
            </button>
          </div>
        </div>
      </div>

      {/* Stake Input */}
      <div>
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1.5">
          <span className="uppercase tracking-wider">Collateral Stake (USDC)</span>
          <span>Available: ${traderUsdc.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
        </div>
        <div className="relative">
          <input
            type="number"
            min={1}
            max={5000}
            value={stakeUsdc}
            onChange={(e) => onChangeStake(Math.max(1, Number(e.target.value) || 0))}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-base font-semibold text-white outline-none focus:border-emerald-500 tabular-nums"
          />
          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-400">
            USDC
          </span>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {[25, 100, 250, 500].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeStake(preset)}
              className={`rounded border py-1 font-mono text-xs transition-colors ${
                stakeUsdc === preset
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
              }`}
            >
              ${preset}
            </button>
          ))}
        </div>
      </div>

      {/* Live Quote Summary */}
      <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-3 space-y-2 text-xs font-mono">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Conditional Shares Out</span>
          <span className="font-semibold text-white tabular-nums">
            {quote.sharesOut.toFixed(2)} ({targetBYes ? "B_YES" : "B_NO"}|{conditionYes ? "A" : "¬A"})
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Effective Entry / Multiplier</span>
          <span className="font-semibold text-emerald-300 tabular-nums">
            ${quote.effectiveEntryPrice.toFixed(3)} ({quote.impliedMultiplier.toFixed(2)}x)
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Auto-Refund Receipt Kept</span>
          <span
            className={`font-semibold tabular-nums ${
              quote.refundTokensKept > 0 ? "text-sky-300" : "text-slate-500"
            }`}
          >
            {quote.refundTokensKept > 0
              ? `${quote.refundTokensKept.toFixed(2)} ${conditionYes ? "A_NO" : "A_YES"} (100%)`
              : "0.00 (Parlay Mode)"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Post-Trade P(B | {conditionYes ? "A" : "¬A"})</span>
          <span className="text-slate-200 tabular-nums">
            {(quote.postTradeProbB * 100).toFixed(2)}%
          </span>
        </div>
      </div>

      {/* 4-Quadrant Outcome Matrix */}
      <div>
        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
          4-Universe Payoff Matrix
        </div>
        <div className="overflow-hidden rounded-lg border border-slate-800 text-xs font-mono">
          <div className="grid grid-cols-12 bg-slate-900/90 px-2.5 py-1.5 text-[10px] uppercase text-slate-400">
            <div className="col-span-5">World State</div>
            <div className="col-span-3 text-right">Payout</div>
            <div className="col-span-4 text-right">Net ROI</div>
          </div>
          {quote.quadrants.map((q) => (
            <div
              key={q.label}
              className="grid grid-cols-12 items-center border-t border-slate-800/80 px-2.5 py-1.5 tabular-nums"
            >
              <div className="col-span-5 text-slate-200">{q.label}</div>
              <div className="col-span-3 text-right text-slate-200">
                ${q.payoutUsdc.toFixed(2)}
              </div>
              <div
                className={`col-span-4 text-right font-semibold ${
                  q.status === "WIN"
                    ? "text-emerald-400"
                    : q.status === "REFUND"
                    ? "text-sky-400"
                    : "text-rose-400"
                }`}
              >
                {q.status === "REFUND"
                  ? "0% (Refund)"
                  : `${q.roiPct >= 0 ? "+" : ""}${q.roiPct.toFixed(1)}%`}
              </div>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {lastTx && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs font-mono text-emerald-200 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Confirmed on Solana {cluster} ({lastTx.computeUnits.toLocaleString()} CUs)
            </span>
          </div>
          <div className="truncate text-[11px] text-emerald-300/80">
            Sig: {lastTx.signature}
          </div>
        </div>
      )}

      <div className="text-center font-mono text-[10px] text-slate-500">
        {useConnectedWallet
          ? "Signed by your connected wallet"
          : "No wallet connected: signed by the server demo wallet"}
      </div>

      <button
        type="button"
        disabled={submitting || !online || stakeUsdc <= 0 || stakeUsdc > traderUsdc}
        onClick={handleSubmit}
        className={`flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm font-semibold transition-all disabled:opacity-50 ${
          mode === "if_then"
            ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            : "bg-amber-400 text-slate-950 hover:bg-amber-300"
        }`}
      >
        <span>
          {submitting
            ? useConnectedWallet
              ? "Approve in wallet..."
              : "Executing Atomic CPI Tx..."
            : stakeUsdc > traderUsdc
            ? "Insufficient USDC (use +$5k faucet)"
            : mode === "if_then"
            ? `Execute Protected IF → THEN ($${stakeUsdc})`
            : `Execute Correlated Parlay ($${stakeUsdc})`}
        </span>
        <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}
