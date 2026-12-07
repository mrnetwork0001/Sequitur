import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, mono, sans, serif } from "./theme";
import { Crosses, Fork, Icon } from "./scenes/common";
import onchain from "../data/onchain.json";

const F = onchain.feature;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const tick = (s: string) => s.replace(/ at expiry$/, "").replace(" above ", " > ");

/** One world's price for B, as on the landing page: solid ember for A, dashed tide for not A. */
const World: React.FC<{ label: string; v: number; color: string; dashed?: boolean }> = ({ label, v, color, dashed }) => (
  <div style={{
    width: 430, padding: "22px 28px", boxSizing: "border-box", background: dashed ? "rgba(134,180,220,0.06)" : "rgba(240,160,90,0.08)",
    border: `2px ${dashed ? "dashed" : "solid"} ${color}`,
  }}>
    <div style={{ fontFamily: mono, fontSize: 22, letterSpacing: "0.14em", color }}>{label}</div>
    <div style={{ fontSize: 112, letterSpacing: "-0.05em", lineHeight: 1, marginTop: 8 }}>{pct(v)}</div>
    <div style={{ height: 10, background: "rgba(255,255,255,0.07)", marginTop: 16 }}>
      <div style={{ width: `${v * 100}%`, height: "100%", background: dashed ? `repeating-linear-gradient(135deg, ${color} 0 8px, transparent 8px 14px)` : color }} />
    </div>
  </div>
);

const MARKS: [string, string][] = [
  ["claude.svg", "Claude"], ["openai.svg", "Codex"], ["cursor.svg", "Cursor"], ["grok.svg", "Grok"], ["antigravity.svg", "Antigravity"], ["telegram.svg", "Telegram"],
];

/** Thumbnail: the line, one real pair priced in two worlds, and who can trade it. */
export const Poster: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg, fontFamily: sans, color: C.fg }}>
    <Crosses color="rgba(236,235,229,0.05)" />
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 78% 45%, rgba(240,160,90,0.13), transparent 55%)" }} />

    <div style={{ position: "absolute", left: 110, top: 92, display: "flex", alignItems: "center", gap: 22 }}>
      <Icon size={72} />
      <span style={{ fontSize: 54, fontWeight: 500, letterSpacing: "-0.04em" }}>Sequitur</span>
      <span style={{ marginLeft: 18, fontFamily: mono, fontSize: 24, letterSpacing: "0.14em", color: "#1a1009", background: C.a, padding: "10px 16px" }}>DEMO · 3 MIN</span>
    </div>

    <div style={{ position: "absolute", left: 110, top: 300, fontSize: 176, lineHeight: 0.94, letterSpacing: "-0.055em" }}>
      If <span style={{ color: C.a }}>A</span>,<br />then B.
      <div style={{ fontFamily: serif, fontStyle: "italic", fontSize: 96, letterSpacing: "-0.02em", color: C.muted, marginTop: 26 }}>Trade what follows.</div>
    </div>

    {/* one real pair, read from chain */}
    <div style={{ position: "absolute", left: 1010, top: 150, width: 800 }}>
      <div style={{ fontSize: 30, lineHeight: 1.45, color: C.muted }}>
        <span style={{ fontFamily: mono, fontSize: 22, color: C.a, marginRight: 14 }}>IF</span>{tick(F.a)}<br />
        <span style={{ fontFamily: mono, fontSize: 22, color: C.faint, marginRight: 14 }}>THEN</span>{tick(F.b)}
      </div>
      <div style={{ position: "relative", height: 560, marginTop: 34 }}>
        <div style={{ position: "absolute", left: -20, top: 150 }}><Fork size={300} stroke={1.25} /></div>
        <div style={{ position: "absolute", left: 340, top: 0 }}><World label="B · IF A HAPPENS" v={F.pBA} color={C.a} /></div>
        <div style={{ position: "absolute", left: 340, top: 300 }}><World label="B · IF IT DOESN'T" v={F.pBNA} color={C.n} dashed /></div>
      </div>
      <div style={{ marginTop: 6, fontFamily: mono, fontSize: 24, letterSpacing: "0.08em", color: C.faint }}>
        PAIR #{F.id} · LIFT <span style={{ color: C.fg }}>+{Math.round(F.lift * 100)} PP</span> · REFUND IF A FAILS
      </div>
    </div>

    {/* bottom left only: the bottom right corner is where players put the duration */}
    <div style={{ position: "absolute", left: 110, bottom: 84, display: "flex", alignItems: "center", gap: 30 }}>
      <span style={{ fontFamily: mono, fontSize: 22, letterSpacing: "0.14em", color: C.faint }}>WORKS WITH</span>
      {MARKS.map(([src, name]) => (
        <Img key={name} src={staticFile(`logos/${src}`)} style={{ width: 46, height: 46, objectFit: "contain" }} />
      ))}
      <span style={{ width: 1, height: 40, background: C.lineStrong, margin: "0 6px" }} />
      <Img src={staticFile("logos/solana.svg")} style={{ height: 34 }} />
      <Img src={staticFile("logos/predict.png")} style={{ height: 44, borderRadius: 6 }} />
      <Img src={staticFile("logos/pyth.png")} style={{ height: 44, borderRadius: 6 }} />
    </div>
  </AbsoluteFill>
);
