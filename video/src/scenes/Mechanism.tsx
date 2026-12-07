import React from "react";
import { Img, staticFile } from "remotion";
import { C, mono, serif } from "../theme";
import { pop } from "../ui/motion";
import { Count } from "../ui/Count";
import { Words } from "../ui/Words";
import { Bar, D, Em, Fill, In, Kicker, Label, Panel, Row, easeIn, pct, useCue } from "./common";

const FEAT = D.feature;
const strip = (t: string) => t.replace(/ at expiry$/, "");

/** A world token card. */
const Token: React.FC<{ at: number; left: number; top: number; name: string; color: string; dashed?: boolean; line: React.ReactNode; lineAt: number }> = ({ at, left, top, name, color, dashed, line, lineAt }) => {
  return (
    <Panel at={at} left={left} top={top} width={460} style={{ border: `2px ${dashed ? "dashed" : "solid"} ${color}`, background: C.panel, padding: "26px 30px" }}>
      <Label color={color}>World token</Label>
      <div style={{ fontFamily: mono, fontSize: 60, marginTop: 10, color, letterSpacing: "-0.02em" }}>{name}</div>
      <In at={lineAt - at} dur={14} y={12}><div style={{ fontSize: 28, marginTop: 12, color: C.fg }}>{line}</div></In>
    </Panel>
  );
};

export const Split: React.FC = () => {
  const { f, rel } = useCue("split");
  const draw = easeIn(f, rel("splits") - 4, 60);
  const coin = pop(f, 4);
  const X0 = 470, J = 840, X1 = 1300, Y = 540, UP = 300, DN = 780;
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <In at={2} style={{ position: "absolute", left: 140, top: 100 }}><Kicker>The split · one instruction</Kicker></In>
      <div style={{ position: "absolute", left: 160, top: Y - 130, width: 260, height: 260, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, transform: `scale(${0.6 + 0.4 * coin})`, opacity: Math.min(1, coin * 1.3) }}>
        <Img src={staticFile("logos/usdc.png")} style={{ width: 170, height: 170, borderRadius: 85, boxShadow: `0 0 0 ${10 * (1 - draw)}px rgba(39,117,202,0.25)` }} />
        <div style={{ fontFamily: mono, fontSize: 30, letterSpacing: "0.06em" }}>1 USDC</div>
      </div>
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <defs><clipPath id="splitclip"><rect x={0} y={0} width={X0 + (X1 - X0) * draw} height={1080} /></clipPath></defs>
        <g clipPath="url(#splitclip)">
          <path d={`M${X0} ${Y}H${J}`} stroke={C.fg} strokeWidth={5} />
          <path d={`M${J} ${Y}L${J + 240} ${UP}H${X1}`} stroke={C.a} strokeWidth={5} fill="none" />
          <path d={`M${J} ${Y}L${J + 240} ${DN}H${X1}`} stroke={C.n} strokeWidth={5} fill="none" strokeDasharray="16 12" />
        </g>
        <rect x={J - 16} y={Y - 16} width={32} height={32} fill={C.fg} transform={`rotate(45 ${J} ${Y})`} opacity={draw > 0.38 ? 1 : 0} />
      </svg>
      <Token at={rel("world") - 6} left={X1 + 10} top={UP - 110} name="cA_YES" color={C.a} lineAt={rel("One")} line={<>Pays 1 USDC <Em color={C.aSoft}>if A happens</Em></>} />
      <Token at={rel("world") - 2} left={X1 + 10} top={DN - 110} name="cA_NO" color={C.n} dashed lineAt={rel("other,")} line={<>Pays 1 USDC <Em color={C.nSoft}>if it doesn't</Em></>} />
      <In at={rel("doesn't.") + 6} style={{ position: "absolute", left: 160, top: 900, fontFamily: mono, fontSize: 22, color: C.faint, letterSpacing: "0.04em" }}>
        vault USDC = cA_YES supply = cA_NO supply · merge back any time
      </In>
    </Fill>
  );
};

/** One market for B in each world. */
const World: React.FC<{ at: number; left: number; color: string; soft: string; dashed?: boolean; token: string; title: string; v: number; countAt: number }> = ({ at, left, color, soft, dashed, token, title, v, countAt }) => (
  <Panel at={at} left={left} top={380} width={760} accent={dashed ? undefined : color} style={dashed ? { borderTop: `3px dashed ${color}` } : undefined}>
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      <Label color={color}>{title}</Label>
      <Label>backed by {token}</Label>
    </div>
    <div style={{ fontSize: 30, marginTop: 18, color: C.muted }}>{strip(FEAT.b)}</div>
    <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginTop: 14 }}>
      <div style={{ fontSize: 120, letterSpacing: "-0.045em", lineHeight: 1, color: soft }}><Count to={v * 100} at={countAt} dur={40} decimals={1} suffix="%" /></div>
      <div style={{ fontFamily: mono, fontSize: 22, color: C.faint }}>YES</div>
    </div>
    <div style={{ marginTop: 26 }}><Bar v={v} at={countAt} color={color} width={700} height={16} dashed={dashed} /></div>
  </Panel>
);

