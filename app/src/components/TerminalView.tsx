"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeft, Layers, Wallet, Scale, Activity } from "lucide-react";
import { quoteConditionalTrade } from "../lib/pm-amm-math";
import type { ConditionalPairView } from "../lib/types";
import { CausalTreeDiagram } from "./CausalTreeDiagram";
import { TradeTicket } from "./TradeTicket";
import { ClaimsPanel } from "./ClaimsPanel";

interface TerminalViewProps {
  pair: ConditionalPairView;
  allPairs: ConditionalPairView[];
  traderUsdc: number;
  walletMode: "connected" | "demo";
  cluster: string;
  online: boolean;
  onSelectPair: (id: number) => void;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}

export function TerminalView({
  pair,
  allPairs,
  traderUsdc,
  walletMode,
  cluster,
  online,
  onSelectPair,
  onBack,
  onRefresh,
}: TerminalViewProps) {
  const [mode, setMode] = useState<"if_then" | "parlay">("if_then");
  const [conditionYes, setConditionYes] = useState(true);
  const [targetBYes, setTargetBYes] = useState(true);
  const [stakeUsdc, setStakeUsdc] = useState(100);
  const [recentLogs, setRecentLogs] = useState<
    {
      signature: string;
      computeUnits: number;
      mode: string;
      stakeUsdc: number;
      sharesOut: number;
      refundKept: number;
    }[]
  >([]);

  const activeMarketB = conditionYes ? pair.marketBGivenA : pair.marketBGivenNotA;

  const quote = useMemo(
    () =>
      quoteConditionalTrade({
        mode,
        stakeUsdc,
        conditionYes,
        targetBYes,
        marketA: pair.marketA,
        marketBCond: activeMarketB,
      }),
    [mode, stakeUsdc, conditionYes, targetBYes, pair.marketA, activeMarketB]
  );

  const bals = pair.userBalances;
  const { impliedPB, directPB, bayesArbSpread } = pair.causality;

  return (
    <div className="space-y-5">
      {/* Breadcrumb + Quick Pair Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1117] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>All Causal Pairs</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {allPairs.map((p) => (
            <button
              key={p.pairId}
              type="button"
              onClick={() => onSelectPair(p.pairId)}
              className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors ${
                p.pairId === pair.pairId
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-[#0d1117] text-slate-400 hover:text-slate-200"
              }`}
            >
              #{p.pairId} {p.category}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Analytics + Tree Column */}
        <div className="xl:col-span-7 space-y-5">
          <CausalTreeDiagram
            pair={pair}
            conditionYes={conditionYes}
            targetBYes={targetBYes}
            mode={mode}
            quote={quote}
            onSelectBranch={(cYes, tBYes) => {
              setConditionYes(cYes);
              setTargetBYes(tBYes);
            }}
          />

          {/* Bayes Arbitrage & On-Chain pm-AMM Pools */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300">
                <Scale className="h-4 w-4 text-amber-400" />
                <span>Bayes Consistency & pm-AMM Reserve State</span>
              </div>
              {bayesArbSpread !== null && (
                <span
                  className={`rounded border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                    Math.abs(bayesArbSpread) >= 0.015
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                      : "border-slate-700 bg-slate-900 text-slate-300"
                  }`}
                >
                  Spot P(B) {(directPB! * 100).toFixed(1)}% vs Implied{" "}
                  {(impliedPB * 100).toFixed(1)}% (Spread{" "}
                  {bayesArbSpread >= 0 ? "+" : ""}
                  {(bayesArbSpread * 100).toFixed(2)}pp)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { label: "Market A (USDC)", snap: pair.marketA },
                { label: "Market B | A=YES (A_YES)", snap: pair.marketBGivenA },
                { label: "Market B | A=NO (A_NO)", snap: pair.marketBGivenNotA },
                ...(pair.marketBUnconditional
                  ? [
                      {
                        label: "Market B Spot (USDC)",
                        snap: pair.marketBUnconditional,
                      },
                    ]
                  : []),
              ].map(({ label, snap }) => (
                <div
                  key={snap.marketAddress}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 font-mono text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{label}</span>
                    <span className="font-bold text-emerald-300 tabular-nums">
                      {(snap.priceYes * 100).toFixed(2)}% YES
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                    <span>YES Res: {snap.yesReserveAmount.toFixed(1)}</span>
                    <span>NO Res: {snap.noReserveAmount.toFixed(1)}</span>
                    <span>Col: ${snap.collateralAmount.toFixed(0)}</span>
                  </div>
                  <div className="mt-1.5 truncate text-[10px] text-slate-600">
                    Pool: {snap.poolAddress}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Wallet Positions */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300">
                <Wallet className="h-4 w-4 text-emerald-400" />
                <span>Your On-Chain Conditional Token Balances</span>
              </div>
              <span className="font-mono text-xs text-slate-500">
                Pair #{pair.pairId}
              </span>
            </div>

            {bals && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 font-mono text-xs">
                {[
                  {
                    name: "A_YES (Active Branch)",
                    val: bals.aYes,
                    hint: "Pays $1 if A=YES",
                    tone: "text-emerald-300",
                  },
                  {
                    name: "A_NO (Auto-Refund Leg)",
                    val: bals.aNo,
                    hint: "Pays $1 if A=NO",
                    tone: "text-sky-300",
                  },
                  {
                    name: "B_YES | A=YES",
                    val: bals.bGivenAYes,
                    hint: "Pays $1 if A✓ & B✓",
                    tone: "text-white",
                  },
                  {
                    name: "B_NO | A=YES",
                    val: bals.bGivenANo,
                    hint: "Pays $1 if A✓ & B✗",
                    tone: "text-slate-300",
                  },
                  {
                    name: "B_YES | A=NO",
                    val: bals.bGivenNotAYes,
                    hint: "Pays $1 if A✗ & B✓",
                    tone: "text-white",
                  },
                  {
                    name: "B_NO | A=NO",
                    val: bals.bGivenNotANo,
                    hint: "Pays $1 if A✗ & B✗",
                    tone: "text-slate-300",
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5"
                  >
                    <div className="text-[10px] text-slate-400">{item.name}</div>
                    <div
                      className={`mt-1 text-base font-bold tabular-nums ${
                        item.val > 0 ? item.tone : "text-slate-600"
                      }`}
                    >
                      {item.val.toFixed(2)}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      {item.hint}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Trade Ticket Column */}
        <div className="xl:col-span-5 space-y-5">
          <TradeTicket
            pair={pair}
            mode={mode}
            conditionYes={conditionYes}
            targetBYes={targetBYes}
            stakeUsdc={stakeUsdc}
            quote={quote}
            traderUsdc={traderUsdc}
            walletMode={walletMode}
            cluster={cluster}
            online={online}
            onChangeMode={setMode}
            onChangeCondition={setConditionYes}
            onChangeTarget={setTargetBYes}
            onChangeStake={setStakeUsdc}
            onTradeSuccess={async (info) => {
              setRecentLogs((prev) => [info, ...prev].slice(0, 6));
              await onRefresh();
            }}
          />

          <ClaimsPanel pair={pair} walletMode={walletMode} onRefresh={onRefresh} />

          {/* Recent Executions */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-4">
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
              <span className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                Session CPI Execution Log
              </span>
              <span className="flex items-center gap-1 text-[11px] text-slate-500">
                <Layers className="h-3 w-3" />
                Pair Vol: ${(pair.totalProtectedVolume + pair.totalParlayVolume).toFixed(0)}
              </span>
            </div>

            {recentLogs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                Execute an IF → THEN or Parlay trade above to stream real Solana transaction signatures & Compute Units here.
              </div>
            ) : (
              <div className="space-y-2 font-mono text-xs">
                {recentLogs.map((log) => (
                  <div
                    key={log.signature}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={
                          log.mode === "if_then"
                            ? "text-emerald-300 font-semibold"
                            : "text-amber-300 font-semibold"
                        }
                      >
                        {log.mode === "if_then" ? "IF → THEN" : "PARLAY A∧B"} ($
                        {log.stakeUsdc})
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {log.computeUnits.toLocaleString()} CUs
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>+{log.sharesOut.toFixed(2)} shares</span>
                      {log.refundKept > 0 && (
                        <span className="text-sky-300">
                          +{log.refundKept.toFixed(2)} Auto-Refund
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[10px] text-slate-500">
                      {log.signature}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
