import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import { C, mono, serif } from "../theme";
import { clamp, expo, pop } from "../ui/motion";
import { Words } from "../ui/Words";
import { Em, Fill, Fork, Icon, In, Kicker, Label, Panel, Row, easeIn, useCue } from "./common";

/** "If the Fed cuts rates, does the S&P close higher?" set as an IF / THEN market header. */
export const Open: React.FC = () => {
  const { f, rel } = useCue("open");
  const tag = easeIn(f, rel("The"), 20);
  const lift = interpolate(f, [rel("The") - 6, rel("The") + 18], [0, -70], { ...clamp, easing: expo });
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <div style={{ position: "absolute", left: 220, top: 300, transform: `translateY(${lift}px)` }}>
        <In at={2}><Kicker>A question worth trading</Kicker></In>
        <div style={{ display: "grid", gridTemplateColumns: "150px auto", alignItems: "baseline", rowGap: 18, marginTop: 44 }}>
          <div style={{ fontFamily: mono, fontSize: 26, letterSpacing: "0.16em", color: C.a, opacity: tag }}>IF</div>
          <div style={{ fontSize: 100, letterSpacing: "-0.035em", lineHeight: 1.04 }}>
            <Words text="the Fed cuts rates," at={rel("the")} every={4} />
          </div>
          <div style={{ fontFamily: mono, fontSize: 26, letterSpacing: "0.16em", color: C.faint, opacity: tag }}>THEN</div>
          <div style={{ fontSize: 100, letterSpacing: "-0.035em", lineHeight: 1.04, color: C.fg }}>
            <Words text="does the S&P close higher?" at={rel("does")} every={6} />
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 370, top: 720, fontSize: 46, letterSpacing: "-0.02em", color: C.muted }}>
        <Words text="The questions people care about are conditional." at={rel("The")} every={6} accent={{ "conditional.": C.a }} serifScale={1.25} />
      </div>
      <div style={{ position: "absolute", left: 1480, top: 610, opacity: easeIn(f, rel("conditional."), 20) }}>
        <Fork size={240} p={easeIn(f, rel("conditional.") - 4, 40)} stroke={1.1} />
      </div>
    </Fill>
  );
};

/** Two worlds flow into one market, which prints one blended price. */
export const Problem: React.FC = () => {
  const { f, rel } = useCue("problem");
  const draw = easeIn(f, rel("A") - 4, 50);
  const hiA = easeIn(f, rel("one", 1), 12) * (1 - easeIn(f, rel("and") , 12));
  const hiN = easeIn(f, rel("one", 2), 12);
  const ink = C.paperInk;
  // stream geometry (px): two worlds converge at J, then one line into the market card
  const J = { x: 1010, y: 610 };
  return (
    <Fill bg={C.paper} color={ink} grid="rgba(23,23,26,0.07)">
      <div style={{ position: "absolute", left: 140, top: 110, fontSize: 62, letterSpacing: "-0.03em", lineHeight: 1.1, width: 1640 }}>
        <Words text="A prediction market prices one event at a time." at={rel("a")} every={3} accent={{ "one": C.aPaper }} />
      </div>
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        <defs><clipPath id="streams"><rect x={0} y={0} width={200 + (J.x - 200) * draw} height={1080} /></clipPath></defs>
        <g clipPath="url(#streams)">
          <path d={`M200 400 C 600 400, 760 610, ${J.x} ${J.y}`} stroke={C.aPaper} strokeWidth={4 + hiA * 3} fill="none" />
          <path d={`M200 820 C 600 820, 760 610, ${J.x} ${J.y}`} stroke={C.nPaper} strokeWidth={4 + hiN * 3} fill="none" strokeDasharray="14 10" />
        </g>
        <path d={`M${J.x} ${J.y} H1180`} stroke={ink} strokeWidth={4} strokeDasharray={170} strokeDashoffset={170 * (1 - easeIn(f, rel("blends") - 6, 20))} />
        <circle cx={J.x} cy={J.y} r={9} fill={ink} opacity={easeIn(f, rel("blends") - 8, 8)} />
      </svg>
      <div style={{ position: "absolute", left: 200, top: 330, opacity: draw, transform: `scale(${1 + hiA * 0.06})`, transformOrigin: "0 100%" }}>
        <Label color={C.aPaper} size={18}>World 1 · A happens</Label>
        <div style={{ fontSize: 34, marginTop: 6 }}>B is likely: <b style={{ fontWeight: 500 }}>80%</b></div>
      </div>
      <div style={{ position: "absolute", left: 200, top: 860, opacity: draw, transform: `scale(${1 + hiN * 0.06})`, transformOrigin: "0 0" }}>
        <Label color={C.nPaper} size={18}>World 2 · A doesn't</Label>
        <div style={{ fontSize: 34, marginTop: 6 }}>B is unlikely: <b style={{ fontWeight: 500 }}>30%</b></div>
      </div>
      <Panel at={rel("market", 1) - 4} left={1180} top={450} width={560} paper accent={ink}>
        <Label color={C.paperMuted}>Market B · one price</Label>
        <div style={{ fontSize: 36, marginTop: 14, letterSpacing: "-0.02em" }}>S&amp;P closes higher</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: 20 }}>
          <div style={{ fontSize: 110, letterSpacing: "-0.04em", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>52%</div>
          <div style={{ fontFamily: serif, fontStyle: "italic", fontSize: 34, color: C.paperMuted, opacity: easeIn(f, rel("blends"), 16) }}>a blend of both</div>
        </div>
      </Panel>
    </Fill>
  );
};