export const Worlds: React.FC = () => {
  const { f, rel } = useCue("worlds");
  const badge = pop(f, rel("market") - 4);
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <div style={{ position: "absolute", left: 140, top: 96 }}>
        <In at={2}><Kicker>Pair #6 · Solana devnet · live prices</Kicker></In>
        <In at={6}>
          <div style={{ display: "grid", gridTemplateColumns: "110px auto", alignItems: "baseline", marginTop: 30, rowGap: 8 }}>
            <span style={{ fontFamily: mono, fontSize: 20, letterSpacing: "0.16em", color: C.a }}>IF</span>
            <span style={{ fontSize: 56, letterSpacing: "-0.03em" }}>{strip(FEAT.a)}</span>
            <span style={{ fontFamily: mono, fontSize: 20, letterSpacing: "0.16em", color: C.faint }}>THEN</span>
            <span style={{ fontSize: 40, letterSpacing: "-0.02em", color: C.muted }}>{strip(FEAT.b)}</span>
          </div>
        </In>
      </div>
      <World at={rel("token") - 4} left={140} color={C.a} soft={C.aSoft} token="cA_YES" title="B if A happens" v={FEAT.pBA} countAt={rel("Two")} />
      <World at={rel("token")} left={1020} color={C.n} soft={C.nSoft} dashed token="cA_NO" title="B if A doesn't" v={FEAT.pBNA} countAt={rel("Two") + 6} />
      <div style={{
        position: "absolute", left: 0, right: 0, top: 860, display: "flex", justifyContent: "center",
        opacity: Math.min(1, badge * 1.3), transform: `translateY(${(1 - badge) * 20}px)`,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 26px", border: `1px solid ${C.lineStrong}`, background: C.raised }}>
          <Img src={staticFile("logos/predict.png")} style={{ height: 34 }} />
          <span style={{ fontSize: 28 }}>Both priced by the PREDICT pm-AMM</span>
          <span style={{ fontFamily: mono, fontSize: 18, color: C.faint }}>GV1F…N16y</span>
        </div>
      </div>
    </Fill>
  );
};

/** "B in each world": the two bars and the gap between them. */
export const Lift: React.FC = () => {
  const { f, rel } = useCue("lift");
  const H = 600, base = 880, top = base - H;
  const yA = base - H * FEAT.pBA, yN = base - H * FEAT.pBNA;
  const grow = easeIn(f, 0, 30);
  const br = easeIn(f, rel("gap") - 2, 26);
  const big = pop(f, rel("seventy"));
  const lift = FEAT.lift * 100;
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <In at={2} style={{ position: "absolute", left: 140, top: 110 }}><Label size={16}>B in each world · pair #6</Label></In>
      <svg width={1100} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={200} x2={920} y1={base - H * t} y2={base - H * t} stroke={C.line} strokeWidth={1.5} />
            <text x={186} y={base - H * t + 6} textAnchor="end" fill={C.faint} fontFamily={mono} fontSize={18}>{t * 100}</text>
          </g>
        ))}
        <rect x={240} width={300} y={base - (base - yA) * grow} height={(base - yA) * grow} fill={`${C.a}33`} stroke={C.a} strokeWidth={3} />
        <rect x={580} width={300} y={base - (base - yN) * grow} height={(base - yN) * grow} fill={`${C.n}1f`} stroke={C.n} strokeWidth={3} strokeDasharray="12 9" />
        <text x={390} y={base + 40} textAnchor="middle" fill={C.a} fontFamily={mono} fontSize={22}>B | A {pct(FEAT.pBA)}</text>
        <text x={730} y={base + 40} textAnchor="middle" fill={C.n} fontFamily={mono} fontSize={22}>B | not A {pct(FEAT.pBNA)}</text>
        <g opacity={br}>
          <line x1={540} x2={960} y1={yA} y2={yA} stroke={C.fg} strokeWidth={2} strokeDasharray="4 6" />
          <line x1={880} x2={960} y1={yN} y2={yN} stroke={C.fg} strokeWidth={2} strokeDasharray="4 6" />
          <line x1={960} x2={960} y1={yA} y2={yA + (yN - yA) * br} stroke={C.fg} strokeWidth={4} />
          <line x1={948} x2={972} y1={yA} y2={yA} stroke={C.fg} strokeWidth={4} />
          <line x1={948} x2={972} y1={yN} y2={yN} stroke={C.fg} strokeWidth={4} opacity={br > 0.95 ? 1 : 0} />
        </g>
      </svg>
      <div style={{ position: "absolute", left: 1080, top: top + 20, width: 720 }}>
        <In at={rel("lift:") - 2}><Label color={C.yes} size={18}>Lift</Label></In>
        <div style={{ fontFamily: serif, fontStyle: "italic", fontSize: 220, lineHeight: 1, color: C.yes, letterSpacing: "-0.02em", marginTop: 10, opacity: easeIn(f, rel("lift:"), 14), transform: `scale(${1 + 0.06 * big * (1 - easeIn(f, rel("seventy") + 8, 20))})`, transformOrigin: "0 50%" }}>
          +<Count to={lift} at={rel("lift:")} dur={50} decimals={1} /><span style={{ fontSize: 90 }}> pp</span>
        </div>
        <In at={rel("how") - 2} style={{ fontSize: 40, lineHeight: 1.25, marginTop: 30, letterSpacing: "-0.02em" }}>
          How much the market thinks <span style={{ color: C.a }}>A</span> moves <span>B</span>.
        </In>
        <In at={rel("how") + 10} style={{ fontFamily: mono, fontSize: 24, color: C.faint, marginTop: 28 }}>
          P(B | A) − P(B | not A)
        </In>
      </div>
    </Fill>
  );
};

