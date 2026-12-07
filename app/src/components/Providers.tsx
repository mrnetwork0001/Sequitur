"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider, useConnection, useWallet } from "@solana/wallet-adapter-react";
import { SequiturWalletModalProvider } from "./WalletKit";
import { PhantomWalletAdapter, SolflareWalletAdapter } from "@solana/wallet-adapter-wallets";
import { TestWalletAdapter } from "../lib/test-wallet";
import { inTelegram } from "../lib/tg/client";
import { TelegramSolflareAdapter } from "../lib/tg/solflare-adapter";
import { TelegramBridge } from "./tg/TelegramBridge";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import type { PublicKey } from "@solana/web3.js";
import "@solana/wallet-adapter-react-ui/styles.css";
import { DEMO_FEATURES, RPC_URL, USDC_MINT } from "../lib/config";
import { loadPairViews, type PairView } from "../lib/pairs";
import { fetchRegistry } from "../lib/sequitur";

// ---------------------------------------------------------------- market data

interface MarketData {
  views: PairView[] | null;
  error: string | null;
  registry: { admin: PublicKey; pairCount: number } | null | undefined;
  refresh: () => Promise<void>;
  /** Wallet USDC balance (raw) or null when disconnected. */
  usdc: bigint | null;
  sol: number | null;
  /** Bumped after every confirmed transaction so views can reload holdings. */
  revision: number;
  bump: () => void;
}

const MarketDataContext = createContext<MarketData | null>(null);

export function useMarketData() {
  const ctx = useContext(MarketDataContext);
  if (!ctx) throw new Error("useMarketData outside provider");
  return ctx;
}

function MarketDataProvider({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [views, setViews] = useState<PairView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registry, setRegistry] = useState<MarketData["registry"]>(undefined);
  const [usdc, setUsdc] = useState<bigint | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const [v, r] = await Promise.all([loadPairViews(connection), fetchRegistry(connection)]);
      setViews(v);
      setRegistry(r);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [connection]);

  useEffect(() => {
    const load = () => void refresh();
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [refresh, revision]);

  useEffect(() => {
    if (!publicKey) return;
    let cancelled = false;
    const ata = getAssociatedTokenAddressSync(USDC_MINT, publicKey, true);
    const load = () => {
      connection
        .getTokenAccountBalance(ata, "confirmed")
        .then((b) => !cancelled && setUsdc(BigInt(b.value.amount)))
        .catch(() => !cancelled && setUsdc(0n));
      connection
        .getBalance(publicKey, "confirmed")
        .then((l) => !cancelled && setSol(l / 1e9))
        .catch(() => undefined);
    };
    load();
    const t = setInterval(load, 15_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [connection, publicKey, revision]);

  const bump = useCallback(() => setRevision((r) => r + 1), []);
  const value = useMemo(
    () => ({
      views,
      error,
      registry,
      refresh,
      usdc: publicKey ? usdc : null,
      sol: publicKey ? sol : null,
      revision,
      bump,
    }),
    [views, error, registry, refresh, usdc, sol, publicKey, revision, bump]
  );
  return <MarketDataContext.Provider value={value}>{children}</MarketDataContext.Provider>;
}

// ---------------------------------------------------------------- activity

export interface Activity {
  id: number;
  state: "pending" | "success" | "error";
  title: string;
  detail?: string;
  signature?: string;
  /** Wallet flows: step labels, the current step and what it is waiting on. Drives the transaction modal. */
  steps?: string[];
  step?: number;
  phase?: "prepare" | "approve" | "confirm";
  /** Pair id: offer the share card once this succeeds. */
  card?: number;
}

interface ActivityApi {
  items: Activity[];
  push: (a: Omit<Activity, "id">) => number;
  update: (id: number, patch: Partial<Activity>) => void;
  dismiss: (id: number) => void;
}

const ActivityContext = createContext<ActivityApi | null>(null);

export function useActivity() {
  const ctx = useContext(ActivityContext);
  if (!ctx) throw new Error("useActivity outside provider");
  return ctx;
}

let nextId = 1;

function ActivityProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Activity[]>([]);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const push = useCallback((a: Omit<Activity, "id">) => {
    const id = nextId++;
    setItems((xs) => [...xs.slice(-3), { ...a, id }]);
    return id;
  }, []);
  const update = useCallback(
    (id: number, patch: Partial<Activity>) => {
      setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      if (patch.state === "success") setTimeout(() => dismiss(id), 8_000);
    },
    [dismiss]
  );
  const value = useMemo(() => ({ items, push, update, dismiss }), [items, push, update, dismiss]);
  return <ActivityContext.Provider value={value}>{children}</ActivityContext.Provider>;
}

// ---------------------------------------------------------------- root

export function Providers({ children }: { children: ReactNode }) {
  const wallets = useMemo(() => {
    const test = DEMO_FEATURES ? [new TestWalletAdapter()] : [];
    // Inside the Telegram Mini App there is no extension: Solflare's mobile app, through deeplinks.
    if (inTelegram()) return [new TelegramSolflareAdapter(new SolflareWalletAdapter().icon), ...test];
    return [new PhantomWalletAdapter(), new SolflareWalletAdapter(), ...test];
  }, []);
  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect>
        <SequiturWalletModalProvider>
          <ActivityProvider>
            <MarketDataProvider>
              {children}
              <TelegramBridge />
            </MarketDataProvider>
          </ActivityProvider>
        </SequiturWalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
