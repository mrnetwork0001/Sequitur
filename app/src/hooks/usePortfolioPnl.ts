"use client";

import { useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { USDC_MINT } from "../lib/config";
import { nowTs } from "../lib/predict";
import { computePnl, loadWalletEvents, type WalletEvent } from "../lib/pnl";
import type { Holdings, PairView } from "../lib/pairs";
import { liftSeries, useBotLog, type LiftPoint } from "./useBotLog";
import { useMarketData } from "../components/Providers";

/** P&L for the connected wallet, rebuilt from its own transactions and the keeper's price snapshots. */
export function usePortfolioPnl(views: PairView[] | null, holdings: Map<number, Holdings> | null) {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const { revision } = useMarketData();
  const log = useBotLog();
  const [state, setState] = useState<{ key: string; events: WalletEvent[] | null; error: string | null } | null>(null);
  const key = `${publicKey?.toBase58() ?? ""}:${revision}:${views?.length ?? 0}`;

  useEffect(() => {
    if (!publicKey || !views) return;
    let cancelled = false;
    loadWalletEvents(connection, publicKey, views, USDC_MINT)
      .then((events) => !cancelled && setState({ key, events, error: null }))
      .catch((e) => !cancelled && setState({ key, events: null, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey, views, key]);

  const events = state?.events ?? null;
  const result = useMemo(() => {
    if (!views || !holdings || !events) return null;
    const snaps = new Map<number, LiftPoint[]>();
    for (const id of new Set(events.map((e) => e.pairId))) snaps.set(id, liftSeries(log, id));
    return { ...computePnl(views, holdings, events, snaps, nowTs()), events };
  }, [views, holdings, events, log]);

  return { pnl: result, loading: !!publicKey && state?.key !== key, error: state?.error ?? null };
}
