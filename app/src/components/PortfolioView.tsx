"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { buildClaims, type ClaimAction } from "../lib/flows";
import { usd } from "../lib/format";
import { hasPosition, markToMarket, type Holdings, type PairView } from "../lib/pairs";
import { useHoldings } from "../hooks/useHoldings";
import { usePortfolioPnl } from "../hooks/usePortfolioPnl";
import { PnlChart } from "./PnlChart";
import { Art } from "./Art";
import { useWalletTx } from "../hooks/useWalletTx";
import { StatusTag } from "./MarketsView";
import { describeLegs } from "./PositionPanel";
import { useMarketData } from "./Providers";
import { openShareCard } from "./ShareCard";
import { Button, cx, Empty, Panel, Stat, Tag } from "./ui";

interface Row {
  view: PairView;
  holdings: Holdings;
  value: number;
}

export function PortfolioView() {
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();
  const { connection } = useConnection();
  const { views, usdc } = useMarketData();
  const { holdings, loading } = useHoldings(views);
  const { run, busy } = useWalletTx();
  const [claims, setClaims] = useState<Map<number, ClaimAction[]>>(new Map());
  const { pnl, loading: pnlLoading } = usePortfolioPnl(views, holdings);
  const pnlByPair = useMemo(() => new Map((pnl?.pairs ?? []).map((p) => [p.pairId, p])), [pnl]);

  const rows: Row[] = useMemo(() => {
    if (!views || !holdings) return [];
    return views
      .map((view) => ({ view, holdings: holdings.get(view.pair.pairId)! }))
      .filter((r) => r.holdings && hasPosition(r.holdings))
      .map((r) => ({ ...r, value: markToMarket(r.view, r.holdings) }));
  }, [views, holdings]);

  // Pairs the wallet traded and has fully exited: still shareable.
  const closed = useMemo(() => {
    if (!views || !pnl) return [];
    const open = new Set(rows.map((r) => r.view.pair.pairId));
    return pnl.pairs
      .filter((p) => !open.has(p.pairId))
      .map((p) => ({ p, view: views.find((v) => v.pair.pairId === p.pairId) }))
      .filter((x): x is { p: (typeof pnl.pairs)[number]; view: PairView } => !!x.view)
      .sort((a, b) => b.view.pair.pairId - a.view.pair.pairId);
  }, [views, pnl, rows]);

  useEffect(() => {
    if (!publicKey || rows.length === 0) return;
    let cancelled = false;
    Promise.all(rows.map((r) => buildClaims(connection, r.view, publicKey, r.holdings).then((a) => [r.view.pair.pairId, a] as const)))
      .then((entries) => !cancelled && setClaims(new Map(entries)))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey, rows]);

  if (!publicKey) {
    return (
      <Panel tour="portfolio">
        <Empty title="Connect a wallet to see your positions">
          <Button variant="primary" className="mt-3" onClick={() => setVisible(true)}>
            Connect wallet
          </Button>
        </Empty>
      </Panel>
    );
  }

  // Settlements pay out what is owed; "merge" only converts value-neutral escrow pairs.
  const allClaims = rows.flatMap((r) =>
    (claims.get(r.view.pair.pairId) ?? []).filter((c) => c.key !== "merge").map((c) => ({ ...c, pairId: r.view.pair.pairId }))
  );
  const claimable = allClaims.reduce((s, c) => s + c.payout, 0);
  const total = rows.reduce((s, r) => s + r.value, 0);

  const claimAll = () =>
    run(
      allClaims.map((c) => ({ ...c.step, label: `${c.title} · #${c.pairId}` })),
      { title: `Claim ${usd(claimable)}` }
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">Your positions</div>
          <h1 className="display mt-3 text-[40px]">
            Portfolio<span className="serif-i text-world-a">.</span>
          </h1>
          <p className="mt-3 text-[14px] text-muted">Positions across every pair at current pool prices, with P&amp;L rebuilt from your wallet’s own transactions (the last 400).</p>
        </div>
        {allClaims.length > 0 && (
          <Button variant="primary" disabled={busy} onClick={claimAll}>
            Claim all · {usd(claimable)}
          </Button>
        )}
      </div>

      <div data-tour="portfolio" className="grid grid-cols-2 gap-x-6 gap-y-3 border border-line bg-panel px-4 py-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Position value" value={usd(total)} />
        <Stat
          label="Total P&L"
          value={pnl ? signedUsd(pnl.total.pnl) : "—"}
          tone={pnl ? (pnl.total.pnl >= 0 ? "yes" : "no") : undefined}
        />
        <Stat label="Invested" value={pnl ? usd(Math.max(0, pnl.total.cost + pnl.total.received)) : "—"} />
        <Stat label="Cashed out" value={pnl ? usd(pnl.total.received) : "—"} />
        <Stat label="Claimable now" value={usd(claimable)} tone={claimable > 0 ? "yes" : undefined} />
        <Stat label="Wallet USDC" value={usdc === null ? "—" : usd(usdc)} />
      </div>

      <div className="border border-line bg-panel">
        {pnl && pnl.series.length >= 2 ? (
          <PnlChart series={pnl.series} events={pnl.events} />
        ) : pnlLoading || !pnl ? (
          <div className="m-4 h-[300px] animate-pulse bg-raised" />
        ) : (
          <p className="px-4 py-14 text-center text-[13px] text-muted">
            Your P&amp;L curve starts with your first trade. It’s rebuilt from your wallet’s own transactions, so there’s nothing to sign up for.
          </p>
        )}
      </div>

      <div className="overflow-x-auto border border-line bg-panel">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              <th className="px-3 py-2 font-medium">Pair</th>
              <th className="px-3 py-2 font-medium">Holdings</th>
              <th className="px-3 py-2 text-right font-medium">Invested</th>
              <th className="px-3 py-2 text-right font-medium">Value</th>
              <th className="px-3 py-2 text-right font-medium">P&amp;L</th>
              <th className="px-3 py-2 text-right font-medium">Claimable</th>
              <th className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ view, holdings: h, value }) => {
              const actions = claims.get(view.pair.pairId) ?? [];
              const payout = actions.filter((a) => a.key !== "merge").reduce((s, a) => s + a.payout, 0);
              return (
                <tr key={view.pair.pairId} className="border-b border-line align-top last:border-0">
                  <td className="max-w-[320px] px-3 py-2.5">
                    <Link href={`/markets/${view.pair.pairId}`} className="block hover:text-accent-strong">
                      <div className="truncate"><span className="text-faint">If </span>{view.pair.eventATitle}</div>
                      <div className="truncate text-muted"><span className="text-faint">then </span>{view.pair.eventBTitle}</div>
                    </Link>
                    <div className="mt-1"><StatusTag status={view.status} /></div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="space-y-1">
                      {describeLegs(view, h).map((l) => (
                        <div key={l.label} className="flex items-center gap-2 text-[12.5px]">
                          <span className="w-[130px] shrink-0">{l.label}</span>
                          <span className="truncate text-muted tabular-nums">{(Number(l.amount) / 1e6).toFixed(2)}</span>
                          {l.status === "won" && <Tag tone="yes">Redeemable</Tag>}
                          {l.status === "lost" && <Tag tone="no">Expired</Tag>}
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted">{pnlByPair.get(view.pair.pairId) ? usd(pnlByPair.get(view.pair.pairId)!.netCost + pnlByPair.get(view.pair.pairId)!.received) : "—"}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{usd(value)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {(() => {
                      const p = pnlByPair.get(view.pair.pairId);
                      if (!p) return <span className="text-faint">—</span>;
                      const cost = p.netCost + p.received;
                      return (
                        <span className={p.pnl >= 0 ? "text-yes" : "text-no"}>
                          {signedUsd(p.pnl)}
                          {cost > 0 && <span className="ml-1.5 text-[11px] opacity-75">{((p.pnl / cost) * 100).toFixed(1)}%</span>}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{payout > 0 ? <span className="text-yes">{usd(payout)}</span> : <span className="text-faint">—</span>}</td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex justify-end gap-1.5">
                      {actions.map((a) => (
                        <Button key={a.key} size="sm" variant={a.key === "merge" ? "secondary" : "primary"} disabled={busy} onClick={() => run([a.step], { title: `${a.title} · ${usd(a.payout)}`, card: view.pair.pairId })}>
                          {a.key === "merge" ? `Unlock ${usd(a.payout)}` : "Claim"}
                        </Button>
                      ))}
                      {pnlByPair.has(view.pair.pairId) && (
                        <button type="button" onClick={() => openShareCard(view.pair.pairId)} className="inline-flex h-7 items-center px-2.5 text-[12px] text-muted hover:bg-raised hover:text-fg">
                          Share card
                        </button>
                      )}
                      <Link href={`/markets/${view.pair.pairId}`} className="inline-flex h-7 items-center px-2.5 text-[12px] text-muted hover:bg-raised hover:text-fg">
                        Open
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {(views === null || loading) && rows.length === 0 && <div className="m-3 h-10 animate-pulse rounded bg-raised" />}
        {views !== null && !loading && rows.length === 0 && closed.length === 0 && (
          <Empty title="No positions yet" art={<Art name="empty-portfolio" className="seq-art-soft mx-auto mb-4 h-40 w-40 object-contain" />}>
            Pick a pair on the <Link href="/markets" className="text-accent-strong">Markets</Link> page to place a conditional trade.
          </Empty>
        )}
        {views !== null && !loading && rows.length === 0 && closed.length > 0 && (
          <p className="px-4 py-6 text-center text-[13px] text-muted">No open positions. Your closed ones are below.</p>
        )}
      </div>

      {closed.length > 0 && (
        <div className="border border-line bg-panel">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">Closed positions</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">{closed.length}</span>
          </div>
          {closed.map(({ view, p }) => {
            const cost = p.netCost + p.received;
            return (
              <div key={view.pair.pairId} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-4 border-b border-line px-3 py-2.5 last:border-0">
                <Link href={`/markets/${view.pair.pairId}`} className="min-w-0 hover:text-accent-strong">
                  <div className="truncate"><span className="text-faint">If </span>{view.pair.eventATitle}</div>
                  <div className="truncate text-[12.5px] text-muted"><span className="text-faint">then </span>{view.pair.eventBTitle}</div>
                </Link>
                <span className="text-right text-[12.5px] tabular-nums text-muted">{usd(cost)} in · {usd(p.received)} out</span>
                <span className={cx("w-[110px] text-right tabular-nums", p.pnl >= 0 ? "text-yes" : "text-no")}>{signedUsd(p.pnl)}</span>
                <button type="button" onClick={() => openShareCard(view.pair.pairId)} className="inline-flex h-7 items-center px-2.5 text-[12px] text-muted hover:bg-raised hover:text-fg">
                  Share card
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function signedUsd(raw: number) {
  return `${raw >= 0 ? "+" : "−"}${usd(Math.abs(raw))}`;
}
