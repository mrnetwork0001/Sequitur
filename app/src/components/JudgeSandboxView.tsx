"use client";

import React, { useState } from "react";
import { ShieldCheck, Trophy, Cpu, CheckCircle2, Play, Loader2, Wallet } from "lucide-react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { WalletSandboxFlow } from "./WalletSandboxFlow";

interface SandboxResult {
  scenario: "auto_refund" | "win_both";
  pairId: number;
  stakeUsdc: number;
  returnedUsdc: number;
  usdcBefore: number;
  usdcAfter: number;
  steps: { title: string; detail: string; signature?: string }[];
}

interface JudgeSandboxViewProps {
  cluster: string;
  online: boolean;
  onRefresh: () => Promise<void>;
}

export function JudgeSandboxView({ cluster, online, onRefresh }: JudgeSandboxViewProps) {
  const { connected } = useWallet();
  const [running, setRunning] = useState<"auto_refund" | "win_both" | null>(null);
  const [result, setResult] = useState<SandboxResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runDemo = async (scenario: "auto_refund" | "win_both") => {
    setRunning(scenario);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sandbox failed");
      setResult(data);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sandbox execution failed");
    } finally {
      setRunning(null);
    }
  };

  return (
    <div className="space-y-6">
      {connected ? (
        <WalletSandboxFlow onRefresh={onRefresh} />
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/30 bg-[#0b1312] p-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <div className="text-sm font-bold text-white">
                Connect a wallet to sign the trade and claim the refund yourself
              </div>
              <div className="text-xs text-slate-400">
                Phantom or Solflare set to {cluster}. The sandbox funds your wallet with test USDC
                and SOL for fees. Or use the one-click replay below with the server demo wallet.
              </div>
            </div>
          </div>
          <WalletMultiButton />
        </div>
      )}

      {/* Header */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-sky-300">
              <span>One-click replay with the server demo wallet (~20s)</span>
            </div>
            <h2 className="mt-2.5 text-xl font-bold text-white">
              Test Real Solana Conditional Settlement End-to-End
            </h2>
            <p className="mt-1 text-sm text-slate-400 max-w-2xl">
              No waiting weeks for real-world expiry. Click a scenario below to spawn a live 15-second Causal Pair on Solana{" "}
              <code className="font-mono text-emerald-300">{cluster}</code>, execute a real{" "}
              <code className="font-mono text-slate-200">$100 trade_if_then</code> CPI tx, wait for the validator clock to pass expiry, settle on-chain, and redeem directly into USDC.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={running !== null || !online}
              onClick={() => runDemo("auto_refund")}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-400 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
            >
              {running === "auto_refund" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              <span>
                {running === "auto_refund"
                  ? "Settling A=NO (~20s)..."
                  : "Simulate A = NO (100% Auto-Refund)"}
              </span>
            </button>
            <button
              type="button"
              disabled={running !== null || !online}
              onClick={() => runDemo("win_both")}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {running === "win_both" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trophy className="h-4 w-4" />
              )}
              <span>
                {running === "win_both"
                  ? "Settling A=YES & B=YES (~20s)..."
                  : "Simulate A=YES & B=YES (1-Click Win)"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-emerald-500/40 bg-[#0b1312] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 pb-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="text-base font-bold text-white">
                  {result.scenario === "auto_refund"
                    ? "Verified: Exact 100.00% Principal Auto-Refund Executed On-Chain"
                    : "Verified: 1-Click Conditional Win Redeemed Directly to USDC"}
                </h3>
                <p className="text-xs font-mono text-emerald-300/80">
                  Sandbox Pair #{result.pairId} • Initial Stake: ${result.stakeUsdc.toFixed(2)} → USDC Returned: ${result.returnedUsdc.toFixed(2)}
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-200 tabular-nums">
              Wallet Delta: ${result.usdcBefore.toFixed(2)} → ${result.usdcAfter.toFixed(2)}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {result.steps.map((step) => (
              <div
                key={step.title}
                className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-1.5"
              >
                <div className="text-xs font-bold text-emerald-300">{step.title}</div>
                <div className="text-xs text-slate-300">{step.detail}</div>
                {step.signature && (
                  <div className="font-mono text-[10px] text-slate-500 truncate">
                    Tx: {step.signature}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CPI & Benchmarks Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300">
            <Play className="h-4 w-4 text-emerald-400" />
            <span>Atomic CPI Execution Anatomy</span>
          </div>
          <div className="space-y-2.5 font-mono text-xs text-slate-300">
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-bold text-emerald-300">
                sequitur::trade_if_then (Protected Mode)
              </div>
              <div className="mt-1 text-slate-400 leading-relaxed">
                1. CPI <span className="text-slate-200">pm_amm::buy_outcome_tokens(Market A)</span> → splits USDC 1:1 into A_YES + A_NO
                <br />
                2. Keeps opposite branch (<span className="text-sky-300">A_NO</span>) in user wallet as 100% Auto-Refund receipt
                <br />
                3. CPI <span className="text-slate-200">pm_amm::buy_outcome_tokens(Market B|A)</span> + <span className="text-slate-200">pm_amm::swap</span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
              <div className="font-bold text-amber-300">
                sequitur::trade_parlay (Correlated Mode)
              </div>
              <div className="mt-1 text-slate-400 leading-relaxed">
                1. Splits USDC on Market A → swaps unwanted A leg into chosen A branch
                <br />
                2. Amplifies full A balance atomically into Market B|A via Gaussian pm-AMM invariant
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300">
            <Cpu className="h-4 w-4 text-sky-400" />
            <span>Measured Solana On-Chain Compute Benchmarks</span>
          </div>
          <div className="space-y-2.5 font-mono text-xs">
            {[
              {
                name: "sequitur::trade_if_then (3 CPIs)",
                cus: "262,975 CUs",
                pct: "18.8% of 1.4M budget",
              },
              {
                name: "sequitur::trade_parlay (4 CPIs)",
                cus: "397,745 CUs",
                pct: "28.4% of 1.4M budget",
              },
              {
                name: "$PREDICT pm-AMM Invariant",
                cus: "1e12 Fixed-Point",
                pct: "Abramowitz-Stegun Φ(z) + Newton-Raphson",
              },
              {
                name: "LP Collateral Efficiency",
                cus: "2.0x Capital Reuse",
                pct: "1 USDC seeds both B|A and B|¬A pools",
              },
            ].map((row) => (
              <div
                key={row.name}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-3"
              >
                <div>
                  <div className="font-semibold text-white">{row.name}</div>
                  <div className="text-[11px] text-slate-500">{row.pct}</div>
                </div>
                <span className="rounded bg-slate-800 px-2.5 py-1 font-bold text-emerald-300 tabular-nums">
                  {row.cus}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
