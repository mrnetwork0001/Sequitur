import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, mono, sans, serif } from "./theme";
import { Crosses, Fork, Icon } from "./scenes/common";
import onchain from "../data/onchain.json";

/** Thumbnail: the fork, the name, the line. */
export const Poster: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg, fontFamily: sans, color: C.fg }}>
    <Crosses color="rgba(236,235,229,0.05)" />
    <div style={{ position: "absolute", left: 130, top: 110, display: "flex", alignItems: "center", gap: 22 }}>
      <Icon size={80} />
      <span style={{ fontSize: 60, fontWeight: 500, letterSpacing: "-0.04em" }}>Sequitur</span>
    </div>
    <div style={{ position: "absolute", left: 130, top: 330, fontSize: 168, lineHeight: 0.96, letterSpacing: "-0.055em" }}>
      If <span style={{ color: C.a }}>A</span>, then B.<br />
      <span style={{ fontFamily: serif, fontStyle: "italic", fontSize: 150, letterSpacing: "-0.02em", color: C.muted }}>Trade what follows.</span>
    </div>
    <div style={{ position: "absolute", right: 120, top: 260 }}><Fork size={560} stroke={1.05} /></div>
    <div style={{ position: "absolute", left: 130, bottom: 110, display: "flex", gap: 40, alignItems: "center", fontFamily: mono, fontSize: 26, color: C.faint, letterSpacing: "0.06em" }}>
      <span style={{ color: C.fg }}>{onchain.site.replace("https://", "")}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 12 }}><Img src={staticFile("logos/predict.png")} style={{ height: 32 }} />PREDICT pm-AMM</span>
      <span style={{ display: "flex", alignItems: "center", gap: 12 }}><Img src={staticFile("logos/pyth.png")} style={{ height: 32 }} />Pyth</span>
      <span>Solana devnet</span>
    </div>
  </AbsoluteFill>
);
