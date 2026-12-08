"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BackMark } from "./glyphs";
import { explorerAddress } from "../lib/config";
import { dateTime, duration, pct, pp, shortAddr, usd } from "../lib/format";
import { poolValue, secondsToClose, type PairView } from "../lib/pairs";
import { yesPrice, type MarketState } from "../lib/predict";
import { useHoldings } from "../hooks/useHoldings";
import { CreatorPanel } from "./CreatorPanel";
import { LiftCell, StatusTag } from "./MarketsView";
import { PositionPanel } from "./PositionPanel";
import { useMarketData } from "./Providers";
import { TradeTicket } from "./TradeTicket";
import { Empty, ExternalLink, Panel, Stat, Tag, cx } from "./ui";
import { WorldMosaic } from "./WorldMosaic";
import { AutopilotFeed, KeeperStatus, LiftChart, OraclePanel, PythTag } from "./Autopilot";
import { oracleCondition } from "../lib/bots";
import { useBotLog } from "../hooks/useBotLog";

function OutcomeMatrix({ v }: { v: PairView }) {
  const { pA } = v.prices;
  const bA = v.prices.pBGivenA ?? 0;
  const bNA = v.prices.pBGivenNotA ?? 0;
  const cells = [
    { a: "A happens", pa: pA, b: bA },
    { a: "A doesn’t", pa: 1 - pA, b: bNA },
  ];
  const pB = pA * bA + (1 - pA) * bNA;
  return (
    <table className="w-full border-collapse text-right tabular-nums">
      <thead>
        <tr className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
          <th className="py-1.5 text-left font-medium">Joint probability</th>
          <th className="py-1.5 font-medium">B yes</th>
          <th className="py-1.5 font-medium">B no</th>
          <th className="py-1.5 font-medium">Total</th>
        </tr>
      </thead>
      <tbody>
        {cells.map((c) => (
          <tr key={c.a} className="border-t border-line">
            <td className="py-2 text-left text-muted">{c.a}</td>
            <td className="py-2">{pct(c.pa * c.b)}</td>
            <td className="py-2">{pct(c.pa * (1 - c.b))}</td>
            <td className="py-2 text-muted">{pct(c.pa)}</td>
          </tr>
        ))}
        <tr className="border-t border-line-strong">
          <td className="py-2 text-left text-muted">Total</td>
          <td className="py-2 font-medium">{pct(pB)}</td>
          <td className="py-2 font-medium">{pct(1 - pB)}</td>
          <td className="py-2 text-muted">100%</td>
        </tr>
      </tbody>
    </table>
  );
}

function WorldBars({ v }: { v: PairView }) {
  const c = v.causality;
  return (
    <div>
      {c ? (
        <WorldMosaic pA={c.pA} pBA={c.pBGivenA} pBNA={c.pBGivenNotA} pB={c.directPB} height={210} />
      ) : (
        <p className="text-muted">Branch markets aren’t linked yet.</p>
      )}
      {c?.spread !== null && c?.spread !== undefined && (
        <p className="pt-2 text-[12px] text-faint">
          Direct B market vs. the blend implied by the conditional markets: {pp(c.spread)}.
          {Math.abs(c.spread) > 0.03 && " A gap this size is an arbitrage signal."}
        </p>
      )}
    </div>
  );
}

