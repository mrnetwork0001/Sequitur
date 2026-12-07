import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { scene, wordAt } from "../timing";
import { C, mono, sans, serif } from "../theme";
import { clamp, expo, pop } from "../ui/motion";
import onchain from "../../data/onchain.json";

export const D = onchain;

/** Scene-local frame and word cues: rel("word", n) is when the nth "word" is spoken, scene-local. */
export function useCue(id: string) {
  const s = scene(id);
  const f = useCurrentFrame();
  const rel = (w: string, n = 0) => wordAt(id, w, n) - s.from;
  return { s, f, rel, dur: s.durationInFrames };
}

export const Fill: React.FC<{ bg: string; children: React.ReactNode; color?: string; grid?: string }> = ({ bg, children, color = C.fg, grid }) => (
  <AbsoluteFill style={{ background: bg, fontFamily: sans, color, overflow: "hidden" }}>
    {grid ? <Crosses color={grid} /> : null}
    {children}
  </AbsoluteFill>
);

/** The app's faint "+" grid behind every page. */
export const Crosses: React.FC<{ color: string; step?: number }> = ({ color, step = 96 }) => {
  const f = useCurrentFrame();
  const off = (f * 0.25) % step;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <svg width="100%" height="100%">
        <defs>
          <pattern id="cross" width={step} height={step} patternUnits="userSpaceOnUse" x={-off} y={0}>
            <path d={`M${step / 2 - 5} ${step / 2}H${step / 2 + 5}M${step / 2} ${step / 2 - 5}V${step / 2 + 5}`} stroke={color} strokeWidth={1.2} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cross)" />
      </svg>
    </AbsoluteFill>
  );
};

export const Kicker: React.FC<{ children: React.ReactNode; color?: string; dot?: string; size?: number; style?: React.CSSProperties }> = ({ children, color = C.faint, dot = C.a, size = 16, style }) => (
  <div style={{ fontFamily: mono, fontSize: size, letterSpacing: "0.16em", textTransform: "uppercase", color, display: "flex", alignItems: "center", gap: 12, ...style }}>
    <span style={{ width: 8, height: 8, background: dot, transform: "rotate(45deg)" }} />{children}
  </div>
);

export const In: React.FC<{ at: number; dur?: number; y?: number; x?: number; children: React.ReactNode; style?: React.CSSProperties; out?: number }> = ({ at, dur = 16, y = 26, x = 0, children, style, out }) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [at, at + dur], [0, 1], { ...clamp, easing: expo });
  const o = out != null ? interpolate(f, [out, out + 10], [1, 0], clamp) : 1;
  return <div style={{ opacity: p * o, transform: `translate(${(1 - p) * x}px, ${(1 - p) * y}px)`, filter: p < 1 ? `blur(${(1 - p) * 7}px)` : undefined, ...style }}>{children}</div>;
};

/** A panel in the app's style that pops in: ink by default, paper when `paper`. */
export const Panel: React.FC<{ at: number; left: number; top: number; width: number; paper?: boolean; accent?: string; children: React.ReactNode; style?: React.CSSProperties; out?: number }> = ({ at, left, top, width, paper, accent, children, style, out }) => {
  const f = useCurrentFrame();
  const p = pop(f, at);
  const o = interpolate(f, [at, at + 8], [0, 1], clamp) * (out != null ? interpolate(f, [out, out + 10], [1, 0], clamp) : 1);
  return (
    <div style={{
      position: "absolute", left, top, width, opacity: o, transform: `translateY(${(1 - p) * 26}px) scale(${0.96 + 0.04 * p})`, transformOrigin: "50% 100%",
      background: paper ? C.paperPanel : C.panel, color: paper ? C.paperInk : C.fg, padding: "24px 28px",
      border: `1px solid ${paper ? C.paperLine : C.lineStrong}`, borderTop: accent ? `3px solid ${accent}` : undefined,
      boxShadow: paper ? "0 30px 70px rgba(40,30,10,0.16)" : "0 30px 70px rgba(0,0,0,0.5)", fontFamily: sans, ...style,
    }}>{children}</div>
  );
};

