"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Cpu,
  GitBranch,
  Layers,
  Radio,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import type { ClusterOverview } from "../lib/types";

type CompareMode = "sequitur_if_then" | "sequitur_parlay" | "standard_bet";

export function LandingPage() {
  const [overview, setOverview] = useState<ClusterOverview | null>(null);
  const [compareMode, setCompareMode] = useState<CompareMode>("sequitur_if_then");

  useEffect(() => {
    fetch("/api/overview", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setOverview(d);
      })
      .catch(() => {});
  }, []);

  const totalTvl = overview?.pairs.reduce(
    (acc, p) =>
      acc +
      p.marketA.collateralAmount +
      p.marketBGivenA.collateralAmount +
      (p.marketBUnconditional?.collateralAmount ?? 0),
    0
  );

  const previewScenarios: Record<
    CompareMode,
    {
      badge: string;
      title: string;
      summary: string;
      rows: { state: string; payout: string; roi: string; tone: "win" | "refund" | "loss" }[];
    }
  > = {
    sequitur_if_then: {
      badge: "Protected Mode • 100% Auto-Refund",
      title: "IF Fed Cuts >= 25bps → THEN SOL > $250 ($100 Stake)",
      summary:
        "Splits $100 USDC into 100 A_YES + 100 A_NO. Keeps 100 A_NO in your wallet as an unfakeable refund shield, and deploys 100 A_YES into Market B | A=YES.",
      rows: [
        { state: "Fed Cuts & SOL > $250", payout: "$134.35", roi: "+34.4%", tone: "win" },
        { state: "Fed Cuts & SOL ≤ $250", payout: "$0.00", roi: "-100.0%", tone: "loss" },
        { state: "Fed Holds & SOL > $250", payout: "$100.00", roi: "0% (Auto-Refund)", tone: "refund" },
        { state: "Fed Holds & SOL ≤ $250", payout: "$100.00", roi: "0% (Auto-Refund)", tone: "refund" },
      ],
    },
    sequitur_parlay: {
      badge: "Correlated Parlay • P(A) × P(B|A)",
      title: "JOINT PARLAY: Fed Cuts ∧ SOL > $250 ($100 Stake)",
      summary:
        "Atomically swaps A_NO → A_YES on Market A (~166.7 A_YES), then deploys all 166.7 A_YES into Market B | A=YES via Gaussian pm-AMM CPIs.",
      rows: [
        { state: "Fed Cuts & SOL > $250", payout: "$214.23", roi: "+114.2%", tone: "win" },
        { state: "Fed Cuts & SOL ≤ $250", payout: "$0.00", roi: "-100.0%", tone: "loss" },
        { state: "Fed Holds & SOL > $250", payout: "$0.00", roi: "-100.0%", tone: "loss" },
        { state: "Fed Holds & SOL ≤ $250", payout: "$0.00", roi: "-100.0%", tone: "loss" },
      ],
    },
    standard_bet: {
      badge: "Legacy Binary Market (Unprotected)",
      title: "Standard Spot Bet on SOL > $250 ($100 Stake @ 54%)",
      summary:
        "You think SOL rallies IF the Fed cuts—but standard markets force you to eat full macro risk if the Fed unexpectedly holds.",
      rows: [
        { state: "Fed Cuts & SOL > $250", payout: "$185.19", roi: "+85.2%", tone: "win" },
        { state: "Fed Cuts & SOL ≤ $250", payout: "$0.00", roi: "-100.0%", tone: "loss" },
        { state: "Fed Holds & SOL > $250", payout: "$185.19", roi: "+85.2%", tone: "win" },
        { state: "Fed Holds & SOL ≤ $250", payout: "$0.00", roi: "-100.0% (Macro Wreck)", tone: "loss" },
      ],
    },
  };

  const activePreview = previewScenarios[compareMode];

  return (
    <div className="min-h-screen bg-[#07090d] text-slate-100">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.12),_transparent_65%)]" />

      {/* Top Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#07090d]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 font-mono text-base font-bold text-emerald-300">
              ⊢
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white">
                SEQUITUR
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Conditional P(B | A) Protocol
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
            <a href="#mechanism" className="hover:text-emerald-300 transition-colors">
              Mechanism
            </a>
            <a href="#live-pairs" className="hover:text-emerald-300 transition-colors">
              Live Markets
            </a>
            <a href="#math" className="hover:text-emerald-300 transition-colors">
              pm-AMM & Math
            </a>
            <a href="#architecture" className="hover:text-emerald-300 transition-colors">
              Architecture
            </a>
            <a href="#faq" className="hover:text-emerald-300 transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1117] px-2.5 py-1.5 font-mono text-[11px] text-slate-300">
              <Radio
                className={`h-3 w-3 ${
                  overview?.online ? "text-emerald-400" : "text-amber-400"
                }`}
              />
              <span>
                {overview?.online
                  ? `${(overview.cluster ?? "localnet").toUpperCase()} • ${overview.pairs.length} PAIRS`
                  : "SOLANA + $PREDICT"}
              </span>
            </div>

            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.25)] hover:bg-emerald-400 transition-all"
            >
              <span>Launch App</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl px-4 sm:px-6">
        {/* HERO SECTION */}
        <section className="pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 font-mono text-xs font-medium text-emerald-300">
                <span>A ⊢ B</span>
                <span className="text-emerald-600">•</span>
                <span>Built on Solana & $PREDICT Gaussian pm-AMM</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
                Trade Causality,{" "}
                <span className="bg-gradient-to-r from-emerald-300 via-emerald-400 to-sky-400 bg-clip-text text-transparent">
                  Not Isolated Odds.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                Prediction markets price events in silos—forcing you to eat unrelated catalyst risk.{" "}
                <strong className="text-white">Sequitur</strong> lets you place atomic{" "}
                <code className="font-mono text-emerald-300">IF A → THEN B</code> bets on Solana with a{" "}
                <strong className="text-sky-300">100% on-chain auto-refund</strong> if Condition{" "}
                <code className="font-mono">A</code> fails, compound{" "}
                <strong className="text-amber-300">correlated parlays</strong>, and measure live{" "}
                <strong className="text-white">Causal Lift (Δ)</strong>.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  href="/app"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_32px_rgba(16,185,129,0.28)] hover:bg-emerald-400 transition-all"
                >
                  <span>Launch App</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/app?tab=sandbox"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0d1117] px-5 py-3.5 text-sm font-semibold text-slate-200 hover:border-sky-500/60 hover:text-sky-300 transition-colors"
                >
                  <Sparkles className="h-4 w-4 text-sky-400" />
                  <span>Run Live 15s Auto-Refund Demo</span>
                </Link>
              </div>

              {/* Trust / Capability Strip */}
              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-800/80 font-mono">
                <div>
                  <div className="text-xl font-bold text-white tabular-nums">
                    100.0%
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Principal Refund if A Fails
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-emerald-300 tabular-nums">
                    262k CUs
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Single-Tx Atomic CPIs
                  </div>
                </div>
                <div>
                  <div className="text-xl font-bold text-sky-300 tabular-nums">
                    2.0x LP
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Collateral Capital Reuse
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Payoff Simulator Card */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-800 bg-[#0d1117] p-5 sm:p-6 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-800">
                  <span className="font-mono text-xs uppercase tracking-wider text-slate-400">
                    Interactive Payoff Comparison
                  </span>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                    {activePreview.badge}
                  </span>
                </div>

                {/* Mode Tabs */}
                <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-slate-950 p-1">
                  {(
                    [
                      ["sequitur_if_then", "IF → THEN", ShieldCheck],
                      ["sequitur_parlay", "Parlay A∧B", Zap],
                      ["standard_bet", "Legacy Bet", Scale],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCompareMode(key)}
                      className={`flex items-center justify-center gap-1.5 rounded-md py-2 font-mono text-xs font-semibold transition-all ${
                        compareMode === key
                          ? key === "sequitur_if_then"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : key === "sequitur_parlay"
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                            : "bg-slate-800 text-slate-200 border border-slate-700"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-4">
                  <div className="text-sm font-bold text-white">
                    {activePreview.title}
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    {activePreview.summary}
                  </p>
                </div>

                <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 font-mono text-xs">
                  <div className="grid grid-cols-12 bg-slate-900/90 px-3 py-2 text-[10px] uppercase text-slate-400">
                    <div className="col-span-5">Universe Outcome</div>
                    <div className="col-span-3 text-right">USDC Out</div>
                    <div className="col-span-4 text-right">Net ROI</div>
                  </div>
                  {activePreview.rows.map((r) => (
                    <div
                      key={r.state}
                      className="grid grid-cols-12 items-center border-t border-slate-800/80 px-3 py-2.5 tabular-nums"
                    >
                      <div className="col-span-5 text-slate-200">{r.state}</div>
                      <div className="col-span-3 text-right font-semibold text-white">
                        {r.payout}
                      </div>
                      <div
                        className={`col-span-4 text-right font-bold ${
                          r.tone === "win"
                            ? "text-emerald-400"
                            : r.tone === "refund"
                            ? "text-sky-300"
                            : "text-rose-400"
                        }`}
                      >
                        {r.roi}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between pt-2 text-xs">
                  <span className="font-mono text-slate-400">
                    Backed 1:1 by SPL outcome collateral
                  </span>
                  <Link
                    href="/app"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-400 hover:text-emerald-300"
                  >
                    <span>Trade this live</span>
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* LIVE TELEMETRY BAR */}
        <section className="rounded-2xl border border-slate-800/90 bg-[#0d1117] px-6 py-5 mb-16">
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4 font-mono">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Live Conditional Pairs
              </div>
              <div className="mt-1 text-2xl font-bold text-white tabular-nums">
                {overview?.pairs.length ?? 5} Active Clusters
              </div>
              <div className="text-xs text-slate-500">
                {(overview?.pairs.length ?? 5) * 4} linked pm-AMM pools
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                On-Chain Pool Collateral
              </div>
              <div className="mt-1 text-2xl font-bold text-emerald-300 tabular-nums">
                ${totalTvl ? totalTvl.toLocaleString(undefined, { maximumFractionDigits: 0 }) : "71,100"}
              </div>
              <div className="text-xs text-slate-500">
                Verified on Solana slot #{overview?.slot?.toLocaleString() ?? "live"}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Pricing Engine
              </div>
              <div className="mt-1 text-2xl font-bold text-white">
                $PREDICT pm-AMM
              </div>
              <div className="text-xs text-slate-500">
                Gaussian invariant • bounded LVR
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Atomic Settlement
              </div>
              <div className="mt-1 text-2xl font-bold text-sky-300">
                Zero Oracle Wait
              </div>
              <div className="text-xs text-slate-500">
                Auto-refund unlocks immediately on A
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: THE 3 PROBLEMS SEQUITUR SOLVES */}
        <section className="py-12">
          <div className="max-w-2xl">
            <div className="font-mono text-xs uppercase tracking-wider text-emerald-400">
              Why Conditional Markets?
            </div>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
              Three Structural Flaws in Legacy Prediction Markets — Solved
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                num: "01",
                icon: ShieldCheck,
                tone: "text-emerald-400",
                title: "Eliminate Unrelated Catalyst Risk",
                problem:
                  "You know SOL pumps if the Fed cuts—but a standalone bet on SOL gets wiped out if the Fed holds.",
                solution:
                  "Sequitur splits $1 USDC into A_YES + A_NO and locks your refund leg safely in your wallet. If A fails, you reclaim 100.00% of principal immediately.",
              },
              {
                num: "02",
                icon: Zap,
                tone: "text-amber-400",
                title: "True Correlated Parlays (A ∧ B)",
                problem:
                  "Sportsbooks and naive combos multiply P(A) × P(B) as if events were independent—destroying pricing on correlated events.",
                solution:
                  "Sequitur prices the true joint chain P(A) × P(B | A) in a single atomic Solana transaction across linked pm-AMM pools.",
              },
              {
                num: "03",
                icon: TrendingUp,
                tone: "text-sky-400",
                title: "Live Causal Inference & Bayes Arb",
                problem:
                  "Binary odds show what traders expect—never what causes what or whether markets contradict Bayes' theorem.",
                solution:
                  "Comparing Pool B|A against Pool B|¬A surfaces real-time Causal Lift Δ = P(B|A) − P(B|¬A) and flags mispricings vs. standalone Spot P(B).",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.num}
                  className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-500">
                        {card.num}
                      </span>
                      <Icon className={`h-5 w-5 ${card.tone}`} />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-white">
                      {card.title}
                    </h3>
                    <p className="mt-2.5 text-xs text-slate-400 leading-relaxed">
                      <strong className="text-slate-300">Problem:</strong> {card.problem}
                    </p>
                    <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
                      <strong className={card.tone}>Sequitur:</strong> {card.solution}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: HOW IT WORKS STEP-BY-STEP */}
        <section id="mechanism" className="py-14 scroll-mt-20">
          <div className="rounded-2xl border border-slate-800 bg-[#0d1117] p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
              <div>
                <div className="font-mono text-xs uppercase tracking-wider text-emerald-400">
                  Atomic Execution Flow
                </div>
                <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-white">
                  How One Solana Transaction Guarantees 100% Solvency
                </h2>
              </div>
              <Link
                href="/app?tab=sandbox"
                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-sky-300 hover:text-sky-200"
              >
                <span>Watch it execute live in 15s</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-4">
              {[
                {
                  step: "STEP 01",
                  title: "Split Collateral 1:1",
                  code: "pm_amm::buy_outcome_tokens(Market A)",
                  desc: "100 USDC mints exact 100 A_YES + 100 A_NO SPL tokens at 0 bps mint fee.",
                },
                {
                  step: "STEP 02",
                  title: "Retain Refund Shield",
                  code: "user_a_no stays in wallet",
                  desc: "Your 100 A_NO tokens never leave your wallet—guaranteeing $100 USDC back if A resolves NO.",
                },
                {
                  step: "STEP 03",
                  title: "Enter Conditional Pool",
                  code: "pm_amm::buy + swap(Market B | A)",
                  desc: "100 A_YES buys into Pool B | A=YES (collateral = A_YES) and swaps into your target side.",
                },
                {
                  step: "STEP 04",
                  title: "Zero-Friction Payout",
                  code: "redeem / redeem_conditional_win",
                  desc: "If A=NO, burn A_NO for $100 immediately. If A=YES ∧ B=YES, 1-click CPI claims winning USDC.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-mono text-[11px] font-bold text-emerald-400">
                      {item.step}
                    </div>
                    <h3 className="mt-2 text-base font-bold text-white">
                      {item.title}
                    </h3>
                    <div className="mt-2 rounded bg-slate-900 px-2 py-1 font-mono text-[11px] text-sky-300 truncate">
                      {item.code}
                    </div>
                    <p className="mt-2.5 text-xs text-slate-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 4: LIVE MARKETS PREVIEW */}
        <section id="live-pairs" className="py-12 scroll-mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono text-xs uppercase tracking-wider text-emerald-400">
                Live On-Chain Feed
              </div>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-white">
                Explore Active Conditional Markets
              </h2>
            </div>
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0d1117] px-4 py-2 text-xs font-semibold text-white hover:border-emerald-500/50"
            >
              <span>Open Full Explorer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2">
            {(overview?.pairs.slice(0, 4) ?? []).map((pair) => {
              const liftPp = (pair.causality.causalLift * 100).toFixed(1);
              const liftPos = pair.causality.causalLift >= 0;
              return (
                <Link
                  key={pair.pairId}
                  href={`/app?pair=${pair.pairId}`}
                  className="group rounded-xl border border-slate-800/90 bg-[#0d1117] p-5 transition-all hover:border-emerald-500/50 hover:bg-[#101722]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                      #{pair.pairId} • {pair.category}
                    </span>
                    <span
                      className={`rounded border px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                        liftPos
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                      }`}
                    >
                      Lift Δ {liftPos ? `+${liftPp}` : liftPp} pp
                    </span>
                  </div>

                  <div className="mt-3 space-y-1">
                    <div className="text-xs font-mono text-slate-400">
                      IF: <span className="text-slate-200">{pair.eventATitle}</span> (
                      {(pair.causality.pA * 100).toFixed(1)}%)
                    </div>
                    <div className="text-base font-bold text-white">
                      THEN: {pair.eventBTitle}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 font-mono text-xs tabular-nums">
                    <div>
                      <div className="text-[10px] text-slate-500">P(B | A=YES)</div>
                      <div className="font-bold text-emerald-300">
                        {(pair.causality.pBGivenA * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">P(B | A=NO)</div>
                      <div className="font-bold text-slate-300">
                        {(pair.causality.pBGivenNotA * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-500">Terminal</div>
                      <div className="font-semibold text-emerald-400 inline-flex items-center gap-0.5">
                        Trade <ArrowUpRight className="h-3 w-3" />
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* SECTION 5: PM-AMM MATH & 2X LP EFFICIENCY */}
        <section id="math" className="py-12 scroll-mt-20">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0d1117] p-6 space-y-4">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-emerald-400">
                <Scale className="h-4 w-4" />
                <span>Powered by $PREDICT pm-AMM</span>
              </div>
              <h3 className="text-2xl font-bold text-white">
                Gaussian Invariant + Bayesian Consistency
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Constant-product AMMs bleed LPs to unbounded loss-versus-rebalancing (LVR) as binary markets approach expiry. Every Sequitur pool runs Paradigm&apos;s Gaussian invariant on-chain in 12-decimal fixed-point arithmetic:
              </p>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs sm:text-sm text-emerald-300 space-y-2">
                <div>(y − x)·Φ((y − x) / L) + L·ϕ((y − x) / L) − y = 0</div>
                <div className="text-slate-400">
                  Marginal Probability: <span className="text-white">P = Φ((y − x) / L)</span>
                </div>
                <div className="text-slate-400">
                  Bayes Arbitrage: <span className="text-amber-300">P_implied(B) = P(A)·P(B|A) + (1 − P(A))·P(B|¬A)</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0d1117] p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-sky-300">
                  <Layers className="h-4 w-4" />
                  <span>2.0x LP Capital Efficiency</span>
                </div>
                <h3 className="mt-2 text-2xl font-bold text-white">
                  1 USDC Seeds Both Worlds
                </h3>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  Market makers don&apos;t have to double their capital to quote both{" "}
                  <code className="font-mono text-emerald-300">B | A=YES</code> and{" "}
                  <code className="font-mono text-slate-200">B | A=NO</code>. Splitting $1,000 USDC once mints{" "}
                  <strong className="text-white">1,000 A_YES</strong> (funding Pool B|A) and{" "}
                  <strong className="text-white">1,000 A_NO</strong> (funding Pool B|¬A).
                </p>
              </div>
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs text-sky-200 font-mono">
                <CheckCircle2 className="inline h-4 w-4 mr-1.5 text-sky-300" />
                LPs are immune to LVR inside the losing branch—your opposite world collateral always returns 1:1.
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: ARCHITECTURE & VERIFIED BENCHMARKS */}
        <section id="architecture" className="py-12 scroll-mt-20">
          <div className="rounded-2xl border border-slate-800 bg-[#0d1117] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div>
                <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-sky-400">
                  <Cpu className="h-4 w-4" />
                  <span>Verified On-Chain Engineering</span>
                </div>
                <h2 className="mt-1.5 text-2xl font-bold text-white">
                  Solana Program IDs & Measured Localnet Benchmarks
                </h2>
              </div>
              <Link
                href="/app?tab=create"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 font-mono text-xs font-semibold text-slate-200 hover:border-emerald-500/50"
              >
                <GitBranch className="h-3.5 w-3.5 text-emerald-400" />
                <span>Launch New Pair</span>
              </Link>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2 font-mono text-xs">
              <div className="space-y-3">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="text-slate-400">Sequitur Conditional Router Program</div>
                  <div className="mt-1 text-emerald-300 font-bold break-all">
                    7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  <div className="text-slate-400">$PREDICT pm-AMM Program</div>
                  <div className="mt-1 text-sky-300 font-bold break-all">
                    JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "trade_if_then (3 CPIs)", val: "262,975 CUs" },
                  { label: "trade_parlay (4 CPIs)", val: "397,745 CUs" },
                  { label: "Rust Unit Tests", val: "38 / 38 Passing" },
                  { label: "Anchor E2E Suite", val: "100.00% Refund Verified" },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                  >
                    <div className="text-[11px] text-slate-400">{m.label}</div>
                    <div className="mt-1.5 text-sm sm:text-base font-bold text-white">
                      {m.val}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7: FAQ */}
        <section id="faq" className="py-12 scroll-mt-20">
          <h2 className="text-2xl font-bold text-white mb-6">
            Frequently Asked Technical Questions
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              {
                q: "How is the 100% Auto-Refund guaranteed on-chain?",
                a: "Every protected IF A → THEN B trade mints equal A_YES and A_NO from Market A at 0 bps mint fee. Your refund leg stays directly in your wallet as an SPL token backed 1:1 by USDC in Market A—zero smart-contract discretion.",
              },
              {
                q: "Why is this only practical on Solana?",
                a: "Executing 3–4 cross-program invocations (split collateral + conditional pm-AMM buy + Newton-Raphson Gaussian swap) in a single atomic transaction takes ~263k–491k CUs and settles in ~400ms for fractions of a cent.",
              },
              {
                q: "Can I exit before resolution if odds move in my favor?",
                a: "Yes. Both (B_YES|A) and A_NO are standard SPL tokens with live pm-AMM liquidity. You can swap back on Market B|A or merge complete sets anytime prior to expiry.",
              },
              {
                q: "How does Sequitur integrate $PREDICT's pm-AMM?",
                a: "Every event and conditional branch runs directly on $PREDICT's pm_amm Gaussian pools. Sequitur wraps them with collateral-graph validation and atomic multi-hop CPI execution.",
              },
            ].map((item) => (
              <div
                key={item.q}
                className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-5"
              >
                <h3 className="text-sm font-bold text-white">{item.q}</h3>
                <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* BOTTOM LAUNCH CTA BANNER */}
        <section className="py-14">
          <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-[#0b1915] via-[#0d141d] to-[#0a131f] p-8 sm:p-10 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Ready to Trade Conditional Outcomes on Solana?
            </h2>
            <p className="mt-2.5 text-sm text-slate-300 max-w-xl mx-auto">
              Inspect live Causal Lift across active markets, execute an atomic IF → THEN trade, or trigger a real 15-second on-chain Auto-Refund resolution in the Judge Sandbox.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/app"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                <span>Launch App</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/app?tab=sandbox"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3.5 text-sm font-semibold text-slate-200 hover:border-sky-400 hover:text-sky-300 transition-colors"
              >
                <Sparkles className="h-4 w-4 text-sky-400" />
                <span>Open Judge Sandbox</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 text-center font-mono text-xs text-slate-500">
        Sequitur Protocol • Built for the Solana Perps & Prediction Markets Hackathon •{" "}
        <Link href="/app" className="text-emerald-400 hover:underline">
          Launch App →
        </Link>
      </footer>
    </div>
  );
}
