"use client";

import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useMarketData } from "../components/Providers";
import { loadHoldings, type Holdings, type PairView } from "../lib/pairs";

/** Holdings of the connected wallet for each given pair, keyed by pair id. */
export function useHoldings(views: PairView[] | null) {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const { revision } = useMarketData();
  const [state, setState] = useState<{ key: string; data: Map<number, Holdings> } | null>(null);
  const key = `${publicKey?.toBase58() ?? ""}:${revision}:${(views ?? []).map((v) => v.pair.pairId).join(",")}`;

  useEffect(() => {
    if (!publicKey || !views) return;
    let cancelled = false;
    Promise.all(views.map((v) => loadHoldings(connection, v, publicKey).then((h) => [v.pair.pairId, h] as const)))
      .then((rows) => !cancelled && setState({ key, data: new Map(rows) }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey, views, key]);

  if (!publicKey) return { holdings: null, loading: false };
  return { holdings: state?.data ?? null, loading: state?.key !== key };
}
