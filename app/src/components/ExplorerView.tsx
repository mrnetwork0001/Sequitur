"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpRight, Sparkles, GitBranch, Scale } from "lucide-react";
import type { ConditionalPairView } from "../lib/types";

interface ExplorerViewProps {
  pairs: ConditionalPairView[];
  onSelectPair: (pairId: number) => void;
  onOpenSandbox: () => void;
  onOpenCreate: () => void;
}

export function ExplorerView({
  pairs,
  onSelectPair,
  onOpenSandbox,
  onOpenCreate,
}: ExplorerViewProps) {
  const [category, setCategory] = useState<string>("All");
  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    pairs.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [pairs]);

  const filteredPairs = useMemo(
    () =>
      category === "All"
        ? pairs
        : pairs.filter((p) => p.category.toLowerCase() === category.toLowerCase()),
    [pairs, category]
  );

  const stats = useMemo(() => {
    const totalLiquidity = pairs.reduce(
      (acc, p) =>
        acc +
        p.marketA.collateralAmount +
        p.marketBGivenA.collateralAmount +
        (p.marketBUnconditional?.collateralAmount ?? 0),
      0
    );
    const totalVolume = pairs.reduce(
      (acc, p) => acc + p.totalProtectedVolume + p.totalParlayVolume,
      0
    );
    const avgLift =
      pairs.length > 0
        ? pairs.reduce((acc, p) => acc + Math.abs(p.causality.causalLift), 0) /
          pairs.length
        : 0;
    return {
      count: pairs.length,
      totalLiquidity,
      totalVolume,
      avgLift,
    };
  }, [pairs]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-xl border border-slate-800/90 bg-gradient-to-br from-[#0d141d] via-[#0b1017] to-[#081210] p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-medium text-emerald-300">
              <span>A ⊢ B</span>
              <span className="text-emerald-600">•</span>
              <span>Built on $PREDICT Gaussian pm-AMM</span>
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Trade Conditional Causality.{" "}
              <span className="text-emerald-400">Get 100% Auto-Refunded</span>{" "}
              When Catalysts Fail.
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Every Sequitur pair splits USDC across parallel worlds (<code className="font-mono text-emerald-300">A_YES</code> /{" "}
              <code className="font-mono text-sky-300">A_NO</code>) to power protected{" "}
              <span className="font-semibold text-white">IF A → THEN B</span> bets, correlated{" "}
              <span className="font-semibold text-white">A ∧ B</span> parlays, and live{" "}
              <span className="font-semibold text-white">Causal Lift Δ</span> discovery.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenSandbox}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              <span>Run Live 7s Auto-Refund Demo</span>
            </button>
            <button
              type="button"
              onClick={onOpenCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-white transition-colors"
            >
              <GitBranch className="h-4 w-4" />
              <span>Launch Causal Pair</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Active Causal Pairs",
            value: String(stats.count),
            sub: `${stats.count * 3}+ linked pm-AMM pools`,
          },
          {
            label: "Pool Collateral (TVL)",
            value: `$${stats.totalLiquidity.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
            sub: "2x LP efficiency on A_YES + A_NO",
          },
          {
            label: "Conditional Volume",
            value: `$${stats.totalVolume.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
            sub: "Atomic single-tx CPI trades",
          },
          {
            label: "Mean |Causal Lift Δ|",
            value: `${(stats.avgLift * 100).toFixed(1)} pp`,
            sub: "|P(B|A) − P(B|¬A)| across pairs",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-4"
          >
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              {kpi.label}
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold text-white tabular-nums">
              {kpi.value}
            </div>
            <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                category === cat
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-[#0d1117] text-slate-400 hover:text-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="text-xs font-mono text-slate-500">
          Showing {filteredPairs.length} conditional pairs on Solana
        </div>
      </div>

      {/* Pairs Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filteredPairs.map((pair) => {
          const {
            pA,
            pBGivenA,
            pBGivenNotA,
            causalLift,
            impliedPB,
            directPB,
            bayesArbSpread,
          } = pair.causality;
          const liftPos = causalLift >= 0;
          const arbDetected =
            bayesArbSpread !== null && Math.abs(bayesArbSpread) >= 0.015;

          return (
            <div
              key={pair.pairId}
              onClick={() => onSelectPair(pair.pairId)}
              className="group cursor-pointer rounded-xl border border-slate-800/90 bg-[#0d1117] p-5 transition-all hover:border-emerald-500/50 hover:bg-[#101620]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                    #{pair.pairId} • {pair.category}
                  </span>
                  {pair.marketA.resolved && (
                    <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-300">
                      Settled ({pair.marketA.winningOutcome ? "A=YES" : "A=NO"})
                    </span>
                  )}
                  {arbDetected && bayesArbSpread !== null && (
                    <span className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-300">
                      <Scale className="h-3 w-3" />
                      Bayes Arb {bayesArbSpread > 0 ? "+" : ""}
                      {(bayesArbSpread * 100).toFixed(1)}pp
                    </span>
                  )}
                </div>

                <span
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                    liftPos
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  Δ {liftPos ? "+" : ""}
                  {(causalLift * 100).toFixed(1)} pp
                </span>
              </div>

              {/* IF A -> THEN B Headline */}
              <div className="mt-3.5 space-y-1.5">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[11px] font-bold text-slate-400">
                    IF
                  </span>
                  <span className="text-sm font-semibold text-slate-200">
                    {pair.eventATitle}
                  </span>
                  <span className="ml-auto font-mono text-xs text-slate-400 tabular-nums">
                    P(A) = {(pA * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[11px] font-bold text-emerald-400">
                    THEN
                  </span>
                  <span className="text-base font-bold text-white">
                    {pair.eventBTitle}
                  </span>
                </div>
              </div>

              {/* Conditional Bars */}
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-800/80 bg-slate-950/60 p-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-emerald-300">P(B | A=YES)</span>
                    <span className="font-bold text-white tabular-nums">
                      {(pBGivenA * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${(pBGivenA * 100).toFixed(1)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-slate-400">P(B | A=NO)</span>
                    <span className="font-bold text-slate-200 tabular-nums">
                      {(pBGivenNotA * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-slate-400"
                      style={{ width: `${(pBGivenNotA * 100).toFixed(1)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-4 flex items-center justify-between text-xs font-mono text-slate-400">
                <div className="flex items-center gap-3">
                  <span>
                    Implied P(B):{" "}
                    <strong className="text-slate-200">
                      {(impliedPB * 100).toFixed(1)}%
                    </strong>
                  </span>
                  {directPB !== null && (
                    <span>
                      Spot P(B):{" "}
                      <strong className="text-slate-200">
                        {(directPB * 100).toFixed(1)}%
                      </strong>
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                  Open Terminal <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
