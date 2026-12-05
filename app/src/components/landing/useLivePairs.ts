"use client";

import { useEffect, useMemo, useState } from "react";
import { Connection } from "@solana/web3.js";
import { RPC_URL } from "../../lib/config";
import { loadPairViews, type PairView } from "../../lib/pairs";

export interface LiveSummary {
  views: PairView[] | null;
  error: string | null;
  open: PairView[];
  /** The pair the hero shows: featured + open + deepest. */
  hero: PairView | null;
  escrowed: number;
  depth: number;
  strongest: PairView | null;
}

/** Read-only pair data for the landing page (no wallet, no providers). */
export function useLivePairs(): LiveSummary {
  const [views, setViews] = useState<PairView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const connection = new Connection(RPC_URL, "confirmed");
    let cancelled = false;
    const load = () =>
      loadPairViews(connection)
        .then((v) => {
          if (cancelled) return;
          setViews(v);
          setError(null);
        })
        .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    load();
    const t = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  return useMemo(() => {
    const all = views ?? [];
    const open = all
      .filter((v) => v.status === "open" && v.causality)
      .sort((a, b) => Number(b.pair.featured) - Number(a.pair.featured) || b.depth - a.depth);
    const strongest = [...open].sort((a, b) => Math.abs(b.causality!.lift) - Math.abs(a.causality!.lift))[0] ?? null;
    return {
      views,
      error,
      open,
      hero: open[0] ?? null,
      escrowed: all.reduce((s, v) => s + Number(v.escrowed), 0),
      depth: all.reduce((s, v) => s + v.depth, 0),
      strongest,
    };
  }, [views, error]);
}
