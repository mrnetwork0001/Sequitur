"use client";

import React from "react";
import type { ConditionalPairView, TradeQuote } from "../lib/types";

interface CausalTreeDiagramProps {
  pair: ConditionalPairView;
  conditionYes: boolean;
  targetBYes: boolean;
  mode: "if_then" | "parlay";
  quote: TradeQuote;
  onSelectBranch: (conditionYes: boolean, targetBYes: boolean) => void;
}

export function CausalTreeDiagram({
  pair,
  conditionYes,
  targetBYes,
  mode,
  quote,
  onSelectBranch,
}: CausalTreeDiagramProps) {
  const { pA, pBGivenA, pBGivenNotA, causalLift } = pair.causality;
  const liftPp = (causalLift * 100).toFixed(1);
  const liftPositive = causalLift >= 0;

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400">
            <span>Conditional Probability Tree</span>
            <span className="text-slate-600">•</span>
            <span className="text-emerald-400">3 Linked $PREDICT pm-AMM Pools</span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-slate-100">
            Click any outcome leaf to target that universe branch
          </h3>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold tabular-nums ${
            liftPositive
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
          }`}
        >
          <span>Causal Lift Δ:</span>
          <span>{liftPositive ? `+${liftPp}` : liftPp} pp</span>
        </div>
      </div>

      {/* Tree Layout */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-11 lg:items-center">
        {/* Root Node */}
        <div className="lg:col-span-3 rounded-lg border border-slate-700/80 bg-slate-900/70 p-3.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Root Split (Market A)
          </div>
          <div className="mt-1 text-sm font-medium text-white leading-snug">
            {pair.eventATitle}
          </div>
          <div className="mt-3 flex items-center justify-between text-xs font-mono">
            <span className="text-emerald-400">
              YES {(pA * 100).toFixed(1)}%
            </span>
            <span className="text-slate-400">
              NO {((1 - pA) * 100).toFixed(1)}%
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${(pA * 100).toFixed(1)}%` }}
            />
          </div>
        </div>

        {/* Branches Column */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {/* Branch A = YES */}
          <div
            className={`rounded-lg border p-3.5 transition-all ${
              conditionYes
                ? "border-emerald-500/50 bg-emerald-950/15"
                : "border-slate-800 bg-slate-900/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <button
                type="button"
                onClick={() => onSelectBranch(true, targetBYes)}
                className="flex items-center gap-2 text-left"
              >
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                    conditionYes
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  IF A = YES ({(pA * 100).toFixed(1)}%)
                </span>
                <span className="text-xs text-slate-300 font-medium">
                  Pool B | A=YES
                </span>
              </button>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                P(B|A) = {(pBGivenA * 100).toFixed(1)}%
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  bYes: true,
                  prob: pBGivenA,
                  title: "B = YES",
                },
                {
                  bYes: false,
                  prob: 1 - pBGivenA,
                  title: "B = NO",
                },
              ].map((leaf) => {
                const isTarget = conditionYes && targetBYes === leaf.bYes;
                const isRefund = !conditionYes && mode === "if_then";
                const payoff = isTarget
                  ? `+$${(quote.sharesOut - quote.stakeUsdc).toFixed(2)}`
                  : isRefund
                  ? `$${quote.refundTokensKept.toFixed(2)} Refund`
                  : "$0.00";
                return (
                  <button
                    key={String(leaf.bYes)}
                    type="button"
                    onClick={() => onSelectBranch(true, leaf.bYes)}
                    className={`rounded-lg border p-2.5 text-left transition-all ${
                      isTarget
                        ? "border-emerald-400 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.12)]"
                        : isRefund
                        ? "border-sky-500/40 bg-sky-500/10"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-semibold text-slate-200">
                        {leaf.title}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {(leaf.prob * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 truncate max-w-[120px]">
                        {pair.eventBTitle}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isTarget
                            ? "text-emerald-300"
                            : isRefund
                            ? "text-sky-300"
                            : "text-slate-500"
                        }`}
                      >
                        {payoff}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Branch A = NO */}
          <div
            className={`rounded-lg border p-3.5 transition-all ${
              !conditionYes
                ? "border-emerald-500/50 bg-emerald-950/15"
                : "border-slate-800 bg-slate-900/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <button
                type="button"
                onClick={() => onSelectBranch(false, targetBYes)}
                className="flex items-center gap-2 text-left"
              >
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                    !conditionYes
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  IF A = NO ({((1 - pA) * 100).toFixed(1)}%)
                </span>
                <span className="text-xs text-slate-300 font-medium">
                  Pool B | A=NO
                </span>
              </button>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                P(B|¬A) = {(pBGivenNotA * 100).toFixed(1)}%
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  bYes: true,
                  prob: pBGivenNotA,
                  title: "B = YES",
                },
                {
                  bYes: false,
                  prob: 1 - pBGivenNotA,
                  title: "B = NO",
                },
              ].map((leaf) => {
                const isTarget = !conditionYes && targetBYes === leaf.bYes;
                const isRefund = conditionYes && mode === "if_then";
                const payoff = isTarget
                  ? `+$${(quote.sharesOut - quote.stakeUsdc).toFixed(2)}`
                  : isRefund
                  ? `$${quote.refundTokensKept.toFixed(2)} Refund`
                  : "$0.00";
                return (
                  <button
                    key={String(leaf.bYes)}
                    type="button"
                    onClick={() => onSelectBranch(false, leaf.bYes)}
                    className={`rounded-lg border p-2.5 text-left transition-all ${
                      isTarget
                        ? "border-emerald-400 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.12)]"
                        : isRefund
                        ? "border-sky-500/40 bg-sky-500/10"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-semibold text-slate-200">
                        {leaf.title}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {(leaf.prob * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 truncate max-w-[120px]">
                        {pair.eventBTitle}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isTarget
                            ? "text-emerald-300"
                            : isRefund
                            ? "text-sky-300"
                            : "text-slate-500"
                        }`}
                      >
                        {payoff}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
