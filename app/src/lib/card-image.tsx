// The share card as a 1200×630 image (Satori / next/og). Flexbox and inline SVG only.
import fs from "node:fs/promises";
import path from "node:path";
import { duration } from "./format";
import { KIND_COPY, legLabel, type CardData } from "./card-shared";

export const CARD_W = 1200;
export const CARD_H = 630;
const SPARK_H = 104;

const PALETTE = {
  dark: {
    bg: "#0a0a0b", line: "#1f1f23", lineStrong: "#2d2d33", fg: "#ecebe5", muted: "#a19f97", faint: "#6b6a64",
    a: "#f0a05a", n: "#86b4dc", yes: "#74c69a", no: "#e5695e", warn: "#d9b45a",
  },
  light: {
    bg: "#f3f1ea", line: "#dcd8cd", lineStrong: "#c4bfb2", fg: "#17171a", muted: "#57554f", faint: "#8a867c",
    a: "#c2621a", n: "#2f6ea5", yes: "#2c8a57", no: "#c2453a", warn: "#9a7414",
  },
};
export type CardTheme = keyof typeof PALETTE;

const dir = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "assets", "fonts");
let fontCache: Promise<{ name: string; data: Buffer; weight: 400 | 500; style: "normal" | "italic" }[]> | null = null;

export function cardFonts() {
  fontCache ??= Promise.all([
    fs.readFile(path.join(dir(), "geist-sans-latin-400-normal.woff")).then((data) => ({ name: "Geist", data, weight: 400 as const, style: "normal" as const })),
    fs.readFile(path.join(dir(), "geist-sans-latin-500-normal.woff")).then((data) => ({ name: "Geist", data, weight: 500 as const, style: "normal" as const })),
    fs.readFile(path.join(dir(), "geist-mono-latin-400-normal.woff")).then((data) => ({ name: "Geist Mono", data, weight: 400 as const, style: "normal" as const })),
    fs.readFile(path.join(dir(), "geist-mono-latin-500-normal.woff")).then((data) => ({ name: "Geist Mono", data, weight: 500 as const, style: "normal" as const })),
    fs.readFile(path.join(dir(), "newsreader-latin-400-italic.woff")).then((data) => ({ name: "Newsreader", data, weight: 400 as const, style: "italic" as const })),
  ]);
  return fontCache;
}

let artCache: Promise<string | null> | null = null;
function cardArt() {
  artCache ??= fs
    .readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "art", "closing-horizon.jpg"))
    .then((b) => `data:image/jpeg;base64,${b.toString("base64")}`)
    .catch(() => null);
  return artCache;
}

const money = (v: number) => `$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (v: number) => `${v >= 0 ? "+" : "−"}${money(v)}`;
const pctOf = (p: number | null) => (p === null ? "—" : `${(p * 100).toFixed(0)}%`);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const short = (s: string, n = 4) => `${s.slice(0, n)}…${s.slice(-n)}`;

function sparkPath(series: { t: number; pnl: number }[], w: number, h: number) {
  const pts = series.length >= 2 ? series : [{ t: 0, pnl: series[0]?.pnl ?? 0 }, { t: 1, pnl: series[0]?.pnl ?? 0 }];
  const t0 = pts[0].t;
  const t1 = pts.at(-1)!.t;
  const lo = Math.min(0, ...pts.map((p) => p.pnl));
  const hi = Math.max(0, ...pts.map((p) => p.pnl));
  const span = hi - lo || 1;
  const pad = 6;
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * w;
  const y = (v: number) => pad + (1 - (v - lo) / span) * (h - pad * 2);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.pnl).toFixed(1)}`).join(" ");
  const zero = y(0);
  const area = `${d} L${w},${zero.toFixed(1)} L0,${zero.toFixed(1)} Z`;
  return { d, area, zero, end: { x: x(t1), y: y(pts.at(-1)!.pnl) } };
}

