"use client";

// One-tap try: any app URL with ?try=1 connects the browser's test wallet (if
// no wallet is chosen yet) and fills it from the faucet when it holds under
// 5 USDC. Off mainnet only. The flag survives the connect round trip in
// sessionStorage.

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { DEMO_FEATURES } from "../lib/config";
import { TestWalletName } from "../lib/test-wallet";
import { useFaucet } from "../hooks/useFaucet";
import { useMarketData } from "./Providers";

const FLAG = "sequitur:try";
const ENOUGH = 5_000_000n;

export function TestDrive() {
  const { wallet, select, publicKey } = useWallet();
  const { usdc } = useMarketData();
  const faucet = useFaucet();
  // In-app links (Today, the Markets banner) arrive without a page load, so check on every route change.
  const pathname = usePathname();

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("try") !== "1") return;
    url.searchParams.delete("try");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    if (!DEMO_FEATURES) return;
    sessionStorage.setItem(FLAG, "1");
    // A wallet the visitor chose before (Phantom, ...) is restored by autoConnect; keep it.
    if (!wallet) select(TestWalletName);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on arrival at each route
  }, [pathname]);

  const { claim, busy } = faucet;
  useEffect(() => {
    if (!publicKey || usdc === null || busy) return;
    if (sessionStorage.getItem(FLAG) !== "1") return;
    sessionStorage.removeItem(FLAG);
    if (usdc < ENOUGH) void claim();
  }, [publicKey, usdc, busy, claim]);

  return null;
}
