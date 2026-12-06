"use client";

// The autopilot in the UI: the keeper's fixes, the resolver's Pyth settlements,
// the lift chart built from the keeper's on-chain snapshots, and the oracle panel.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CLUSTER, explorerAddress, explorerTx } from "../lib/config";
import {
  KEEPER_THRESHOLD,
  conditionHolds,
  formatStrike,
  oracleCondition,
  type FeedSymbol,
  type PriceCondition,
  type PythPrice,
} from "../lib/bots";
import { clock, dateTime, duration, pct, pp, timeAgo } from "../lib/format";
import type { PairView } from "../lib/pairs";
import { nowTs, quoteBuy, type MarketState } from "../lib/predict";
import { fixesOf, liftSeries, resolutionFor, resolutionsOf, useBotLog, type FixEvent, type LiftPoint, type ResEvent } from "../hooks/useBotLog";
import { TimeChart, type TimeLine } from "./charts/TimeChart";
import { Tag, cx } from "./ui";

const ACT: Record<string, string> = { buy_yes: "bought YES", buy_no: "bought NO", sell_yes: "sold YES", sell_no: "sold NO" };
const ppBps = (b: number) => pp(b / 10_000, 1);

/** Pyth accounts live on mainnet when the app runs on localnet. */
function pythAccountUrl(address: string) {
  return CLUSTER === "localnet" ? `https://solscan.io/account/${address}` : explorerAddress(address);
}

// ---------------------------------------------------------------- live data

export function usePythPrices(feeds: FeedSymbol[]) {
  const key = [...new Set(feeds)].sort().join(",");
  const [prices, setPrices] = useState<Record<string, PythPrice>>({});
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const load = async () => {
      const got: PythPrice[] = await fetch(`/api/pyth?feeds=${encodeURIComponent(key)}`)
        .then((r) => r.json())
        .then((j) => j.prices ?? [])
        .catch(() => []);
      if (cancelled || !got.length) return;
      setPrices((prev) => {
        const next = { ...prev };
        got.forEach((p) => (next[p.feed] = p));
        return next;
      });
    };
    void load();
    const t = setInterval(load, 15_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [key]);
  return prices;
}

/** Live direct-B price minus the implied blend, or null when the pair has no direct B. */
export function liveGap(v: PairView) {
  if (!v.b || !v.causality || v.b.resolved) return null;
  return quoteBuy(v.b, 1_000, "yes").priceBefore - v.causality.impliedPB;
}

export function PythTag() {
  return <Tag tone="accent">Pyth-resolved</Tag>;
}

// ---------------------------------------------------------------- feed

function Row({ who, tone, title, sub, time, signature }: { who: string; tone: "a" | "n"; title: ReactNode; sub: ReactNode; time: number; signature: string }) {
  return (
    <li className="grid grid-cols-[76px_minmax(0,1fr)_auto] items-start gap-3 border-b border-line px-4 py-3 last:border-0">
      <span className={cx("pt-0.5 font-mono text-[9.5px] tracking-[0.14em]", tone === "a" ? "text-world-a" : "text-world-n")}>{who}</span>
      <div className="min-w-0">
        <div className="text-[13px] leading-snug text-fg">{title}</div>
        <div className="mt-0.5 text-[11.5px] leading-snug text-muted">{sub}</div>
      </div>
      <div className="text-right">
        <div className="font-mono text-[10.5px] text-faint">{timeAgo(time)}</div>
        <a href={explorerTx(signature)} target="_blank" rel="noreferrer" className="u-link font-mono text-[10.5px] text-muted hover:text-fg">
          tx {signature.slice(0, 6)}
        </a>
      </div>
    </li>
  );
}