/** The plain-market ticket: you pay for both worlds, and A not happening doesn't save you. */
export const Pain: React.FC = () => {
  const { f, rel } = useCue("pain");
  const ink = C.paperInk;
  const strike = easeIn(f, rel("don't") , 18);
  const risk = rel("never");
  const stamp = pop(f, rel("line."));
  return (
    <Fill bg={C.paper} color={ink} grid="rgba(23,23,26,0.07)">
      <div style={{ position: "absolute", left: 140, top: 250, width: 820, fontSize: 76, letterSpacing: "-0.035em", lineHeight: 1.06 }}>
        <Words text="You pay for a world you don't believe in." at={rel("you")} every={4} accent={{ "don't": C.noPaper }} />
        <div style={{ marginTop: 60, fontSize: 40, color: C.paperMuted, letterSpacing: "-0.02em", lineHeight: 1.25 }}>
          <Words text="If A never happens, your money is still on the line." at={rel("if")} every={4} accent={{ "line.": C.noPaper }} />
        </div>
      </div>
      <Panel at={4} left={1080} top={200} width={680} paper>
        <Label color={C.paperMuted}>A plain market · Buy B YES</Label>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 16 }}>
          <div style={{ fontSize: 34 }}>Stake</div><div style={{ fontSize: 34, fontVariantNumeric: "tabular-nums" }}>$25.00</div>
        </div>
        <div style={{ marginTop: 18, fontSize: 22, color: C.paperMuted }}>Price paid: 52¢, priced from</div>
        <div style={{ display: "flex", gap: 14, marginTop: 10 }}>
          <div style={{ flex: 1, padding: "12px 16px", border: `1.5px solid ${C.aPaper}`, color: C.aPaper, fontSize: 22 }}>A happens · 80%</div>
          <div style={{ flex: 1, padding: "12px 16px", border: `1.5px dashed ${C.nPaper}`, color: C.nPaper, fontSize: 22, position: "relative" }}>
            A doesn't · 30%
            <div style={{ position: "absolute", left: 10, right: 10, top: "50%", height: 3, background: C.noPaper, transform: `scaleX(${strike})`, transformOrigin: "0 50%" }} />
          </div>
        </div>
        <div style={{ height: 1, background: C.paperLine, margin: "24px 0 8px" }} />
        <Row at={rel("And") - 6} k="If A happens, B YES" v="+$23.08" color={C.yesPaper} muted={C.paperMuted} size={24} />
        <Row at={rel("And") - 2} k="If A happens, B NO" v="−$25.00" color={C.noPaper} muted={C.paperMuted} size={24} />
        <Row at={risk} hi={risk + 6} hiColor={C.noPaper} k="If A doesn't happen" v="still at risk" color={C.noPaper} muted={ink} size={24} />
      </Panel>
      <div style={{
        position: "absolute", left: 1440, top: 760, padding: "10px 20px", border: `3px solid ${C.noPaper}`, color: C.noPaper,
        fontFamily: mono, fontSize: 26, letterSpacing: "0.14em", opacity: Math.min(1, stamp * 1.2), transform: `rotate(-6deg) scale(${1.6 - 0.6 * stamp})`,
      }}>NO REFUND</div>
    </Fill>
  );
};

/** The reveal: the fork draws, then the name. */
export const Turn: React.FC = () => {
  const { f, rel, dur } = useCue("turn");
  const p = pop(f, 0);
  return (
    <Fill bg={C.a} color="#1a1009">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 34 }}>
        <div style={{ transform: `scale(${0.7 + 0.3 * p})`, opacity: Math.min(1, p * 1.4) }}>
          <Icon size={200} p={easeIn(f, 2, 26)} />
        </div>
        <div style={{ fontSize: 150, fontWeight: 500, letterSpacing: "-0.05em", lineHeight: 1 }}>
          <Words text="Sequitur" at={rel("Sequitur.")} every={1} />
        </div>
        <div style={{ fontFamily: serif, fontStyle: "italic", fontSize: 70, letterSpacing: "-0.01em", opacity: easeIn(f, rel("Trade") - 2, 16), transform: `translateY(${(1 - easeIn(f, rel("Trade") - 2, 16)) * 20}px)` }}>
          Trade what follows.
        </div>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, background: "#1a1009", transform: `scaleX(${f / dur})`, transformOrigin: "0 50%", opacity: 0.25 }} />
    </Fill>
  );
};

