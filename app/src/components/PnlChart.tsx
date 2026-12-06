"use client";

import { useMemo, useState } from "react";
import type { PnlPoint, WalletEvent } from "../lib/pnl";
import { nowTs } from "../lib/predict";
import { dateTime, usd } from "../lib/format";
import { TimeChart, type TimeLine } from "./charts/TimeChart";
import { Segmented, cx } from "./ui";

const RANGES = { "1D": 86_400, "1W": 7 * 86_400, All: Infinity } as const;
type Range = keyof typeof RANGES;
const money = (v: number) => Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtUsd = (v: number) => `${v < 0 ? "−" : ""}$${money(v)}`;
const signed = (v: number) => `${v >= 0 ? "+" : "−"}$${money(v)}`;
const NO_LINES: TimeLine[] = [];

export function PnlChart({ series, events }: { series: PnlPoint[]; events: WalletEvent[] }) {
  const [range, setRange] = useState<Range>("All");
  const [hoverT, setHoverT] = useState<number | null>(null);

  const { area, markers, shown } = useMemo(() => {
    const from = range === "All" ? -Infinity : nowTs() - RANGES[range];
    const inRange = series.filter((p) => p.t >= from);
    // Carry the last value before the window in, so the line starts at the left edge.
    const before = series.filter((p) => p.t < from).at(-1);
    const shown = before && range !== "All" ? [{ ...before, t: Math.floor(from) }, ...inRange] : inRange;
    return {
      shown,
      area: { data: shown.map((p) => ({ t: p.t, v: p.pnl })), up: "--c-yes", down: "--c-no" },
      markers: events
        .filter((e) => e.time >= from)
        .map((e) => ({ t: e.time, color: e.usdc < 0 ? "--c-world-a" : "--c-world-n", shape: e.usdc < 0 ? ("arrowUp" as const) : ("arrowDown" as const) })),
    };
  }, [series, events, range]);

  const sel = hoverT === null ? shown.at(-1) : shown.reduce((b, p) => (Math.abs(p.t - hoverT) < Math.abs(b.t - hoverT) ? p : b), shown[0]);
  const start = shown[0];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 px-4 pt-4">
        <div>
          <div className="kicker">{hoverT !== null && sel ? dateTime(sel.t) : "Profit and loss"}</div>
          <div className={cx("mt-2 text-[34px] font-light tabular-nums tracking-[-0.02em]", (sel?.pnl ?? 0) >= 0 ? "text-yes" : "text-no")}>{sel ? signed(sel.pnl) : "—"}</div>
          <div className="mt-1 font-mono text-[11px] tabular-nums text-faint">
            Positions {sel ? usd(sel.value * 1e6) : "—"}
            {start && range !== "All" && sel && <span className="ml-3">{signed(sel.pnl - start.pnl)} in the last {range === "1D" ? "24 h" : "7 days"}</span>}
          </div>
        </div>
        <Segmented value={range} onChange={setRange} options={(Object.keys(RANGES) as Range[]).map((r) => ({ value: r, label: r }))} />
      </div>
      <div className="px-1 pt-3">
        {shown.length >= 2 ? (
          <TimeChart lines={NO_LINES} area={area} markers={markers} markersOn="area" format={fmtUsd} height={260} onCrosshair={setHoverT} />
        ) : (
          <p className="py-16 text-center text-[12.5px] text-muted">No activity in this range.</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line px-4 py-2.5 text-[11.5px] text-faint">
        <span>
          <span className="mr-1.5 inline-block h-0 w-0 border-x-[4px] border-b-[6px] border-x-transparent border-b-world-a align-middle" />
          money in
        </span>
        <span>
          <span className="mr-1.5 inline-block h-0 w-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-world-n align-middle" />
          money out
        </span>
        <span>Valued at the keeper’s on-chain price snapshots; now at live pool prices.</span>
        <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer" className="u-link ml-auto">
          chart by TradingView
        </a>
      </div>
    </div>
  );
}