function MarketsTable({ v }: { v: PairView }) {
  const rows: { role: string; collateral: string; m: MarketState | null }[] = [
    { role: "A", collateral: "USDC", m: v.a },
    { role: "B if A", collateral: "cA_YES", m: v.bGivenA },
    { role: "B if not A", collateral: "cA_NO", m: v.bGivenNotA },
    ...(v.b ? [{ role: "B", collateral: "USDC", m: v.b }] : []),
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left tabular-nums">
        <thead>
          <tr className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
            <th className="px-3 py-2 font-medium">Market</th>
            <th className="px-3 py-2 font-medium">PREDICT account</th>
            <th className="px-3 py-2 font-medium">Collateral</th>
            <th className="px-3 py-2 text-right font-medium">Yes</th>
            <th className="px-3 py-2 text-right font-medium">Pool value</th>
            <th className="px-3 py-2 font-medium">Ends</th>
            <th className="px-3 py-2 font-medium">Resolver</th>
            <th className="px-3 py-2 font-medium">State</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ role, collateral, m }) => (
            <tr key={role} className="border-t border-line">
              <td className="px-3 py-2 text-fg">{role}</td>
              <td className="px-3 py-2 font-mono text-[12px]">
                {m ? <ExternalLink href={explorerAddress(m.address.toBase58())}>{shortAddr(m.address.toBase58())}</ExternalLink> : "—"}
              </td>
              <td className="px-3 py-2 text-muted">{collateral}</td>
              <td className="px-3 py-2 text-right">{m ? pct(yesPrice(m)) : "—"}</td>
              <td className="px-3 py-2 text-right text-muted">{m ? `${(poolValue(m) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 })} ${collateral}` : "—"}</td>
              <td className="px-3 py-2 text-muted">{m ? dateTime(m.endTs) : "—"}</td>
              <td className="px-3 py-2 font-mono text-[12px] text-muted">{m ? shortAddr(m.authority.toBase58()) : "—"}</td>
              <td className="px-3 py-2">
                {!m ? (
                  <Tag>Missing</Tag>
                ) : m.resolved ? (
                  <Tag tone={m.winningSide === 1 ? "yes" : "no"}>{m.winningSide === 1 ? "Yes" : "No"}</Tag>
                ) : (
                  <Tag>Live</Tag>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useIsOracleSafe(view: PairView | null) {
  const { addresses } = useBotLog();
  return !!view && !!oracleCondition(view.a, addresses.resolver);
}

export function MarketDetail({ pairId }: { pairId: number }) {
  const { views } = useMarketData();
  const view = views?.find((v) => v.pair.pairId === pairId) ?? null;
  const list = useMemo(() => (view ? [view] : null), [view]);
  const { holdings } = useHoldings(list);
  const oracle = useIsOracleSafe(view);

  if (views === null) return <div className="h-40 animate-pulse border border-line bg-panel" />;
  if (!view) {
    return (
      <Panel>
        <Empty title={Number.isInteger(pairId) && pairId > 0 ? `Pair #${pairId} not found` : "That isn’t a pair"}>
          <Link className="text-accent-strong" href="/markets">Back to markets</Link>
        </Empty>
      </Panel>
    );
  }

  const v = view;
  const close = secondsToClose(v);
  const marketKeys = [v.a, v.bGivenA, v.bGivenNotA, v.b].filter((m) => m !== null).map((m) => m.address.toBase58());
  return (
    <div className="space-y-4">
      <div>
        <Link href="/markets" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">
          <BackMark /> Markets
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="flex items-center gap-2 text-[12px] text-faint">
              <span className="kicker">Pair #{v.pair.pairId}</span>
              {v.pair.category && <Tag>{v.pair.category}</Tag>}
              <StatusTag status={v.status} />
              {!v.trusted && <Tag tone="warn">Unverified creator</Tag>}
              {oracle && <PythTag />}
            </div>
            <h1 className="mt-4 flex gap-3 text-[28px] font-light leading-tight tracking-[-0.025em]">
              <span className="w-11 shrink-0 pt-3 font-mono text-[10.5px] tracking-[0.14em] text-world-a">IF</span>
              <span>{v.pair.eventATitle}</span>
            </h1>
            <div className="mt-1.5 flex gap-3 text-[18px] font-light tracking-[-0.01em] text-muted">
              <span className="w-11 shrink-0 pt-1.5 font-mono text-[10.5px] tracking-[0.14em] text-faint">THEN</span>
              <span>{v.pair.eventBTitle}</span>
            </div>
          </div>
          <div className="text-right text-[12px] text-muted">
            {v.status === "open" ? (
              <>
                Trading closes in <span className="text-fg tabular-nums">{duration(close)}</span>
              </>
            ) : (
              <span>
                {v.status === "setup" ? "Not open yet · ends" : "Trading ended"} <span className="text-fg">{dateTime(v.a.endTs)}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div data-tour="stats" className="grid grid-cols-2 gap-x-6 gap-y-3 border border-line bg-panel px-4 py-3 sm:grid-cols-4 lg:grid-cols-7">
        <Stat label="P(A)" value={pct(v.prices.pA)} />
        <Stat label="B if A" value={pct(v.prices.pBGivenA)} />
        <Stat label="B if not A" value={pct(v.prices.pBGivenNotA)} />
        <Stat label="Lift" value={<span className="serif-i text-[21px]"><LiftCell lift={v.causality?.lift} /></span>} />
        <Stat label="Implied P(B)" value={pct(v.causality?.impliedPB)} />
        <Stat label="Escrow volume" value={usd(v.escrowed, { compact: true })} sub="USDC split through Sequitur" />
        <Stat label="Liquidity" value={usd(v.depth, { compact: true })} sub="Branch pools" />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <div data-tour="worlds" className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Panel title="B in each world">
              <WorldBars v={v} />
            </Panel>
            <Panel title="Outcome matrix">
              <OutcomeMatrix v={v} />
            </Panel>
          </div>
          <Panel title="Lift over time" actions={<span className="font-mono text-[10px] text-faint">from on-chain keeper snapshots</span>}>
            <LiftChart view={v} />
          </Panel>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
            <Panel title="Coherence keeper" bodyClassName="">
              <div className="border-b border-line p-4">
                <KeeperStatus view={v} />
              </div>
              <AutopilotFeed pairId={v.pair.pairId} marketKeys={marketKeys} limit={5} emptyText="No interventions on this pair yet." />
            </Panel>
            <OraclePanel view={v} />
          </div>
          <PositionPanel view={v} holdings={holdings?.get(v.pair.pairId) ?? null} />
          <CreatorPanel view={v} />
          <Panel title="Markets" bodyClassName="">
            <MarketsTable v={v} />
            <div className={cx("border-t border-line px-3 py-2 text-[12px] text-faint")}>
              Escrow vault{" "}
              <ExternalLink className="font-mono" href={explorerAddress(v.pair.vault.toBase58())}>
                {shortAddr(v.pair.vault.toBase58())}
              </ExternalLink>{" "}
              holds every escrowed USDC 1:1 against cA_YES and cA_NO supply. Refunds settle from Market A’s result.
            </div>
          </Panel>
        </div>
        <div className="lg:sticky lg:top-[calc(4rem+var(--net-bar,0px))] lg:self-start">
          <TradeTicket view={v} />
        </div>
      </div>
    </div>
  );
}
