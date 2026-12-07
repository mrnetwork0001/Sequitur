import React from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { C, mono } from "../theme";
import { Fill, In, Kicker, Label, easeIn, useCue } from "./common";

/** One option the pm-AMM is weighed against. */
const Option: React.FC<{ at: number; name: string; verdict: React.ReactNode; good?: boolean; hi?: number; children?: React.ReactNode }> = ({ at, name, verdict, good, hi = 0, children }) => {
  const f = useCurrentFrame();
  const p = easeIn(f, at - 4, 16);
  const c = good ? C.yes : C.no;
  return (
    <div style={{
      display: "grid", gridTemplateColumns: "430px 1fr", alignItems: "start", columnGap: 30, padding: good ? "26px 28px" : "22px 28px", marginBottom: 14,
      background: good ? `rgba(116,198,154,${0.05 + 0.05 * hi})` : C.panel, border: `1px solid ${good ? `${C.yes}88` : C.line}`, borderLeft: `4px solid ${c}`,
      opacity: p, transform: `translateX(${(1 - p) * 30}px)`,
    }}>
      <div style={{ fontSize: good ? 38 : 32, letterSpacing: "-0.025em", display: "flex", alignItems: "center", gap: 14, whiteSpace: "nowrap" }}>{children}{name}</div>
      <div style={{ fontSize: good ? 28 : 26, color: good ? C.fg : C.muted, lineHeight: 1.35 }}>{verdict}</div>
    </div>
  );
};

/** The pm-AMM's price is the normal CDF of a score: the chance a price ends above a line. */
const Curve: React.FC<{ at: number; left: number; top: number; w: number; h: number }> = ({ at, left, top, w, h }) => {
  const f = useCurrentFrame();
  const p = easeIn(f, at, 40);
  const erf = (x: number) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
  const Phi = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));
  const pts: string[] = [];
  for (let i = 0; i <= 120; i++) { const z = -3 + (6 * i) / 120; pts.push(`${(i / 120) * w},${h - Phi(z) * h}`); }
  return (
    <div style={{ position: "absolute", left, top, opacity: easeIn(f, at - 6, 14) }}>
      <Label size={15}>pm-AMM price</Label>
      <svg width={w} height={h + 60} style={{ marginTop: 18, overflow: "visible" }}>
        <defs><clipPath id="cdf"><rect x={0} y={-10} width={w * p} height={h + 20} /></clipPath></defs>
        <line x1={0} x2={w} y1={h} y2={h} stroke={C.lineStrong} strokeWidth={1.5} />
        <line x1={0} x2={w} y1={0} y2={0} stroke={C.line} strokeWidth={1.5} />
        <line x1={w / 2} x2={w / 2} y1={-6} y2={h + 6} stroke={C.a} strokeWidth={2} strokeDasharray="6 6" />
        <polyline points={pts.join(" ")} fill="none" stroke={C.yes} strokeWidth={4} clipPath="url(#cdf)" />
        <text x={w / 2 + 10} y={h + 34} fill={C.a} fontFamily={mono} fontSize={18}>the line</text>
        <text x={0} y={h + 34} fill={C.faint} fontFamily={mono} fontSize={18}>below</text>
        <text x={w} y={h + 34} fill={C.faint} fontFamily={mono} fontSize={18} textAnchor="end">above</text>
        <text x={-12} y={6} fill={C.faint} fontFamily={mono} fontSize={16} textAnchor="end">100%</text>
        <text x={-12} y={h + 6} fill={C.faint} fontFamily={mono} fontSize={16} textAnchor="end">0%</text>
      </svg>
      <div style={{ fontFamily: mono, fontSize: 20, color: C.muted, marginTop: 10 }}>YES = Φ(score), the chance it ends above</div>
    </div>
  );
};

export const Pmamm: React.FC = () => {
  const { f, rel } = useCue("pmamm");
  const hi = easeIn(f, rel("pm-AMM", 1), 14);
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <In at={2} style={{ position: "absolute", left: 140, top: 96 }}><Kicker dot={C.yes}>Why the pm-AMM</Kicker></In>
      <In at={rel("Worlds") - 4} style={{ position: "absolute", left: 140, top: 150, fontSize: 54, letterSpacing: "-0.03em" }}>
        Worlds mean many thin markets.
      </In>
      <div style={{ position: "absolute", left: 140, top: 270, width: 1100 }}>
        <Option at={rel("order")} name="Order book" verdict="Best for deep markets. Here, every thin world would need its own market maker." />
        <Option at={rel("parimutuel")} name="Parimutuel pool" verdict="No price until it closes: no lift to read, no early exit." />
        <Option at={rel("closes.") + 10} name="Constant product, LMSR" verdict="Liquidity providers bleed, and lose nearly all of it at expiry." />
        <Option at={rel("pm-AMM", 1)} good hi={hi} name="PREDICT pm-AMM"
          verdict={<>Always quotes, in every world. Priced for “ends above a line”, and it eases liquidity out as expiry nears.</>}>
          <Img src={staticFile("logos/predict.png")} style={{ width: 46, height: 46, borderRadius: 8 }} />
        </Option>
      </div>
      <Curve at={rel("exactly") - 6} left={1360} top={330} w={420} h={300} />
    </Fill>
  );
};
