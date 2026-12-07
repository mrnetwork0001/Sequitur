import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, mono } from "../theme";
import { clamp, pop } from "../ui/motion";
import { D, Fill, In, Kicker, Label, easeIn, useCue } from "./common";

const tick = (s: string) => s.replace(/ at expiry$/, "").replace(" above ", " > ");

/** One agent client: real logo, name, maker. */
const Agent: React.FC<{ at: number; top: number; logo: string; name: string; by: string; lit: number; tint?: string }> = ({ at, top, logo, name, by, lit, tint = C.a }) => {
  const f = useCurrentFrame();
  const p = pop(f, at);
  return (
    <div style={{
      position: "absolute", left: 140, top, width: 500, height: 112, display: "flex", alignItems: "center", gap: 28, padding: "0 32px", boxSizing: "border-box",
      background: C.panel, border: `1px solid ${lit ? tint + "99" : C.lineStrong}`, boxShadow: "0 30px 70px rgba(0,0,0,0.5)",
      opacity: Math.min(1, p * 1.3), transform: `translateX(${(1 - p) * -50}px)`,
    }}>
      <Img src={staticFile(`logos/${logo}`)} style={{ width: 60, height: 60, objectFit: "contain", flexShrink: 0 }} />
      <div>
        <div style={{ fontSize: 42, letterSpacing: "-0.03em", lineHeight: 1 }}>{name}</div>
        <Label size={13} style={{ marginTop: 8 }}>{by}</Label>
      </div>
    </div>
  );
};

const TG = "#26A5E4";
const TOOLS = ["list_markets", "get_live_round", "quote_trade", "prepare_trade", "get_positions"];