export const Label: React.FC<{ children: React.ReactNode; color?: string; size?: number; style?: React.CSSProperties }> = ({ children, color = C.faint, size = 14, style }) => (
  <div style={{ fontFamily: mono, fontSize: size, letterSpacing: "0.16em", textTransform: "uppercase", color, ...style }}>{children}</div>
);
export const Em: React.FC<{ children: React.ReactNode; color: string; scale?: number }> = ({ children, color, scale = 1.1 }) => (
  <span style={{ fontFamily: serif, fontStyle: "italic", fontWeight: 400, color, fontSize: `${scale}em`, letterSpacing: "-0.01em" }}>{children}</span>
);
export const easeIn = (f: number, a: number, d = 18) => interpolate(f, [a, a + d], [0, 1], { ...clamp, easing: expo });
export const short = (h: string, a = 4, b = 4) => `${h.slice(0, a)}…${h.slice(-b)}`;
export const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

/**
 * The Sequitur fork: a stem that splits at a diamond into a solid ember branch (A happens)
 * and a dashed tide branch (A doesn't). Drawn left to right as `p` goes 0 -> 1.
 * Geometry is in a 20 x 20 box, scaled to `size`.
 */
export const Fork: React.FC<{ size: number; p?: number; stem?: string; stroke?: number; style?: React.CSSProperties; a?: string; n?: string }> = ({ size, p = 1, stem = C.fg, stroke = 1.5, style, a = C.a, n = C.n }) => {
  const id = React.useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ overflow: "visible", ...style }}>
      <defs><clipPath id={id}><rect x={0} y={-2} width={20 * p} height={24} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <path d="M1.5 10H7.5" stroke={stem} strokeWidth={stroke} strokeLinecap="square" />
        <path d="M7.5 10L12 5.5H18.5" stroke={a} strokeWidth={stroke} fill="none" strokeLinecap="square" />
        <path d="M7.5 10L12 14.5H18.5" stroke={n} strokeWidth={stroke} fill="none" strokeDasharray="2 1.6" />
      </g>
      <rect x="5.9" y="8.4" width="3.2" height="3.2" transform="rotate(45 7.5 10)" fill={stem} opacity={p > 0.3 ? 1 : 0} />
    </svg>
  );
};

/** The app icon: the fork on a dark rounded tile. */
export const Icon: React.FC<{ size: number; p?: number }> = ({ size, p = 1 }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.19, background: C.bg, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 30px 80px rgba(0,0,0,0.35)" }}>
    <Fork size={size * 0.82} p={p} stroke={2.1} />
  </div>
);

/** A horizontal probability bar (0..1), filling from `at`. Dashed outline for the not-A world. */
export const Bar: React.FC<{ v: number; at: number; color: string; width: number; height?: number; dashed?: boolean; track?: string }> = ({ v, at, color, width, height = 14, dashed, track = "rgba(255,255,255,0.06)" }) => {
  const f = useCurrentFrame();
  const p = easeIn(f, at, 30);
  return (
    <div style={{ width, height, background: track, position: "relative" }}>
      <div style={{
        position: "absolute", left: 0, top: 0, bottom: 0, width: width * v * p,
        background: dashed ? `repeating-linear-gradient(135deg, ${color}55 0 6px, transparent 6px 12px)` : color,
        border: dashed ? `1.5px dashed ${color}` : undefined, boxSizing: "border-box",
      }} />
    </div>
  );
};

/** A ticket row like the app's quote box. */
export const Row: React.FC<{ k: React.ReactNode; v: React.ReactNode; color?: string; at: number; hi?: number; hiColor?: string; size?: number; muted?: string }> = ({ k, v, color, at, hi, hiColor = C.yes, size = 26, muted }) => {
  const f = useCurrentFrame();
  const p = easeIn(f, at, 14);
  const h = hi != null ? easeIn(f, hi, 14) : 0;
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "12px 14px", margin: "0 -14px", fontSize: size,
      opacity: p, transform: `translateX(${(1 - p) * 18}px)`, background: h ? `${hiColor}${Math.round(h * 0x22).toString(16).padStart(2, "0")}` : undefined,
      boxShadow: h ? `inset 3px 0 0 ${hiColor}` : undefined,
    }}>
      <span style={{ color: muted }}>{k}</span><span style={{ color, fontVariantNumeric: "tabular-nums" }}>{v}</span>
    </div>
  );
};
