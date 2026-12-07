import React from "react";
import { interpolate } from "remotion";
import { C, mono } from "../theme";
import { clamp, pop } from "../ui/motion";
import { Browser } from "../ui/Footage";
import { Count } from "../ui/Count";
import { D, Fill, In, Kicker, Label, easeIn, short, useCue } from "./common";
import traction from "../../data/traction.json";

const TR = traction;

const URL = "onsequitur.vercel.app";
const BW = 1440, BL = 240, BT = 74;

/** Landing -> "Try a live round, free" -> funded test wallet. */
export const Try: React.FC = () => {
  const { rel } = useCue("try");
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.04)">
      <Browser name="trade" url={URL} width={BW} left={BL} top={BT} enter={0} cams={[
        { f: 0, z: 1 }, { f: 22, rect: { x: 128, y: 723, w: 172, h: 44 }, z: 1.9 }, { f: 48, rect: { x: 128, y: 723, w: 172, h: 44 }, z: 1.9 },
        { f: 84, z: 1 }, { f: 118, z: 1 }, { f: 150, rect: { x: 1243, y: 803, w: 338, h: 77 }, z: 1.9 },
      ]} />
      <Tag at={rel("tap.") - 4} out={rel("A") + 4} left={BL + 40} top={BT + 70}>1 tap · no install · no sign-up</Tag>
      <Tag at={rel("funded") - 2} left={BL + 40} top={BT + 70} color={C.yes}>1,000 test USDC · devnet</Tag>
    </Fill>
  );
};

const Tag: React.FC<{ at: number; out?: number; left: number; top: number; children: React.ReactNode; color?: string }> = ({ at, out, left, top, children, color = C.a }) => (
  <In at={at} out={out} style={{ position: "absolute", left, top }}>
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 20px", background: "rgba(10,10,11,0.86)", border: `1px solid ${color}66`, fontFamily: mono, fontSize: 22, color, letterSpacing: "0.06em", boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
      <span style={{ width: 8, height: 8, background: color, transform: "rotate(45deg)" }} />{children}
    </div>
  </In>
);

/** The trade ticket on a live round: world, side, stake 25, quote, the large-order warning. */
export const Trade: React.FC = () => {
  const { rel } = useCue("trade");
  const world = { x: 1144, y: 385, w: 313, h: 125 };
  const rows = { x: 1144, y: 595, w: 313, h: 205 };
  const warn = { x: 1144, y: 558, w: 313, h: 152 };
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.04)">
      <Browser name="trade" url={`${URL}/markets/26`} width={BW} left={BL} top={BT} startFrom={200} stopAt={470} enter={-30} cams={[
        { f: 0, rect: world, z: 1.9 }, { f: 64, rect: world, z: 1.9 }, { f: 92, rect: rows, z: 1.75 }, { f: 188, rect: rows, z: 1.75 },
        { f: 228, rect: warn, z: 1.75 },
      ]} />
      <Tag at={rel("payout,") - 4} out={rel("warns") - 8} left={BL + 40} top={BT + 70}>payout · refund · fee, before you sign</Tag>
      <Tag at={rel("warns")} left={BL + 40} top={BT + 70} color={C.warn}>thin pool: it suggests a size the pool can take</Tag>
    </Fill>
  );
};

/** Pair #5 on the live app, the run's timeline, then the memo on Explorer. */
export const Proof: React.FC = () => {
  const { f, rel } = useCue("proof");
  const P = D.pair5;
  const swap = rel("evidence") - 14;
  const t = (iso: string) => iso.slice(11, 16);
  const ev: [number, string, string, React.ReactNode, string][] = [
    [rel("created"), t(P.created), "Resolver bot", "Created the pair: two markets for B, one for A", C.fg],
    [rel("kept"), "", "Keeper bot", <>Gap to the blend <b style={{ fontWeight: 500 }}>{P.keeperGapBefore} → {P.keeperGapMid} → {P.keeperGapAfter} pp</b></>, C.fg],
    [rel("settled"), t(P.settledA), "A settled YES", <>Pyth SOL ${P.pythSol.toFixed(2)} &gt; $56</>, C.a],
    [rel("market"), t(P.settledB), "B settled YES", <>Pyth BTC ${P.pythBtc.toLocaleString("en-US", { maximumFractionDigits: 2 })} &gt; $42,650</>, C.yes],
    [rel("evidence"), "", "On chain", <>Each step carries a <span style={{ fontFamily: mono }}>sequitur:{"{…}"}</span> memo · {short(P.resolveATx)}</>, C.muted],
  ];
  const fadeA = interpolate(f, [swap, swap + 14], [1, 0], clamp);
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.04)">
      <In at={2} style={{ position: "absolute", left: 100, top: 70 }}><Kicker>Pair #5 · end to end on devnet · no manual step</Kicker></In>
      <div style={{ opacity: fadeA }}>
        <Browser name="pair5" url={`${URL}/markets/5`} width={1040} left={100} top={140} enter={0} cams={[{ f: 0, z: 1 }, { f: 70, z: 1 }, { f: 110, rect: "worlds", z: 1.35 }]} />
      </div>
      {f >= swap ? (
        <Browser name="memo" url="explorer.solana.com · devnet" width={1040} left={100} top={140} enter={swap} startFrom={100} hold={swap} cams={[{ f: swap, z: 1 }, { f: swap + 26, rect: "memo", z: 1.6 }]} />
      ) : null}
      <div style={{ position: "absolute", left: 1220, top: 150, width: 620 }}>
        {ev.map(([at, time, who, what, color], i) => {
          const p = easeIn(f, at - 4, 16);
          return (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "92px 1fr", columnGap: 18, paddingBottom: 30, opacity: p, transform: `translateX(${(1 - p) * 24}px)` }}>
              <div style={{ fontFamily: mono, fontSize: 20, color: C.faint, paddingTop: 4 }}>{time}</div>
              <div style={{ borderLeft: `2px solid ${color}`, paddingLeft: 20 }}>
                <Label color={color} size={15}>{who}</Label>
                <div style={{ fontSize: 26, marginTop: 6, lineHeight: 1.3, color: C.fg }}>{what}</div>
              </div>
            </div>
          );
        })}
      </div>
    </Fill>
  );
};

