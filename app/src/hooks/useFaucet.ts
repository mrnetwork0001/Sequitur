"use client";

import { useCallback, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { DEMO_FEATURES } from "../lib/config";
import { useActivity, useMarketData } from "../components/Providers";

/** Test USDC (and SOL for fees) from the devnet faucet. `available` is false on mainnet or with no wallet. */
export function useFaucet() {
  const { publicKey } = useWallet();
  const { bump } = useMarketData();
  const activity = useActivity();
  const [busy, setBusy] = useState(false);

  const claim = useCallback(async () => {
    if (!publicKey) return;
    setBusy(true);
    const id = activity.push({ state: "pending", title: "Test funds", detail: "Requesting USDC and SOL…" });
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Faucet failed");
      activity.update(id, {
        state: "success",
        detail: `${data.usdc.toLocaleString()} test USDC${data.airdrop ? ` · ${data.airdrop}` : ""}`,
        signature: data.signature,
      });
    } catch (e) {
      activity.update(id, { state: "error", detail: (e as Error).message });
    } finally {
      setBusy(false);
      bump();
    }
  }, [publicKey, activity, bump]);

  return { available: DEMO_FEATURES && !!publicKey, busy, claim };
}