/** AI agents (and the Telegram bot) connect over MCP and prepare a trade; the person signs it in their wallet. */
export const Agents: React.FC = () => {
  const { f, rel } = useCue("agents");
  const L = D.live;
  const agents = [
    { at: rel("Claude,") - 4, logo: "claude.svg", name: "Claude", by: "Anthropic" },
    { at: rel("Codex") - 4, logo: "openai.svg", name: "Codex", by: "OpenAI" },
    { at: rel("Antigravity") - 4, logo: "antigravity.svg", name: "Antigravity", by: "Google" },
    { at: rel("Telegram") - 4, logo: "telegram.svg", name: "Telegram bot", by: "@OnSequiturBot", tint: TG },
  ];
  const tops = [226, 356, 486, 616];
  const tgWire = easeIn(f, rel("Telegram"), 18);
  const wire = easeIn(f, rel("connect") - 2, 22);
  const hub = pop(f, rel("MCP") - 6);
  const prep = easeIn(f, rel("prepare") - 2, 14);
  const out = easeIn(f, rel("prepare") + 4, 20);
  const card = pop(f, rel("trade", 1) - 4);
  const ok = pop(f, rel("sign") + 2);
  const flow = (f * 2.2) % 24;

  // wires: agent card right edge (640) -> hub left edge (790); hub right (1250) -> wallet card (1330)
  const hubY = 477;
  return (
    <Fill bg={C.bg} grid="rgba(236,235,229,0.05)">
      <In at={2} style={{ position: "absolute", left: 140, top: 110 }}><Kicker>For AI agents and Telegram · you sign</Kicker></In>

      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {tops.map((t, i) => {
          const y = t + 56;
          const d = `M640 ${y} C 715 ${y}, 715 ${hubY}, 790 ${hubY}`;
          const w = i === 3 ? tgWire : wire;
          const col = i === 3 ? TG : C.a;
          return (
            <g key={i} opacity={w}>
              <path d={d} stroke={C.lineStrong} strokeWidth={2} fill="none" pathLength={1} strokeDasharray={`${w} 1`} />
              <path d={d} stroke={col} strokeWidth={2} fill="none" strokeDasharray="6 18" strokeDashoffset={-flow} opacity={w > 0.9 ? 0.9 : 0} />
            </g>
          );
        })}
        <path d={`M1250 ${hubY} H1330`} stroke={C.a} strokeWidth={2} fill="none" pathLength={1} strokeDasharray={`${out} 1`} />
      </svg>

      {agents.map((a, i) => <Agent key={a.name} {...a} top={tops[i]} lit={(i === 3 ? tgWire : wire) > 0.5 ? 1 : 0} />)}

      {/* more MCP clients, without a voice cue: right after the three named agents */}
      <In at={rel("Antigravity") + 12} y={14} style={{ position: "absolute", left: 140, top: 752, display: "flex", alignItems: "center", gap: 22 }}>
        <Label size={13}>Also</Label>
        {[["cursor.svg", "Cursor"], ["grok.svg", "Grok"]].map(([logo, name]) => (
          <div key={name} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 24, color: C.muted }}>
            <Img src={staticFile(`logos/${logo}`)} style={{ width: 28, height: 28 }} />{name}
          </div>
        ))}
        <div style={{ fontSize: 24, color: C.faint }}>and any MCP client</div>
      </In>

      {/* the MCP server */}
      <div style={{
        position: "absolute", left: 790, top: 285, width: 460, padding: "28px 30px", boxSizing: "border-box",
        background: C.panel, border: `1px solid ${C.lineStrong}`, borderTop: `3px solid ${C.a}`, boxShadow: "0 30px 70px rgba(0,0,0,0.5)",
        opacity: Math.min(1, hub * 1.3), transform: `scale(${0.94 + 0.06 * hub})`,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <Img src={staticFile("logos/mcp.svg")} style={{ width: 52, height: 52 }} />
          <div>
            <div style={{ fontSize: 40, letterSpacing: "-0.03em", lineHeight: 1 }}>MCP server</div>
            <div style={{ fontFamily: mono, fontSize: 17, color: C.faint, marginTop: 8 }}>onsequitur.vercel.app/api/mcp</div>
          </div>
        </div>
        <div style={{ marginTop: 22, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
          {TOOLS.map((t, i) => {
            const on = t === "prepare_trade" ? prep : 0;
            const p = easeIn(f, rel("MCP") + i * 3, 12);
            return (
              <div key={t} style={{
                fontFamily: mono, fontSize: 22, padding: "8px 12px", margin: "0 -12px", opacity: p, transform: `translateX(${(1 - p) * 14}px)`,
                color: on ? C.fg : C.muted, background: on ? `rgba(240,160,90,${0.14 * on})` : undefined, boxShadow: on ? `inset 3px 0 0 ${C.a}` : undefined,
              }}>{t}</div>
            );
          })}
        </div>
      </div>

      {/* what the person sees: the prepared trade, waiting for their approval */}
      <div style={{
        position: "absolute", left: 1330, top: 275, width: 460, padding: "26px 30px", boxSizing: "border-box",
        background: C.paperPanel, color: C.paperInk, border: `1px solid ${C.paperLine}`, boxShadow: "0 30px 70px rgba(0,0,0,0.5)",
        opacity: Math.min(1, card * 1.3), transform: `translateY(${(1 - card) * 40}px)`,
      }}>
        <Label size={13} color={C.paperFaint}>Prepared for you · round #{L.pairId}</Label>
        <div style={{ fontSize: 24, lineHeight: 1.4, marginTop: 16 }}>
          <span style={{ fontFamily: mono, fontSize: 15, color: C.aPaper, marginRight: 10 }}>IF</span>{tick(L.a.title)}<br />
          <span style={{ fontFamily: mono, fontSize: 15, color: C.paperFaint, marginRight: 10 }}>THEN</span>{tick(L.b.title)}
        </div>
        <div style={{ marginTop: 18, borderTop: `1px solid ${C.paperLine}` }}>
          {[["World", "A happens"], ["Side", "B YES"], ["Stake", "5.00 USDC"]].map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 22, padding: "10px 0", borderBottom: `1px solid ${C.paperLine}` }}>
              <span style={{ color: C.paperMuted }}>{k}</span><span>{v}</span>
            </div>
          ))}
        </div>
        <div style={{ position: "relative", marginTop: 22, height: 64 }}>
          <div style={{
            position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24,
            background: C.paperInk, color: C.paper, opacity: 1 - ok,
          }}>Approve in your wallet</div>
          <div style={{
            position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 14, fontSize: 24,
            background: C.yesPaper, color: "#fff", opacity: Math.min(1, ok * 1.2), transform: `scale(${1.08 - 0.08 * Math.min(1, ok)})`,
          }}>
            <svg width={26} height={26} viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5" stroke="#fff" strokeWidth={2.6} fill="none" strokeDasharray={30} strokeDashoffset={30 * (1 - Math.min(1, ok))} /></svg>
            Signed by you
          </div>
        </div>
      </div>
      <div style={{
        position: "absolute", left: 1330, top: 757, width: 460, fontFamily: mono, fontSize: 16, color: C.faint, lineHeight: 1.5,
        opacity: interpolate(f, [rel("sign"), rel("sign") + 14], [0, 1], clamp),
      }}>The agent never holds a key.</div>
    </Fill>
  );
};
