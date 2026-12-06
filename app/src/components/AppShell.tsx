"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { CLUSTER, explorerTx } from "../lib/config";
import { useFaucet } from "../hooks/useFaucet";
import { BottomNav } from "./mobile/MobileKit";
import { TestDrive } from "./TestDrive";
import { SiteBackdrop } from "./SiteBackdrop";
import { usd } from "../lib/format";
import { useActivity, useMarketData } from "./Providers";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { StatusMark } from "./glyphs";
import { TxModal, WalletButton } from "./WalletKit";
import { ShareCardHost } from "./ShareCard";
import { Button, cx } from "./ui";


const NAV = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/launch", label: "Launch" },
  { href: "/docs", label: "Docs" },
];

const CLUSTER_LABEL = { localnet: "Localnet", devnet: "Devnet", mainnet: "Mainnet" } as const;

function Faucet() {
  const { available, busy, claim } = useFaucet();
  if (!available) return null;
  return (
    <Button size="sm" variant="ghost" onClick={claim} disabled={busy}>
      {busy ? <StatusMark state="pending" /> : null}
      Get test USDC
    </Button>
  );
}

function ActivityFeed() {
  const { items: all, dismiss } = useActivity();
  // Wallet flows show in the transaction modal while they run.
  const items = all.filter((a) => !(a.steps && a.state === "pending"));
  if (items.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-[340px] flex-col gap-2 phone:inset-x-3 phone:bottom-[calc(76px+env(safe-area-inset-bottom))] phone:w-auto">
      {items.map((a) => (
        <div key={a.id} className="border border-line-strong bg-panel px-3 py-2.5 shadow-[0_8px_30px_rgb(0_0_0/0.18)]">
          <div className="flex items-start gap-2.5">
            <span className="mt-[5px]">
              <StatusMark state={a.state === "success" ? "done" : a.state} />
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
              <button onClick={() => dismiss(a.id)} className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint hover:text-fg" aria-label="Dismiss">
                Close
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
      <SiteBackdrop quiet />
      <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="wrap-head grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-6 phone:flex phone:justify-between phone:gap-3">
          <div className="justify-self-start">
            <Logo />
          </div>
          <nav className="flex items-center gap-1 phone:hidden">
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
              <span className="text-[12px] text-muted tabular-nums phone:hidden">
                {usd(usdc)} <span className="text-faint">USDC</span>
                {sol !== null && <span className="ml-2 text-faint">{sol.toFixed(3)} SOL</span>}
              </span>
            )}
            <span className="contents phone:hidden">
              <Faucet />
              <ThemeToggle />
            </span>
            <WalletButton />
          </div>
        </div>
        {error && (
          <div className="border-t border-line bg-no/5 px-4 py-1.5 text-center text-[12px] text-no">
            Can’t reach the cluster RPC: {error}
          </div>
        )}
      </header>
      <main className="wrap relative z-[1] flex-1 py-7 phone:pb-28 phone:pt-5">{children}</main>
      <BottomNav />
      <TestDrive />
      <ActivityFeed />
      <TxModal />
      <ShareCardHost />
    </div>
  );
}
