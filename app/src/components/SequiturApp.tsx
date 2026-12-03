"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useWallet } from "@solana/wallet-adapter-react";
import { RefreshCw, Coins, Radio, Home } from "lucide-react";
import type { ClusterOverview } from "../lib/types";
import { ExplorerView } from "./ExplorerView";
import { TerminalView } from "./TerminalView";
import { JudgeSandboxView } from "./JudgeSandboxView";
import { CreatePairView } from "./CreatePairView";

type Tab = "explorer" | "terminal" | "sandbox" | "create";

export function SequiturApp() {
  const searchParams = useSearchParams();
  const [overview, setOverview] = useState<ClusterOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("explorer");
  const [selectedPairId, setSelectedPairId] = useState<number>(1);
  const [faucetLoading, setFaucetLoading] = useState(false);
  const [faucetError, setFaucetError] = useState<string | null>(null);
  const { publicKey } = useWallet();
  const walletAddress = publicKey?.toBase58() ?? null;

  // Sync tab / pair from the URL (e.g. links from the landing page) when it changes.
  const [syncedParams, setSyncedParams] = useState<string | null>(null);
  const paramsKey = searchParams.toString();
  if (paramsKey !== syncedParams) {
    setSyncedParams(paramsKey);
    const paramTab = searchParams.get("tab");
    const paramPair = searchParams.get("pair");
    if (paramPair) {
      const parsed = Number(paramPair);
      if (Number.isFinite(parsed) && parsed > 0) {
        setSelectedPairId(parsed);
        setTab("terminal");
      }
    } else if (
      paramTab === "explorer" ||
      paramTab === "terminal" ||
      paramTab === "sandbox" ||
      paramTab === "create"
    ) {
      setTab(paramTab);
    }
  }

  const fetchOverview = useCallback(async () => {
    try {
      const url = walletAddress
        ? `/api/overview?wallet=${encodeURIComponent(walletAddress)}`
        : "/api/overview";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as ClusterOverview;
      setOverview(data);
      if (
        data.pairs.length > 0 &&
        !data.pairs.some((p) => p.pairId === selectedPairId)
      ) {
        setSelectedPairId(data.pairs[0].pairId);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedPairId, walletAddress]);

  useEffect(() => {
    fetchOverview();
    const timer = setInterval(fetchOverview, 12_000);
    return () => clearInterval(timer);
  }, [fetchOverview]);

  const handleFaucet = async () => {
    setFaucetLoading(true);
    setFaucetError(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountUsdc: 5000,
          ...(walletAddress ? { targetAddress: walletAddress } : {}),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFaucetError(data.error || "Faucet failed");
      }
      await fetchOverview();
    } finally {
      setFaucetLoading(false);
    }
  };

  const activePair =
    overview?.pairs.find((p) => p.pairId === selectedPairId) ??
    overview?.pairs[0] ??
    null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#07090d]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-left"
              title="Back to Sequitur Overview"
            >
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

            <nav className="hidden md:flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0d1117] p-1">
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-emerald-300 transition-colors"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Home</span>
              </Link>
              {(
                [
                  ["explorer", "Causality Explorer"],
                  ["terminal", "Trade Terminal"],
                  ["sandbox", "Judge Sandbox"],
                  ["create", "Launch Pair"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tab === key
                      ? "bg-slate-800 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Cluster Status Pill */}
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0d1117] px-2.5 py-1.5 font-mono text-xs">
              <Radio
                className={`h-3.5 w-3.5 ${
                  overview?.online ? "text-emerald-400" : "text-rose-400"
                }`}
              />
              <span className="text-slate-300">
                {overview?.online
                  ? `${overview.cluster.toUpperCase()} #${overview.slot.toLocaleString()}`
                  : "RPC OFFLINE"}
              </span>
            </div>

            {/* Funded Demo Balance */}
            {overview?.online && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0d1117] px-3 py-1.5 font-mono text-xs">
                <span
                  className="text-slate-400"
                  title={overview.traderAddress}
                >
                  {overview.walletMode === "connected"
                    ? `${overview.traderAddress.slice(0, 4)}…${overview.traderAddress.slice(-4)}:`
                    : "Demo Wallet:"}
                </span>
                <span className="font-bold text-emerald-300 tabular-nums">
                  ${overview.traderUsdc.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
                <button
                  type="button"
                  disabled={faucetLoading}
                  onClick={handleFaucet}
                  className="ml-1 inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                  title={`Mint $5,000 test USDC (and a little SOL for fees) to ${
                    overview.walletMode === "connected" ? "your wallet" : "the demo wallet"
                  }`}
                >
                  <Coins className="h-3 w-3" />
                  +$5k
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={fetchOverview}
              className="rounded-lg border border-slate-800 bg-[#0d1117] p-2 text-slate-400 hover:text-white"
              title="Refresh on-chain pool state"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <WalletMultiButton />
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="flex md:hidden border-t border-slate-800/70 px-4 py-2 gap-1.5 overflow-x-auto">
          {(
            [
              ["explorer", "Explorer"],
              ["terminal", "Terminal"],
              ["sandbox", "Sandbox"],
              ["create", "Launch"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                tab === key
                  ? "bg-slate-800 text-white"
                  : "text-slate-400"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {faucetError && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            Faucet: {faucetError}
          </div>
        )}
        {loading && !overview ? (
          <div className="rounded-xl border border-slate-800 bg-[#0d1117] p-12 text-center font-mono text-sm text-slate-400">
            Syncing live $PREDICT pm-AMM pools & Sequitur conditional pairs from Solana...
          </div>
        ) : !overview?.online ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
            Solana RPC (`{overview?.rpcUrl || "http://127.0.0.1:8899"}`) is unreachable. For localnet, run `npm run localnet` from the repo root, then refresh.
          </div>
        ) : (
          <>
            {tab === "explorer" && (
              <ExplorerView
                pairs={overview.pairs}
                onSelectPair={(id) => {
                  setSelectedPairId(id);
                  setTab("terminal");
                }}
                onOpenSandbox={() => setTab("sandbox")}
                onOpenCreate={() => setTab("create")}
              />
            )}

            {tab === "terminal" && activePair && (
              <TerminalView
                pair={activePair}
                allPairs={overview.pairs}
                traderUsdc={overview.traderUsdc}
                walletMode={overview.walletMode}
                cluster={overview.cluster}
                online={overview.online}
                onSelectPair={(id) => setSelectedPairId(id)}
                onBack={() => setTab("explorer")}
                onRefresh={fetchOverview}
              />
            )}

            {tab === "sandbox" && (
              <JudgeSandboxView
                cluster={overview.cluster}
                online={overview.online}
                onRefresh={fetchOverview}
              />
            )}

            {tab === "create" && (
              <CreatePairView
                online={overview.online}
                onCreated={async (pairId) => {
                  await fetchOverview();
                  setSelectedPairId(pairId);
                  setTab("terminal");
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-4 text-center font-mono text-[11px] text-slate-500">
        Sequitur • sequitur:{" "}
        <span className="text-slate-400">
          {overview?.sequiturProgramId || "7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp"}
        </span>{" "}
        • pm_amm:{" "}
        <span className="text-slate-400">
          {overview?.pmAmmProgramId || "JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM"}
        </span>
      </footer>
    </div>
  );
}
