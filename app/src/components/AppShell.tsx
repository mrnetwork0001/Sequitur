"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Check, Loader2, X } from "lucide-react";
import { CLUSTER, DEMO_FEATURES, explorerTx } from "../lib/config";
import { usd } from "../lib/format";
import { useActivity, useMarketData } from "./Providers";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { Button, cx } from "./ui";

const WalletMultiButton = dynamic(
  () => import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false, loading: () => <div className="h-[30px] w-[120px] bg-raised" /> }
);

const NAV = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/launch", label: "Launch" },
];

const CLUSTER_LABEL = { localnet: "Localnet", devnet: "Devnet", mainnet: "Mainnet" } as const;

function Faucet() {
  const { publicKey } = useWallet();
  const { bump } = useMarketData();
  const activity = useActivity();
  const [busy, setBusy] = useState(false);
  if (!DEMO_FEATURES || !publicKey) return null;
  const claim = async () => {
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
  };
  return (
    <Button size="sm" variant="ghost" onClick={claim} disabled={busy}>
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      Get test USDC
    </Button>
  );
}

function ActivityFeed() {
  const { items, dismiss } = useActivity();
  if (items.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-[340px] flex-col gap-2">
      {items.map((a) => (
        <div key={a.id} className="border border-line-strong bg-panel px-3 py-2.5 shadow-[0_8px_30px_rgb(0_0_0/0.18)]">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5">
              {a.state === "pending" && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />}
              {a.state === "success" && <Check className="h-3.5 w-3.5 text-yes" />}
              {a.state === "error" && <X className="h-3.5 w-3.5 text-no" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-medium">{a.title}</div>
              {a.detail && (
                <div className={cx("mt-0.5 break-words text-[12px]", a.state === "error" ? "text-no" : "text-muted")}>{a.detail}</div>
              )}
              {a.signature && (
                <a href={explorerTx(a.signature)} target="_blank" rel="noreferrer" className="u-link mt-1 inline-block font-mono text-[11px] text-world-a">
                  View transaction
                </a>
              )}
            </div>
            {a.state !== "pending" && (
              <button onClick={() => dismiss(a.id)} className="text-faint hover:text-fg" aria-label="Dismiss">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { usdc, sol, error } = useMarketData();
  return (
    <div className="app-sheet relative flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="wrap-head grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-6">
          <div className="justify-self-start">
            <Logo />
          </div>
          <nav className="flex items-center gap-1">
            {NAV.map((n) => {
              const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={cx(
                    "relative px-2.5 py-1.5 text-[13px]",
                    active
                      ? "text-fg after:absolute after:inset-x-2.5 after:-bottom-[13px] after:h-px after:bg-world-a"
                      : "text-muted hover:text-fg"
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center justify-self-end gap-3">
            <span
              className={cx(
                "flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]",
                CLUSTER === "mainnet" ? "text-muted" : "text-warn"
              )}
              title={CLUSTER === "mainnet" ? "Solana mainnet: real funds" : "Test cluster: tokens have no value"}
            >
              <span className={cx("h-1.5 w-1.5", CLUSTER === "mainnet" ? "bg-yes" : "bg-warn")} />
              {CLUSTER_LABEL[CLUSTER]}
            </span>
            {usdc !== null && (
              <span className="hidden text-[12px] text-muted tabular-nums sm:inline">
                {usd(usdc)} <span className="text-faint">USDC</span>
                {sol !== null && <span className="ml-2 text-faint">{sol.toFixed(3)} SOL</span>}
              </span>
            )}
            <Faucet />
            <ThemeToggle />
            <WalletMultiButton />
          </div>
        </div>
        {error && (
          <div className="border-t border-line bg-no/5 px-4 py-1.5 text-center text-[12px] text-no">
            Can’t reach the cluster RPC: {error}
          </div>
        )}
      </header>
      <main className="wrap relative z-[1] flex-1 py-7">{children}</main>
      <ActivityFeed />
    </div>
  );
}
