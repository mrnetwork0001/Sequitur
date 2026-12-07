import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, mono, serif } from "../theme";
import { pop } from "../ui/motion";
import { Words } from "../ui/Words";
import { D, Fill, Icon, In, Label, easeIn, short, useCue } from "./common";

/** Why it holds: three plain claims and the escrow rule. */
export const Why: React.FC = () => {
  const { f, rel } = useCue("why");
  const ink = C.paperInk;
  const claims: [number, string, string][] = [
    [rel("No"), "No new market maker.", "Prices come from the PREDICT pm-AMM"],
    [rel("No", 1), "No admin withdraw.", "split, merge, redeem: the only paths that move money"],
    [rel("One"), "One small escrow on PREDICT.", `Anchor program ${short(D.programId)}`],
  ];
  const eq = rel("every");
  const m = pop(f, rel("burn.") - 2);
  return (
    <Fill bg={C.paper} color={ink} grid="rgba(23,23,26,0.07)">
      <div style={{ position: "absolute", left: 140, top: 150 }}>
        {claims.map(([at, head, note], i) => (
          <In key={i} at={at - 2} style={{ marginBottom: 40 }}>
            <div style={{ fontSize: 76, letterSpacing: "-0.035em", lineHeight: 1.05 }}>{head}</div>
            <div style={{ fontFamily: mono, fontSize: 22, color: C.paperMuted, marginTop: 10 }}>{note}</div>
          </In>
        ))}
      </div>
      <In at={eq - 2} style={{ position: "absolute", left: 140, top: 760, width: 1640 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 26, padding: "26px 32px", background: C.paperPanel, border: `1px solid ${C.paperLine}`, boxShadow: "0 24px 60px rgba(40,30,10,0.12)" }}>
          <Label color={C.paperMuted} size={16} style={{ width: 240 }}>Every payout</Label>
          <div style={{ fontFamily: mono, fontSize: 30, color: C.yesPaper }}>+25 USDC paid</div>
          <div style={{ fontFamily: serif, fontStyle: "italic", fontSize: 40, color: C.paperMuted, transform: `scale(${0.8 + 0.2 * m})`, opacity: easeIn(f, rel("matched") - 2, 12) }}>matched by</div>
          <div style={{ fontFamily: mono, fontSize: 30, color: C.noPaper, opacity: easeIn(f, rel("burn.") - 4, 12) }}>−25 cA tokens burned</div>
          <div style={{ marginLeft: "auto", fontFamily: mono, fontSize: 18, color: C.paperFaint, opacity: easeIn(f, rel("burn.") + 8, 14) }}>same instruction</div>
        </div>
      </In>
    </Fill>
  );
};

/** End card. */
export const Close: React.FC = () => {
  const { f, rel } = useCue("close");
  const btn = pop(f, rel("Try") - 4);
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 34, transform: `translateY(${(1 - easeIn(f, 0, 30)) * 20}px)` }}>
          <Icon size={132} p={easeIn(f, 0, 30)} />
          <div style={{ fontSize: 150, fontWeight: 500, letterSpacing: "-0.05em", lineHeight: 1 }}><Words text="Sequitur" at={rel("Sequitur.")} every={1} /></div>
        </div>
        <div style={{ fontSize: 76, letterSpacing: "-0.035em", marginTop: 40 }}>
          <Words text="If A, then B." at={rel("If")} every={8} accent={{ "A,": C.a }} serifScale={1.15} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 28, marginTop: 60, opacity: Math.min(1, btn * 1.3), transform: `translateY(${(1 - btn) * 20}px)` }}>
          <div style={{ background: C.fg, color: C.bg, fontSize: 32, padding: "18px 30px", fontWeight: 500 }}>Try a live round, free</div>
          <div style={{ fontFamily: mono, fontSize: 36, color: C.fg, opacity: easeIn(f, rel("at") - 2, 14) }}>{D.site.replace("https://", "")}</div>
        </div>
      </AbsoluteFill>
      <In at={rel("app.") + 4} style={{ position: "absolute", left: 0, right: 0, bottom: 90, display: "flex", justifyContent: "center", gap: 46, alignItems: "center", fontFamily: mono, fontSize: 20, color: C.faint, letterSpacing: "0.08em" }}>
        <span>LIVE ON SOLANA DEVNET</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12 }}><Img src={staticFile("logos/predict.png")} style={{ height: 26 }} />PREDICT PM-AMM</span>
        <span style={{ display: "flex", alignItems: "center", gap: 12 }}><Img src={staticFile("logos/pyth.png")} style={{ height: 26 }} />RESOLVED BY PYTH</span>
        <span>MIT LICENSED</span>
      </In>
    </Fill>
  );
};
