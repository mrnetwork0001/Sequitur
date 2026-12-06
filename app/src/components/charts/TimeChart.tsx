"use client";

// A thin, theme-aware wrapper around TradingView Lightweight Charts for the
// app's probability time series: real time axis, crosshair, price scale, panes
// and markers. Colours come from the CSS theme and follow the light/dark switch.
import { useEffect, useRef } from "react";
import {
  BaselineSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type MouseEventParams,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";

export interface TimeLine {
  id: string;
  color: string; // CSS var name, e.g. "--c-world-a"
  width?: 1 | 2 | 3;
  style?: "solid" | "dashed" | "dotted";
  data: { t: number; v: number }[];
  /** Show the last value on the price scale. */
  label?: boolean;
}

export interface TimeMarker {
  t: number;
  color: string;
  text?: string;
  shape?: "arrowUp" | "arrowDown" | "circle" | "square";
}

export interface TimeChartProps {
  lines: TimeLine[];
  /** Optional lower pane: a signed series filled above/below zero (e.g. lift in pp). */
  lower?: { data: { t: number; v: number }[]; up: string; down: string; format: (v: number) => string };
  /** Optional main-pane signed area (e.g. P&L), filled above/below zero. Markers can attach to it with markersOn="area". */
  area?: { data: { t: number; v: number }[]; up: string; down: string };
  markers?: TimeMarker[];
  /** Line id the markers attach to. */
  markersOn?: string;
  format: (v: number) => string;
  height?: number;
  range?: [number, number];
  onCrosshair?: (t: number | null) => void;
}

const css = (name: string) => (typeof window === "undefined" ? "#888" : getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888");
/** Hex or rgb() theme colour with alpha, in a form the chart's canvas parser accepts. */
function alpha(color: string, a: number) {
  const hex = color.replace("#", "");
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const n = parseInt(hex, 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const [r, g, b] = m[1].split(",").map((x) => x.trim());
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return color;
}
const STYLE = { solid: LineStyle.Solid, dashed: LineStyle.Dashed, dotted: LineStyle.SparseDotted } as const;
const pad = (n: number) => String(n).padStart(2, "0");
const local = (t: number) => new Date(t * 1000);

function dedupe(data: { t: number; v: number }[]) {
  const out: { time: UTCTimestamp; value: number }[] = [];
  for (const d of [...data].sort((a, b) => a.t - b.t)) {
    const time = Math.floor(d.t) as UTCTimestamp;
    if (out.length && out[out.length - 1].time === time) out[out.length - 1].value = d.v;
    else out.push({ time, value: d.v });
  }
  return out;
}

export function TimeChart({ lines, lower, area, markers = [], markersOn, format, height = 300, range, onCrosshair }: TimeChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const cb = useRef(onCrosshair);
  useEffect(() => {
    cb.current = onCrosshair;
  }, [onCrosshair]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const mono = css("--font-geist-mono") || "ui-monospace, monospace";
    const theme = () => ({
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: css("--c-faint"),
        fontFamily: mono,
        fontSize: 10.5,
        attributionLogo: false,
        panes: { separatorColor: css("--c-line"), separatorHoverColor: css("--c-line-strong"), enableResize: false },
      },
      grid: { vertLines: { visible: false }, horzLines: { color: css("--c-line"), style: LineStyle.Solid } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderColor: css("--c-line") },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: css("--c-muted"), style: LineStyle.Dashed, width: 1 as const, labelBackgroundColor: css("--c-fg") },
        horzLine: { color: css("--c-muted"), style: LineStyle.Dashed, width: 1 as const, labelBackgroundColor: css("--c-fg") },
      },
    });

    const allT = [...lines.flatMap((l) => l.data), ...(area?.data ?? []), ...(lower?.data ?? [])].map((d) => d.t);
    const short = allT.length > 1 && Math.max(...allT) - Math.min(...allT) < 900; // < 15 min: show seconds
    const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}${short ? `:${pad(d.getSeconds())}` : ""}`;
    const c = createChart(el, {
      autoSize: true,
      ...theme(),
      localization: {
        priceFormatter: format,
        timeFormatter: (t: Time) => {
          const d = local(t as number);
          return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${hm(d)}`;
        },
      },
      timeScale: {
        borderColor: css("--c-line"),
        timeVisible: true,
        secondsVisible: short,
        rightOffset: 2,
        fixLeftEdge: true,
        lockVisibleTimeRangeOnResize: true,
        tickMarkFormatter: (t: Time) => {
          const d = local(t as number);
          return d.getHours() === 0 && d.getMinutes() === 0
            ? d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
            : hm(d);
        },
      },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.08 } },
      handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    });
    chart.current = c;

    const series = new Map<string, ISeriesApi<"Line">>();
    for (const l of lines) {
      const s = c.addSeries(LineSeries, {
        color: css(l.color),
        lineWidth: l.width ?? 2,
        lineStyle: STYLE[l.style ?? "solid"],
        priceLineVisible: false,
        lastValueVisible: l.label ?? true,
        crosshairMarkerRadius: 3,
        crosshairMarkerBorderColor: css("--c-bg"),
        crosshairMarkerBackgroundColor: css(l.color),
        priceFormat: { type: "custom", formatter: format, minMove: 0.0001 },
        autoscaleInfoProvider: range ? () => ({ priceRange: { minValue: range[0], maxValue: range[1] } }) : undefined,
      });
      s.setData(dedupe(l.data));
      series.set(l.id, s);
    }

    let areaSeries: ISeriesApi<"Baseline"> | null = null;
    const areaSkin = () =>
      area && {
        topLineColor: css(area.up),
        bottomLineColor: css(area.down),
        topFillColor1: alpha(css(area.up), 0.24),
        topFillColor2: alpha(css(area.up), 0.02),
        bottomFillColor1: alpha(css(area.down), 0.02),
        bottomFillColor2: alpha(css(area.down), 0.24),
      };
    if (area) {
      areaSeries = c.addSeries(BaselineSeries, {
        ...areaSkin(),
        baseValue: { type: "price", price: 0 },
        lineWidth: 2,
        priceLineVisible: false,
        crosshairMarkerRadius: 3,
        priceFormat: { type: "custom", formatter: format, minMove: 0.01 },
        autoscaleInfoProvider: () => {
          const vs = area.data.map((d) => d.v);
          const hi = Math.max(0, ...vs);
          const lo = Math.min(0, ...vs);
          const padv = Math.max((hi - lo) * 0.12, 1);
          return { priceRange: { minValue: lo - padv, maxValue: hi + padv } };
        },
      });
      areaSeries.setData(dedupe(area.data));
    }

    let lowerSeries: ISeriesApi<"Baseline"> | null = null;
    if (lower) {
      lowerSeries = c.addSeries(
        BaselineSeries,
        {
          baseValue: { type: "price", price: 0 },
          topLineColor: css(lower.up),
          bottomLineColor: css(lower.down),
          topFillColor1: alpha(css(lower.up), 0.28),
          topFillColor2: alpha(css(lower.up), 0.04),
          bottomFillColor1: alpha(css(lower.down), 0.04),
          bottomFillColor2: alpha(css(lower.down), 0.28),
          lineWidth: 1,
          priceLineVisible: false,
          priceFormat: { type: "custom", formatter: lower.format, minMove: 0.0001 },
          // Always include zero with headroom, so small float noise doesn't read as a trend.
          autoscaleInfoProvider: () => {
            const vs = lower.data.map((d) => d.v);
            const hi = Math.max(0, ...vs);
            const lo = Math.min(0, ...vs);
            const padv = Math.max((hi - lo) * 0.15, 0.02);
            return { priceRange: { minValue: lo - (lo < 0 ? padv : 0), maxValue: hi + (hi > 0 ? padv : 0) } };
          },
        },
        1
      );
      lowerSeries.setData(dedupe(lower.data));
      const panes = c.panes();
      panes[0]?.setStretchFactor(3);
      panes[1]?.setStretchFactor(1);
    }

    const target = markersOn === "area" ? areaSeries ?? undefined : markersOn ? series.get(markersOn) : undefined;
    if (target && markers.length) {
      const first = (markersOn === "area" ? area?.data[0]?.t : lines.find((l) => l.id === markersOn)?.data[0]?.t) ?? 0;
      createSeriesMarkers(
        target,
        markers
          .filter((m) => m.t >= first)
          .sort((a, b) => a.t - b.t)
          .map((m): SeriesMarker<Time> => ({
            time: Math.floor(m.t) as UTCTimestamp,
            position: m.shape === "arrowDown" ? "aboveBar" : m.shape === "circle" || m.shape === "square" ? "inBar" : "belowBar",
            shape: m.shape ?? "arrowUp",
            color: css(m.color),
            text: m.text,
            size: 0.55,
          }))
      );
    }

    c.timeScale().fitContent();

    const onMove = (p: MouseEventParams<Time>) => cb.current?.(p.time === undefined || !p.point ? null : (p.time as number));
    c.subscribeCrosshairMove(onMove);

    // Re-skin on theme change.
    const mo = new MutationObserver(() => {
      c.applyOptions(theme());
      for (const l of lines) {
        series.get(l.id)?.applyOptions({ color: css(l.color), crosshairMarkerBackgroundColor: css(l.color), crosshairMarkerBorderColor: css("--c-bg") });
      }
      if (areaSeries) areaSeries.applyOptions(areaSkin() || {});
      if (lower && lowerSeries) lowerSeries.applyOptions({
          topLineColor: css(lower.up),
          bottomLineColor: css(lower.down),
          topFillColor1: alpha(css(lower.up), 0.28),
          topFillColor2: alpha(css(lower.up), 0.04),
          bottomFillColor1: alpha(css(lower.down), 0.04),
          bottomFillColor2: alpha(css(lower.down), 0.28),
        });
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      mo.disconnect();
      c.unsubscribeCrosshairMove(onMove);
      c.remove();
      chart.current = null;
    };
  }, [lines, lower, area, markers, markersOn, format, range]);

  return <div ref={host} style={{ height }} className="relative w-full" />;
}
