"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BadgeDollarSign, CheckCircle2, Clock, Loader2 } from "lucide-react";
import type { ConditionalPairView } from "../lib/types";
import { buildClaimActions, type ClaimAction } from "../lib/sequitur-tx";
import { describeTxError, useWalletTx } from "../hooks/useWalletTx";

interface ClaimsPanelProps {
  pair: ConditionalPairView;
  walletMode: "connected" | "demo";
  onRefresh: () => Promise<void>;
}

/** Lists what the connected wallet can redeem on a resolved pair and signs the claim. */
export function ClaimsPanel({ pair, walletMode, onRefresh }: ClaimsPanelProps) {
  const wallet = useWalletTx();
  // Results are keyed so a stale list from another pair/wallet is never shown.
  const [loaded, setLoaded] = useState<{ key: string; actions: ClaimAction[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ label: string; signature: string } | null>(null);

  const aResolved = pair.marketA.resolved;
  const branchResolved = pair.marketA.winningOutcome
    ? pair.marketBGivenA.resolved
    : pair.marketBGivenNotA.resolved;
  const pk = wallet.publicKey?.toBase58();

  const key = `${pair.pairId}:${pk ?? ""}:${aResolved}:${branchResolved}`;
  const actions = loaded?.key === key ? loaded.actions : null;

  const load = useCallback(async () => {
    if (!wallet.publicKey || !aResolved) return;
    try {
      const list = await buildClaimActions(wallet.connection, wallet.publicKey, pair.pairId);
      setLoaded({ key, actions: list });
    } catch (err) {
      setError(describeTxError(err));
    }
  }, [key, pair.pairId, aResolved, wallet.connection, wallet.publicKey]);

  useEffect(() => {
    if (!wallet.publicKey || !aResolved) return;
    let cancelled = false;
    buildClaimActions(wallet.connection, wallet.publicKey, pair.pairId).then(
      (list) => {
        if (!cancelled) setLoaded({ key, actions: list });
      },
      (err) => {
        if (!cancelled) setError(describeTxError(err));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [key, pair.pairId, aResolved, wallet.connection, wallet.publicKey]);

  const claim = async (action: ClaimAction) => {
    setBusy(action.kind);
    setError(null);
    try {
      const { signature } = await wallet.send(action.instructions);
      setDone({ label: action.label, signature });
      await onRefresh();
      await load();
    } catch (err) {
      setError(describeTxError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#0d1117] p-4 space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-slate-400">
        <BadgeDollarSign className="h-3.5 w-3.5 text-sky-400" />
        <span>Settlement &amp; Claims</span>
      </div>

      {!aResolved ? (
        <div className="flex items-start gap-2 rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-400">
          <Clock className="h-4 w-4 shrink-0 text-slate-500" />
          <span>
            Condition A is still open. Once it resolves, your refund (A = NO) or winnings (A and B
            both hit) can be claimed here. To see it now, use the Judge Sandbox.
          </span>
        </div>
      ) : walletMode !== "connected" || !wallet.connected ? (
        <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-400">
          Condition A resolved {pair.marketA.winningOutcome ? "YES" : "NO"}. Connect a wallet to
          claim positions held by that wallet.
        </div>
      ) : actions === null ? (
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking your positions...
        </div>
      ) : actions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-800 p-3 text-xs text-slate-400">
          Condition A resolved {pair.marketA.winningOutcome ? "YES" : "NO"}
          {pair.marketA.winningOutcome && !branchResolved
            ? "; B | A has not resolved yet."
            : "; nothing left to claim in this wallet."}
        </div>
      ) : (
        <div className="space-y-2">
          {actions.map((a) => (
            <div
              key={a.kind}
              className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 space-y-2"
            >
              <div className="text-xs text-slate-300">{a.detail}</div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => claim(a)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-400 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50"
              >
                {busy === a.kind && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {busy === a.kind ? "Approve in wallet..." : a.label}
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}
      {done && (
        <div className="flex items-start gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 font-mono text-[11px] text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
          <span className="truncate">
            {done.label}: {done.signature}
          </span>
        </div>
      )}
    </div>
  );
}
