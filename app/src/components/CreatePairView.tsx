"use client";

import React, { useState } from "react";
import { GitBranch, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface CreatePairViewProps {
  online: boolean;
  onCreated: (pairId: number) => Promise<void>;
}

export function CreatePairView({ online, onCreated }: CreatePairViewProps) {
  const [eventATitle, setEventATitle] = useState(
    "SOL ETF approved by SEC in Q1"
  );
  const [eventBTitle, setEventBTitle] = useState(
    "SOL flips BNB market cap"
  );
  const [category, setCategory] = useState("Solana");
  const [pAPct, setPAPct] = useState(45);
  const [pBGivenAPct, setPBGivenAPct] = useState(82);
  const [pBGivenNotAPct, setPBGivenNotAPct] = useState(26);
  const [pBPct, setPBPct] = useState("52");
  const [liquidityUsdc, setLiquidityUsdc] = useState(1500);
  const [expirySeconds, setExpirySeconds] = useState(7 * 86400);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInfo, setCreatedInfo] = useState<{
    pairId: number;
    pairAddress: string;
    signature: string;
  } | null>(null);

  const causalLift = pBGivenAPct - pBGivenNotAPct;
  const impliedB =
    (pAPct / 100) * (pBGivenAPct / 100) +
    (1 - pAPct / 100) * (pBGivenNotAPct / 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setCreatedInfo(null);
    try {
      const res = await fetch("/api/pairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventATitle,
          eventBTitle,
          category,
          pAPct,
          pBGivenAPct,
          pBGivenNotAPct,
          pBPct: pBPct.trim() === "" ? null : Number(pBPct),
          liquidityUsdc,
          expirySeconds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to launch pair");
      setCreatedInfo(data);
      await onCreated(data.pairId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create pair");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto rounded-xl border border-slate-800/90 bg-[#0d1117] p-6 space-y-5">
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-400">
          <GitBranch className="h-4 w-4" />
          <span>Permissionless Conditional Market Factory</span>
        </div>
        <h2 className="mt-1.5 text-xl font-bold text-white">
          Launch a Linked IF A → THEN B Market Cluster
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Deploys 3–4 live <code className="font-mono text-slate-200">$PREDICT pm_amm</code> pools on Solana (Market A, Market B|A, Market B|¬A, plus optional Spot B) using 2x capital-efficient split collateral.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-mono text-slate-400 mb-1.5">
              Condition Event A
            </label>
            <input
              type="text"
              required
              maxLength={90}
              value={eventATitle}
              onChange={(e) => setEventATitle(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-slate-400 mb-1.5">
              Target Event B
            </label>
            <input
              type="text"
              required
              maxLength={90}
              value={eventBTitle}
              onChange={(e) => setEventBTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">
              Initial P(A) %
            </label>
            <input
              type="number"
              min={10}
              max={90}
              value={pAPct}
              onChange={(e) => setPAPct(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-emerald-300 mb-1">
              P(B | A=YES) %
            </label>
            <input
              type="number"
              min={10}
              max={90}
              value={pBGivenAPct}
              onChange={(e) => setPBGivenAPct(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">
              P(B | A=NO) %
            </label>
            <input
              type="number"
              min={10}
              max={90}
              value={pBGivenNotAPct}
              onChange={(e) => setPBGivenNotAPct(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-amber-300 mb-1">
              Spot P(B) % (Opt)
            </label>
            <input
              type="number"
              min={10}
              max={90}
              value={pBPct}
              onChange={(e) => setPBPct(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            >
              {["Macro", "Solana", "Perps", "DeFi"].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">
              Branch Liquidity (USDC)
            </label>
            <input
              type="number"
              min={200}
              max={10000}
              value={liquidityUsdc}
              onChange={(e) => setLiquidityUsdc(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">
              Market Horizon
            </label>
            <select
              value={expirySeconds}
              onChange={(e) => setExpirySeconds(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            >
              <option value={20}>20 Seconds (Judge Quick Test)</option>
              <option value={86400}>24 Hours</option>
              <option value={7 * 86400}>7 Days</option>
              <option value={30 * 86400}>30 Days</option>
            </select>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <span className="text-slate-400">
            Implied Causal Lift:{" "}
            <strong className={causalLift >= 0 ? "text-emerald-300" : "text-rose-300"}>
              {causalLift >= 0 ? `+${causalLift}` : causalLift} pp
            </strong>
          </span>
          <span className="text-slate-400">
            Bayes Implied P(B):{" "}
            <strong className="text-white">{(impliedB * 100).toFixed(1)}%</strong>
          </span>
          <span className="text-sky-300">
            ${liquidityUsdc} USDC seeds BOTH B|A and B|¬A (2x LP)
          </span>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {createdInfo && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-mono text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Deployed Pair #{createdInfo.pairId} ({createdInfo.pairAddress.slice(0, 12)}...) on Solana!
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !online}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Deploying 4 pm-AMM Pools & Linking Pair...</span>
            </>
          ) : (
            <>
              <GitBranch className="h-4 w-4" />
              <span>Deploy Conditional Pair On-Chain</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