function FixRow({ e }: { e: FixEvent }) {
  const r = e.record;
  return (
    <Row
      who="KEEPER"
      tone="a"
      time={e.time}
      signature={e.signature}
      title={
        <>
          Gap on pair #{r.p} was <span className="tabular-nums">{ppBps(r.g0)}</span>, closed to{" "}
          <span className="tabular-nums text-yes">{ppBps(r.g1)}</span>
        </>
      }
      sub={`Direct B was ${r.g0 > 0 ? "above" : "below"} the implied blend · ${ACT[r.act]} · ${(r.amt / 1e6).toFixed(2)} ${r.act.startsWith("buy") ? "USDC" : "shares"}`}
    />
  );
}

function ResRow({ e }: { e: ResEvent }) {
  const r = e.record;
  return (
    <Row
      who="RESOLVER"
      tone="n"
      time={e.time}
      signature={e.signature}
      title={
        <>
          {r.f} {r.op === ">" ? "above" : "below"} ${formatStrike(r.strike)} resolved{" "}
          <span className={r.side === "yes" ? "text-yes" : "text-no"}>{r.side.toUpperCase()}</span>
        </>
      }
      sub={
        <>
          Pyth {r.f} ${r.px.toLocaleString("en-US", { maximumFractionDigits: 4 })}, published {clock(r.t)}
          {r.st ? " (latest after grace period)" : ""} ·{" "}
          <a className="u-link" href={pythAccountUrl(r.acc)} target="_blank" rel="noreferrer">
            price account
          </a>
        </>
      }
    />
  );
}

/** Keeper fixes and Pyth resolutions, newest first. */
export function AutopilotFeed({ pairId, marketKeys, only, limit = 8, emptyText }: { pairId?: number; marketKeys?: string[]; only?: "fix" | "res"; limit?: number; emptyText?: string }) {
  const log = useBotLog();
  const items = useMemo(() => {
    const fixes = only === "res" ? [] : fixesOf(log, pairId);
    const res = only === "fix" ? [] : resolutionsOf(log).filter((e) => !marketKeys || marketKeys.includes(e.record.m));
    return [...fixes, ...res].sort((a, b) => b.time - a.time).slice(0, limit);
  }, [log, pairId, marketKeys, only, limit]);

  if (!log.ready) {
    return (
      <div className="space-y-2 p-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-9 animate-pulse bg-raised" />
        ))}
      </div>
    );
  }
  if (!log.addresses.keeper && !log.addresses.resolver) {
    return <p className="p-4 text-[12.5px] text-muted">The autopilot isn’t configured on this deployment.</p>;
  }
  if (items.length === 0) {
    return <p className="p-4 text-[12.5px] text-muted">{emptyText ?? "No interventions yet: every price is inside the keeper’s band."}</p>;
  }
  return (
    <ul>
      {items.map((e) => (e.record.k === "fix" ? <FixRow key={e.signature} e={e as FixEvent} /> : <ResRow key={e.signature} e={e as ResEvent} />))}
    </ul>
  );
}

// ---------------------------------------------------------------- keeper status