/** The Sequitur ticket: same trade, but the wrong-world case is a refund. Figures from the recorded trade. */
export const Refund: React.FC = () => {
  const { f, rel } = useCue("refund");
  const ink = C.paperInk;
  const draw = easeIn(f, 6, 40);
  const hi = rel("doesn't");
  const stamp = pop(f, rel("one.") - 2);
  const X0 = 300, J = 520, X1 = 700;
  return (
    <Fill bg={C.paper} color={ink} grid="rgba(23,23,26,0.07)">
      <In at={2} style={{ position: "absolute", left: 140, top: 120 }}><Kicker color={C.paperMuted} dot={C.aPaper}>The same $25, on Sequitur</Kicker></In>
      <div style={{ position: "absolute", left: 140, top: 430, fontFamily: mono, fontSize: 30 }}>$25</div>
      <svg width={1000} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <defs><clipPath id="refclip"><rect x={0} y={0} width={X0 + (X1 - X0) * draw} height={1080} /></clipPath></defs>
        <g clipPath="url(#refclip)">
          <path d={`M${X0 - 70} 450H${J}`} stroke={ink} strokeWidth={4} />
          <path d={`M${J} 450L${J + 90} 340H${X1}`} stroke={C.aPaper} strokeWidth={4} fill="none" />
          <path d={`M${J} 450L${J + 90} 560H${X1}`} stroke={C.nPaper} strokeWidth={4} fill="none" strokeDasharray="12 9" />
        </g>
        <rect x={J - 11} y={439} width={22} height={22} fill={ink} transform={`rotate(45 ${J} 450)`} opacity={draw > 0.5 ? 1 : 0} />
      </svg>
      <In at={rel("Trade")} style={{ position: "absolute", left: X1 + 20, top: 316 }}>
        <div style={{ fontFamily: mono, fontSize: 24, color: C.aPaper }}>25 cA_YES</div>
        <div style={{ fontSize: 26, marginTop: 4 }}>buys B YES</div>
      </In>
      <In at={rel("keep")} style={{ position: "absolute", left: X1 + 20, top: 536 }}>
        <div style={{ fontFamily: mono, fontSize: 24, color: C.nPaper }}>25 cA_NO</div>
        <div style={{ fontSize: 26, marginTop: 4 }}>kept for you</div>
      </In>
      <div style={{ position: "absolute", left: 140, top: 720, width: 840, fontSize: 52, letterSpacing: "-0.03em", lineHeight: 1.12 }}>
        <Words text="If A doesn't happen, your stake comes back in full." at={rel("If")} every={4} accent={{ "full.": C.yesPaper }} />
      </div>
      <Panel at={4} left={1080} top={170} width={680} paper>
        <Label color={C.paperMuted}>Sequitur · Buy B YES · if A happens</Label>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 16, marginBottom: 12 }}>
          <div style={{ fontSize: 34 }}>Stake</div><div style={{ fontSize: 34, fontVariantNumeric: "tabular-nums" }}>$25.00</div>
        </div>
        <Row at={14} k="Avg price / share" v="$0.668" muted={C.paperMuted} size={24} />
        <Row at={18} k="Shares" v="37.44" muted={C.paperMuted} size={24} />
        <div style={{ height: 1, background: C.paperLine, margin: "10px 0" }} />
        <Row at={24} k="Pays if A happens, B YES" v={<>$37.44 <span style={{ color: C.yesPaper }}>+$12.44</span></>} muted={C.paperMuted} size={24} />
        <Row at={28} k="If A happens, B NO" v="−$25.00" color={C.noPaper} muted={C.paperMuted} size={24} />
        <Row at={32} hi={hi} hiColor={C.yesPaper} k="If A doesn't happen" v="$25.00 refunded" color={C.yesPaper} muted={ink} size={24} />
        <div style={{ height: 1, background: C.paperLine, margin: "10px 0" }} />
        <Row at={36} k="PREDICT fee (2%)" v="$0.50" muted={C.paperMuted} size={22} />
      </Panel>
      <div style={{
        position: "absolute", left: 1460, top: 790, padding: "10px 20px", border: `3px solid ${C.yesPaper}`, color: C.yesPaper,
        fontFamily: mono, fontSize: 26, letterSpacing: "0.14em", opacity: Math.min(1, stamp * 1.2), transform: `rotate(-6deg) scale(${1.6 - 0.6 * stamp})`,
      }}>REDEEMS 1:1</div>
    </Fill>
  );
};