export async function renderCardElement(c: CardData, theme: CardTheme) {
  const P = PALETTE[theme];
  const art = theme === "dark" ? await cardArt() : null;
  const up = c.pnl >= 0;
  const tone = c.kind === "refunded" ? P.fg : up ? P.yes : P.no;
  const { side } = legLabel(c.leg);
  const sideColor = side === "YES" ? P.yes : P.no;

  const copy = KIND_COPY[c.kind];
  const kicker = copy.kicker;

  // Which branch of the fork is lit: the world traded, or for a refund the world that happened instead.
  const lit: "a" | "n" | null = c.kind === "refunded" ? (c.world === "a" ? "n" : "a") : c.world;
  const held = Math.max(0, c.heldUntil - c.firstTime);
  const returned = c.received + c.value;
  const figure = c.kind === "refunded" ? money(returned) : signed(c.pnl);
  // Fit the figure on one line: about 0.6 em per character at this weight.
  const figureSize = Math.min(92, Math.floor(430 / (figure.length * 0.6)));
  const spark = sparkPath(c.series, 1072, SPARK_H);

  const mono = { fontFamily: "Geist Mono", letterSpacing: 2, textTransform: "uppercase" as const };
  const ital = { fontFamily: "Newsreader", fontStyle: "italic" as const };

  const thenText = clip(c.world ? c.eventB : c.eventA, 64);
  // Long market titles step down a size so they fit beside the figure.
  const titleSize = (t: string) => (t.length > 34 ? 24 : 31);

  const branchLine = (branch: "a" | "n") => {
    const on = lit === branch;
    const traded = c.world === branch;
    const color = branch === "a" ? P.a : P.n;
    let lead: string;
    let text: string;
    if (traded) {
      lead = branch === "a" ? "If" : "If not";
      text = clip(c.eventA, 64);
    } else if (c.kind === "refunded") {
      lead = branch === "a" ? "It did." : "It didn’t.";
      text = "Stake refunded in full";
    } else {
      lead = branch === "a" ? "If it does," : "If not,";
      text = "the stake comes back in full";
    }
    return (
      <div style={{ display: "flex", alignItems: "baseline", minHeight: 46, opacity: on ? 1 : 0.55 }}>
        <span style={{ ...ital, fontSize: 34, color: on ? color : P.faint, marginRight: 14 }}>{lead}</span>
        <span style={{ fontSize: traded ? titleSize(text) : 24, color: on ? P.fg : P.faint, letterSpacing: -0.6 }}>{text}</span>
      </div>
    );
  };

  return (
    <div style={{ width: CARD_W, height: CARD_H, display: "flex", position: "relative", background: P.bg, fontFamily: "Geist", color: P.fg }}>
      {art && (
        // eslint-disable-next-line @next/next/no-img-element -- Satori renders plain img
        <img src={art} width={900} height={600} style={{ position: "absolute", right: -120, bottom: -70, opacity: 0.32 }} alt="" />
      )}
      {art && (
        <div style={{ position: "absolute", top: 0, left: 0, width: CARD_W, height: CARD_H, display: "flex", backgroundImage: `linear-gradient(90deg, ${P.bg} 30%, rgba(10,10,11,0.55) 70%, rgba(10,10,11,0.25) 100%)` }} />
      )}
      <div style={{ position: "absolute", top: 0, left: 0, width: CARD_W, height: CARD_H, display: "flex", flexDirection: "column", padding: "52px 64px 44px" }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <svg width="30" height="30" viewBox="0 0 20 20">
              <path d="M1.5 10H7.5" stroke={P.fg} strokeWidth="1.5" />
              <path d="M7.5 10L12 5.5H18.5" stroke={P.a} strokeWidth="1.5" fill="none" />
              <path d="M7.5 10L12 14.5H18.5" stroke={P.n} strokeWidth="1.5" fill="none" strokeDasharray="2 1.6" />
              <rect x="5.9" y="8.4" width="3.2" height="3.2" transform="rotate(45 7.5 10)" fill={P.fg} />
            </svg>
            <span style={{ fontSize: 25, fontWeight: 500, letterSpacing: -0.5, marginLeft: 12 }}>Sequitur</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", ...mono, fontSize: 15, color: P.faint }}>
            <span>{`Pair #${c.pairId}${c.category ? ` · ${clip(c.category, 18)}` : ""}`}</span>
            {c.cluster !== "mainnet" && (
              <span style={{ marginLeft: 18, padding: "5px 10px", border: `1px solid ${P.warn}`, color: P.warn }}>{`${c.cluster} · test funds`}</span>
            )}
          </div>
        </div>

        {/* body */}
        <div style={{ display: "flex", marginTop: 44 }}>
          <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
            <span style={{ ...mono, fontSize: 14, letterSpacing: 2.6, color: c.kind === "refunded" ? P.n : P.muted }}>{kicker}</span>
            {c.world ? (
              <div style={{ display: "flex", marginTop: 22 }}>
                <svg width="64" height="92" viewBox="0 0 64 92" style={{ marginRight: 18, marginTop: 0 }}>
                  <path d="M0 46H22" stroke={P.fg} strokeWidth="2" />
                  <path d="M22 46L40 23H64" stroke={lit === "a" ? P.a : P.lineStrong} strokeWidth="2" fill="none" strokeDasharray={lit === "a" ? "" : "4 4"} />
                  <path d="M22 46L40 69H64" stroke={lit === "n" ? P.n : P.lineStrong} strokeWidth="2" fill="none" strokeDasharray={lit === "n" ? "" : "4 4"} />
                  <rect x="17" y="41" width="10" height="10" transform="rotate(45 22 46)" fill={P.fg} />
                </svg>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {branchLine("a")}
                  {branchLine("n")}
                </div>
              </div>
            ) : null}
            <div style={{ display: "flex", alignItems: "center", marginTop: c.world ? 20 : 26 }}>
              <span style={{ ...ital, fontSize: 34, color: P.muted, marginRight: 14 }}>{c.world ? "then" : "on"}</span>
              <span style={{ fontSize: titleSize(thenText), letterSpacing: -0.6, marginRight: 18 }}>{thenText}</span>
              <span style={{ ...mono, fontSize: 16, fontWeight: 500, color: sideColor, border: `1.5px solid ${sideColor}`, padding: "6px 12px" }}>{side}</span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", width: 440, flexShrink: 0 }}>
            <span style={{ ...mono, fontSize: 14, letterSpacing: 2.6, color: P.muted }}>{copy.figure}</span>
            <span style={{ fontSize: figureSize, fontWeight: 500, letterSpacing: -4, color: tone, marginTop: 6, lineHeight: 1, whiteSpace: "nowrap" }}>
              {figure}
            </span>
            <span style={{ fontSize: 21, color: P.muted, marginTop: 14 }}>
              {c.kind === "refunded"
                ? `of ${money(c.cost)} staked`
                : c.cost > 0
                  ? `${up ? "+" : "−"}${Math.abs((c.pnl / c.cost) * 100).toFixed(1)}% on ${money(c.cost)}`
                  : ""}
            </span>
          </div>
        </div>

        {/* P&L over time */}
        <div style={{ display: "flex", marginTop: "auto" }}>
          <svg width="1072" height={SPARK_H} viewBox={`0 0 1072 ${SPARK_H}`}>
            <path d={`M0,${spark.zero.toFixed(1)} H1072`} stroke={P.lineStrong} strokeWidth="1" strokeDasharray="3 5" />
            <path d={spark.area} fill={tone} fillOpacity="0.10" />
            <path d={spark.d} stroke={tone} strokeWidth="2.5" fill="none" />
            <circle cx={Math.min(1068, spark.end.x)} cy={spark.end.y} r="4.5" fill={tone} />
          </svg>
        </div>

        {/* ledger */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, paddingTop: 16, borderTop: `1px solid ${P.line}`, ...mono, fontSize: 15, letterSpacing: 1.2 }}>
          <div style={{ display: "flex" }}>
            {[
              ["In", money(c.cost)],
              ["Out", money(c.received)],
              ["Value", money(c.value)],
              [`P(${side})`, `${pctOf(c.pEntry)} → ${pctOf(c.pNow)}`],
              ["Held", duration(held).replace("Closed", "—")],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", marginRight: 30 }}>
                <span style={{ color: P.faint, marginRight: 9 }}>{k}</span>
                <span style={{ color: P.fg }}>{v}</span>
              </div>
            ))}
          </div>
          <span style={{ color: P.faint }}>{`${short(c.wallet)} · tx ${c.lastSignature.slice(0, 6)}`}</span>
        </div>
      </div>
    </div>
  );
}
