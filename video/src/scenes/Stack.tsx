import React from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { C, mono, serif } from "../theme";
import { pop } from "../ui/motion";
import { Fill, Icon, In, Kicker, Label, easeIn, useCue } from "./common";

/** One layer of the stack: a real logo, a name, what the layer does. */
const Layer: React.FC<{ at: number; noteAt: number; top: number; logo: React.ReactNode; name: string; note: React.ReactNode; role: string; accent: string; hi?: number }> = ({ at, noteAt, top, logo, name, note, role, accent, hi = 0 }) => {
  const f = useCurrentFrame();
  const p = pop(f, at);
  const o = Math.min(1, p * 1.3);
  return (
    <div style={{
      position: "absolute", left: 220, top, width: 1480, height: 170, display: "flex", alignItems: "center", gap: 40, padding: "0 44px", boxSizing: "border-box",
      background: C.panel, border: `1px solid ${C.lineStrong}`, borderLeft: `4px solid ${accent}`,
      boxShadow: hi ? `0 0 0 1px ${accent}, 0 30px 80px rgba(0,0,0,0.5), 0 0 80px ${accent}33` : "0 30px 80px rgba(0,0,0,0.5)",
      opacity: o, transform: `translateY(${(1 - p) * 60}px)`,
    }}>
      <div style={{ width: 104, height: 104, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{logo}</div>
      <div style={{ width: 520, flexShrink: 0 }}>
        <Label color={accent} size={15}>{role}</Label>
        <div style={{ fontSize: 58, letterSpacing: "-0.035em", marginTop: 6, lineHeight: 1 }}>{name}</div>
      </div>
      <div style={{ fontSize: 30, color: C.muted, lineHeight: 1.3, opacity: easeIn(f, noteAt - 2, 16), transform: `translateX(${(1 - easeIn(f, noteAt - 2, 16)) * 20}px)` }}>{note}</div>
    </div>
  );
};

export const Stack: React.FC = () => {
  const { f, rel } = useCue("stack");
  const hi = easeIn(f, rel("condition.") - 2, 14);
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <In at={2} style={{ position: "absolute", left: 220, top: 110 }}><Kicker>What it is built on</Kicker></In>
      <Layer
        at={rel("Sequitur") - 4} noteAt={rel("adds")} top={250} accent={C.a} role="The condition layer" name="Sequitur" hi={hi}
        logo={<Icon size={104} />}
        note={<>Adds the condition: <span style={{ fontFamily: serif, fontStyle: "italic", fontSize: "1.15em", color: C.fg }}>if <span style={{ color: C.a }}>A</span>, then B</span></>}
      />
      <Layer
        at={rel("PREDICT") - 4} noteAt={rel("market")} top={460} accent="#1fd38a" role="Prices every market" name="PREDICT pm-AMM"
        logo={<Img src={staticFile("logos/predict.png")} style={{ width: 104, height: 104, borderRadius: 18 }} />}
        note="A market maker built for prediction markets"
      />
      <Layer
        at={rel("Solana,") - 4} noteAt={rel("Solana,") + 10} top={670} accent="#9945ff" role="Settles every trade" name="Solana"
        logo={<Img src={staticFile("logos/solana.svg")} style={{ width: 96 }} />}
        note={<>Fast, low-cost settlement <span style={{ fontFamily: mono, fontSize: 22, color: C.faint, marginLeft: 10 }}>live on devnet</span></>}
      />
    </Fill>
  );
};
