"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { explorerTx } from "../lib/config";
import { useFaucet } from "../hooks/useFaucet";
import { BottomNav } from "./mobile/MobileKit";
import { TestDrive } from "./TestDrive";
import { NetworkSwitch } from "./NetworkSwitch";
import { SiteBackdrop } from "./SiteBackdrop";
import { usd } from "../lib/format";
import { useActivity, useMarketData } from "./Providers";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { StatusMark } from "./glyphs";
import { TxModal, WalletButton } from "./WalletKit";
import { ShareCardHost } from "./ShareCard";
import { Tour, TourButton } from "./Tour";
import { Button, cx } from "./ui";


const NAV = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/launch", label: "Launch" },
  { href: "/docs", label: "Docs" },
];


function Faucet() {
  const { available, busy, claim } = useFaucet();
  if (!available) return null;
  return (
    <Button size="sm" variant="ghost" className="whitespace-nowrap" onClick={claim} disabled={busy}>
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
              <button onClick={() => dismiss(a.id)} className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint hover:text-fg">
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
      <header className="sticky top-[var(--net-bar,0px)] z-40 border-b border-line bg-bg/90 backdrop-blur-md">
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
                  data-tour={n.href === "/docs" ? "nav-docs" : undefined}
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
          <div data-tour="wallet" className="flex items-center justify-self-end gap-3">
            <NetworkSwitch />
            {usdc !== null && (
              <span className="flex flex-col items-end whitespace-nowrap tabular-nums leading-[1.25] phone:hidden">
                <span className="text-[12.5px] text-fg">
                  {usd(usdc)} <span className="text-faint">USDC</span>
                </span>
                {sol !== null && (
                  <span className="text-[11px] text-muted">
                    {sol.toFixed(3)} <span className="text-faint">SOL</span>
                  </span>
                )}
              </span>
            )}
            <span className="contents phone:hidden">
              <Faucet />
              <TourButton />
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
      <Tour />
    </div>
  );
}