const res = (w: number) => (w === 1 ? "YES" : w === 2 ? "NO" : "…");
const tick = (s: string) => s.replace(/ at expiry$/, "").replace(" above ", " > ");

/** Devnet so far: what Sequitur brought to the pm-AMM, read from chain, plus the rounds. */
export const Rounds: React.FC = () => {
  const { f, rel } = useCue("rounds");
  const L = D.live;
  const rows = [{ id: L.pairId, a: L.a.title, b: L.b.title, open: true, aWon: 0, bWon: 0 }, ...D.recent.slice(0, 4).map((r) => ({ id: r.pairId, a: r.a.title, b: r.b.title, open: false, aWon: r.aWon, bWon: r.bWon }))];
  const blink = 0.55 + 0.45 * Math.sin(f / 5);
  const stats: [number, string, React.ReactNode][] = [
    [rel("markets"), "Markets opened on the pm-AMM", <Count to={TR.markets} at={rel("markets")} dur={30} />],
    [rel("markets") + 6, "Liquidity seeded into its pools", <><Count to={TR.liquidityUsdc} at={rel("markets") + 6} dur={34} /><Unit>USDC</Unit></>],
    [rel("pm-AMM,"), "Swaps · volume (team and bots)", <><Count to={TR.total.swaps} at={rel("pm-AMM,")} dur={24} /><Unit>·</Unit><Count to={TR.total.volumeUsdc} at={rel("pm-AMM,")} dur={30} /><Unit>USDC</Unit></>],
    [rel("pm-AMM,") + 6, "Fees paid to the pm-AMM (2%)", <><Count to={TR.total.feesUsdc} at={rel("pm-AMM,") + 6} dur={30} decimals={2} /><Unit>USDC</Unit></>],
    [rel("settled"), "Live rounds · settled", <><Count to={D.totals.rounds} at={rel("settled")} dur={24} /><Unit>·</Unit><span style={{ color: C.yes }}><Count to={D.totals.roundsSettled} at={rel("settled")} dur={24} /></span></>],
    [rel("settled") + 6, "Escrowed through Sequitur", <><Count to={D.totals.escrowedUsdc} at={rel("settled") + 6} dur={30} /><Unit>USDC</Unit></>],
  ];
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <In at={2} style={{ position: "absolute", left: 140, top: 96 }}><Kicker>On devnet so far · test USDC · read from chain</Kicker></In>
      <div style={{ position: "absolute", left: 140, top: 190, width: 820, display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 40, rowGap: 34 }}>
        {stats.map(([at, k, v], i) => (
          <In key={i} at={at - 4} style={{ borderTop: `1px solid ${C.lineStrong}`, paddingTop: 18 }}>
            <Label size={14}>{k}</Label>
            <div style={{ fontSize: 66, letterSpacing: "-0.045em", lineHeight: 1.05, marginTop: 10, whiteSpace: "nowrap" }}>{v}</div>
          </In>
        ))}
      </div>
      <div style={{ position: "absolute", left: 1040, top: 200, width: 760 }}>
        <Label size={14} style={{ marginBottom: 6 }}>Latest rounds</Label>
        {rows.map((r, i) => {
          const p = easeIn(f, 6 + i * 6, 16);
          const st = pop(f, rel("settled") + i * 4);
          return (
            <div key={r.id} style={{ display: "grid", gridTemplateColumns: "64px 1fr 170px", alignItems: "center", padding: "20px 0", borderBottom: `1px solid ${C.line}`, opacity: p, transform: `translateY(${(1 - p) * 16}px)` }}>
              <div style={{ fontFamily: mono, fontSize: 18, color: C.faint }}>#{r.id}</div>
              <div style={{ fontSize: 22, lineHeight: 1.35 }}>
                <span style={{ fontFamily: mono, fontSize: 15, color: C.a, marginRight: 10 }}>IF</span>{tick(r.a)}<br />
                <span style={{ fontFamily: mono, fontSize: 15, color: C.faint, marginRight: 10 }}>THEN</span><span style={{ color: C.muted }}>{tick(r.b)}</span>
              </div>
              <div style={{ justifySelf: "end" }}>
                {r.open ? (
                  <span style={{ fontFamily: mono, fontSize: 16, color: C.a, border: `1px solid ${C.a}`, padding: "6px 12px", opacity: blink }}>OPEN</span>
                ) : (
                  <span style={{ fontFamily: mono, fontSize: 16, color: C.yes, border: `1px solid ${C.yes}88`, padding: "6px 12px", opacity: Math.min(1, st * 1.2), display: "inline-block", transform: `scale(${1.4 - 0.4 * st})` }}>
                    A {res(r.aWon)} · B {res(r.bWon)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Fill>
  );
};

const Unit: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ fontFamily: mono, fontSize: 22, color: C.faint, letterSpacing: "0.04em", margin: "0 12px" }}>{children}</span>
);