export function KeeperStatus({ view }: { view: PairView }) {
  const gap = liveGap(view);
  if (gap === null) {
    return <p className="text-[12.5px] text-muted">This pair has no standalone B market, so there is nothing for the keeper to hold coherent.</p>;
  }
  const inBand = Math.abs(gap) < KEEPER_THRESHOLD;
  const band = KEEPER_THRESHOLD * 100;
  const x = Math.max(-1, Math.min(1, gap / (KEEPER_THRESHOLD * 3)));
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="kicker">Direct B − implied blend</span>
        <span className={cx("serif-i text-[22px]", inBand ? "text-fg" : "text-warn")}>{pp(gap, 1)}</span>
      </div>
      <div className="relative mt-3 h-6">
        <div className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
        <div className="absolute top-1/2 h-3 -translate-y-1/2 border-x border-world-a/60 bg-world-a/10" style={{ left: "33.33%", right: "33.33%" }} />
        <div className="absolute top-0 h-6 w-px bg-faint" style={{ left: "50%" }} />
        <div
          className={cx("absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 transition-[left] duration-700", inBand ? "bg-fg" : "bg-warn")}
          style={{ left: `${50 + x * 50}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-faint">
        <span>−{(band * 3).toFixed(1)}</span>
        <span>band ±{band.toFixed(1)} pp</span>
        <span>+{(band * 3).toFixed(1)}</span>
      </div>
      <p className="mt-2 text-[12px] text-muted">
        {inBand
          ? "Inside the band. The direct market agrees with what the conditional markets imply."
          : "Outside the band. The keeper trades it back on its next pass (every ~20 s)."}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- lift chart

const fmtPct = (v: number) => `${(v * 100).toFixed(1)}%`;
const fmtPp = (v: number) => `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)} pp`;
const PROB_RANGE: [number, number] = [0, 1];

export function LiftChart({ view }: { view: PairView }) {
  const log = useBotLog();
  const [hoverT, setHoverT] = useState<number | null>(null);
  const pairId = view.pair.pairId;
  const points = useMemo(() => {
    const s = liftSeries(log, pairId);
    const c = view.causality;
    if (c && view.status === "open") s.push({ t: nowTs(), pA: c.pA, pBA: c.pBGivenA, pBNA: c.pBGivenNotA, pB: c.directPB });
    return s;
  }, [log, pairId, view]);
  const fixes = useMemo(() => fixesOf(log, pairId), [log, pairId]);

  const implied = (p: LiftPoint) => p.pA * p.pBA + (1 - p.pA) * p.pBNA;
  const { lines, lower, markers } = useMemo(() => {
    const lines: TimeLine[] = [
      { id: "ba", color: "--c-world-a", width: 2, data: points.map((p) => ({ t: p.t, v: p.pBA })) },
      { id: "bna", color: "--c-world-n", width: 2, style: "dashed", data: points.map((p) => ({ t: p.t, v: p.pBNA })) },
      { id: "implied", color: "--c-muted", width: 1, style: "dotted", label: false, data: points.map((p) => ({ t: p.t, v: p.pA * p.pBA + (1 - p.pA) * p.pBNA })) },
    ];
    const direct = points.filter((p) => p.pB !== null);
    if (direct.length) lines.push({ id: "direct", color: "--c-fg", width: 1, label: false, data: direct.map((p) => ({ t: p.t, v: p.pB! })) });
    return {
      lines,
      lower: { data: points.map((p) => ({ t: p.t, v: p.pBA - p.pBNA })), up: "--c-world-a", down: "--c-world-n", format: fmtPp },
      markers: fixes.map((f) => ({ t: f.time, color: "--c-world-a", text: `fix ${ppBps(f.record.g0)}→${ppBps(f.record.g1)}` })),
    };
  }, [points, fixes]);

  if (!log.ready) return <div className="h-[320px] animate-pulse bg-raised" />;
  if (points.length < 2) {
    return (
      <p className="py-10 text-center text-[12.5px] text-muted">
        History builds from the keeper’s on-chain snapshots. The first ones land within a couple of minutes of the autopilot starting.
      </p>
    );
  }

  const sel = hoverT === null ? points[points.length - 1] : points.reduce((b, p) => (Math.abs(p.t - hoverT) < Math.abs(b.t - hoverT) ? p : b), points[0]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 font-mono text-[11px] tabular-nums">
        <span className="w-[112px] text-faint">{hoverT !== null ? dateTime(sel.t) : "Latest"}</span>
        <span className="text-world-a">B|A {pct(sel.pBA)}</span>
        <span className="text-world-n">B|¬A {pct(sel.pBNA)}</span>
        <span className="text-fg">Lift {pp(sel.pBA - sel.pBNA)}</span>
        <span className="text-muted">Implied {pct(implied(sel))}</span>
        {sel.pB !== null && <span className="text-muted">Direct {pct(sel.pB)}</span>}
      </div>
      <TimeChart lines={lines} lower={lower} markers={markers} markersOn="ba" format={fmtPct} range={PROB_RANGE} height={320} onCrosshair={setHoverT} />
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11.5px] text-faint">
        <span><span className="mr-1.5 inline-block h-[2px] w-4 bg-world-a align-middle" />B if A</span>
        <span><span className="rule-dash mr-1.5 inline-block w-4 align-middle text-world-n" />B if not A</span>
        <span><span className="mr-1.5 inline-block w-4 border-t border-dotted border-muted align-middle" />implied</span>
        <span><span className="mr-1.5 inline-block h-px w-4 bg-fg align-middle" />direct B</span>
        <span>lower pane: lift (pp)</span>
        <span className="ml-auto">
          {points.length - (view.status === "open" ? 1 : 0)} on-chain snapshots ·{" "}
          <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer" className="u-link">
            chart by TradingView
          </a>
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- oracle panel

interface OracleRow {
  role: string;
  m: MarketState;
  cond: PriceCondition;
}

export function OraclePanel({ view }: { view: PairView }) {
  const log = useBotLog();
  const rows: OracleRow[] = useMemo(() => {
    const list: [string, MarketState | null][] = [
      ["A", view.a],
      ["B if A", view.bGivenA],
      ["B if not A", view.bGivenNotA],
      ["B", view.b],
    ];
    return list
      .map(([role, m]) => ({ role, m, cond: oracleCondition(m, log.addresses.resolver) }))
      .filter((r): r is OracleRow => !!r.m && !!r.cond);
  }, [view, log.addresses.resolver]);
  const prices = usePythPrices(rows.map((r) => r.cond.feed));
  if (rows.length === 0) return null;
  const now = nowTs();

  return (
    <section className="border border-line bg-panel">
      <header className="flex h-10 items-center justify-between border-b border-line px-4">
        <h2 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Pyth oracle</h2>
        <span className="font-mono text-[10px] text-faint">price accounts · {CLUSTER === "localnet" ? "mainnet" : CLUSTER}</span>
      </header>
      <ul>
        {rows.map(({ role, m, cond }) => {
          const live = prices[cond.feed];
          const res = resolutionFor(log, m.address.toBase58());
          const holds = live ? conditionHolds(cond, live.price) : null;
          return (
            <li key={role} className="border-b border-line px-4 py-3 last:border-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-mono text-[10px] tracking-[0.12em] text-faint">{role.toUpperCase()}</span>
                <span className="font-mono text-[10.5px] text-faint">{m.resolved ? "settled" : now >= m.endTs ? "expired" : `expires in ${duration(m.endTs - now)}`}</span>
              </div>
              <div className="mt-1 text-[13.5px] text-fg">
                {cond.feed} {cond.op === ">" ? "above" : "below"} ${formatStrike(cond.strike)}
              </div>
              {m.resolved ? (
                <div className="mt-1 text-[12px] text-muted">
                  Resolved <span className={m.winningSide === 1 ? "text-yes" : "text-no"}>{m.winningSide === 1 ? "YES" : "NO"}</span>
                  {res && (
                    <>
                      {" "}from Pyth ${res.record.px.toLocaleString("en-US", { maximumFractionDigits: 4 })} published {clock(res.record.t)} ·{" "}
                      <a className="u-link" href={explorerTx(res.signature)} target="_blank" rel="noreferrer">tx</a> ·{" "}
                      <a className="u-link" href={pythAccountUrl(res.record.acc)} target="_blank" rel="noreferrer">account</a>
                    </>
                  )}
                </div>
              ) : (
                <div className="mt-1 text-[12px] text-muted">
                  {live ? (
                    <>
                      Pyth now <span className="tabular-nums text-fg">${live.price.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span>{" "}
                      <span className="text-faint">± {live.conf.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span> · would resolve{" "}
                      <span className={holds ? "text-yes" : "text-no"}>{holds ? "YES" : "NO"}</span>
                      {now >= m.endTs && " · waiting for the first update after expiry"}
                    </>
                  ) : (
                    "Reading Pyth…"
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-[11.5px] leading-relaxed text-faint">
        The resolver bot is these markets’ authority. At expiry it reads Pyth’s on-chain price account and settles from the first price
        published at or after expiry, writing the price, its publish time and the account into the same transaction.
      </p>
    </section>
  );
}
