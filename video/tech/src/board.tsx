// The whiteboard: every chapter is a list of items (handwriting, marker strokes, sticky notes,
// taped logos). Each item is drawn from its start frame over its duration, and one marker pen
// follows whatever is being drawn, travelling between items with the cap lifted.
import React, { createContext, useContext, useEffect, useState } from "react";
import { AbsoluteFill, Audio, Img, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";
import { evolvePath, getLength, getPointAtLength } from "@remotion/paths";
import { loadFont } from "@remotion/google-fonts/Kalam";

const kalam = loadFont("normal", { weights: ["400", "700"], subsets: ["latin"] });
export const HAND = kalam.fontFamily;

// Marker colours: Sequitur's ember for "A happens", tide for "A doesn't", on a white board.
export const INK = "#1d2126";
export const A = "#d4701c";
export const N = "#2c6aa6";
export const YES = "#1f8f55";
export const NO = "#cc3b31";
export const GREY = "#8b9099";
export const HL = "#ffd31a";
export const STICKY = "#ffe57a";

export type Pt = [number, number];
type Part = [string, string];
interface Base { at: number; dur?: number; until?: number; sfx?: string; pen?: boolean }
export type Item =
  | (Base & { k: "text"; x: number; y: number; t: string | Part[]; size?: number; bold?: boolean; color?: string; mid?: boolean; rot?: number })
  | (Base & { k: "path"; d: string; color?: string; w?: number; dash?: boolean; head?: boolean; opacity?: number; fill?: string })
  | (Base & { k: "sticky"; x: number; y: number; w: number; h: number; lines: string[]; size?: number; rot?: number; color?: string; tint?: string })
  | (Base & { k: "img"; x: number; y: number; w: number; h: number; src: string; rot?: number })
  | (Base & { k: "fx"; render: (f: number) => React.ReactNode });

// ------------------------------------------------------------------ text measuring

let ctx: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
const fontOf = (size: number, bold?: boolean) => `${bold ? 700 : 400} ${size}px ${HAND}`;
export function W(text: string, size = 56, bold = false): number {
  const key = `${size}|${bold}|${text}`;
  const hit = widths.get(key);
  if (hit !== undefined) return hit;
  ctx ??= document.createElement("canvas").getContext("2d");
  const font = fontOf(size, bold);
  ctx!.font = font;
  const w = ctx!.measureText(text).width;
  if (document.fonts.check(font)) widths.set(key, w);
  return w;
}
const plain = (t: string | Part[]) => (typeof t === "string" ? t : t.map((p) => p[0]).join(""));

/** Holds the film until the handwriting font is ready, so every measurement is right. */
export const FontGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("hand font"));
  useEffect(() => {
    kalam.waitUntilDone()
      .then(() => Promise.all([document.fonts.load(fontOf(40)), document.fonts.load(fontOf(40, true))]))
      .then(() => { widths.clear(); setReady(true); continueRender(handle); });
  }, [handle]);
  return ready ? <>{children}</> : null;
};

// ------------------------------------------------------------------ hand-drawn shapes

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (...n: number[]) => n.reduce((s, v) => (s * 31 + Math.round(v)) | 0, 7);
const r1 = (v: number) => Math.round(v * 10) / 10;

/** A slightly bowed line, as a hand draws it. */
export function line(x1: number, y1: number, x2: number, y2: number, wob = 1): string {
  const r = rng(seedOf(x1, y1, x2, y2));
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = -(y2 - y1) / (len || 1), ny = (x2 - x1) / (len || 1);
  const b = (r() - 0.5) * Math.min(14, len * 0.025) * wob;
  const mx = (x1 + x2) / 2 + nx * b, my = (y1 + y2) / 2 + ny * b;
  return `M${r1(x1)} ${r1(y1)} Q${r1(mx)} ${r1(my)} ${r1(x2)} ${r1(y2)}`;
}
/** A box drawn in one go, corners slightly overshot. */
export function box(x: number, y: number, w: number, h: number): string {
  const r = rng(seedOf(x, y, w, h));
  const j = () => (r() - 0.5) * 5;
  const p: Pt[] = [[x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()], [x + 6 + j(), y - 2 + j()]];
  let d = `M${r1(p[0][0])} ${r1(p[0][1])}`;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i];
    const len = Math.hypot(bx - ax, by - ay);
    const bend = (r() - 0.5) * Math.min(10, len * 0.02);
    const nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
    d += ` Q${r1((ax + bx) / 2 + nx * bend)} ${r1((ay + by) / 2 + ny * bend)} ${r1(bx)} ${r1(by)}`;
  }
  return d;
}
/** A loop around something, a little more than once round. */
export function ring(cx: number, cy: number, rx: number, ry = rx, turns = 1.08, start = -2.2): string {
  const r = rng(seedOf(cx, cy, rx, ry));
  const n = 48;
  const pts: string[] = [];
  const k1 = r() * 6, k2 = r() * 6;
  for (let i = 0; i <= n * turns; i++) {
    const a = start + (i / n) * Math.PI * 2;
    const g = 1 + 0.035 * Math.sin(a * 2 + k1) + 0.02 * Math.sin(a * 3 + k2) + (i / n) * 0.04;
    pts.push(`${r1(cx + Math.cos(a) * rx * g)} ${r1(cy + Math.sin(a) * ry * g)}`);
  }
  return `M${pts[0]} L${pts.slice(1).join(" L")}`;
}
/** A curved arrow shaft from a to b, bowed by `bend` px. Pair with head: true. */
export function arc(a: Pt, b: Pt, bend = 0): string {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
  const mx = (a[0] + b[0]) / 2 + nx * bend, my = (a[1] + b[1]) / 2 + ny * bend;
  return `M${r1(a[0])} ${r1(a[1])} Q${r1(mx)} ${r1(my)} ${r1(b[0])} ${r1(b[1])}`;
}
export const tick = (x: number, y: number, s = 1) => `M${x} ${y} L${x + 14 * s} ${y + 16 * s} L${x + 42 * s} ${y - 22 * s}`;
export const cross = (x: number, y: number, s = 1) => `M${x} ${y} L${x + 32 * s} ${y + 32 * s} M${x + 32 * s} ${y} L${x} ${y + 32 * s}`;
/** A cloud outline for "a world". */
export function cloud(cx: number, cy: number, rx: number, ry: number): string {
  const r = rng(seedOf(cx, cy, rx));
  const bumps = 9;
  let d = "";
  for (let i = 0; i <= bumps; i++) {
    const a = -Math.PI / 2 + (i / bumps) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
    if (i === 0) { d = `M${r1(x)} ${r1(y)}`; continue; }
    const pa = -Math.PI / 2 + ((i - 0.5) / bumps) * Math.PI * 2;
    const k = 1.28 + r() * 0.12;
    d += ` Q${r1(cx + Math.cos(pa) * rx * k)} ${r1(cy + Math.sin(pa) * ry * k)} ${r1(x)} ${r1(y)}`;
  }
  return d;
}
/** Φ, drawn: a ring with a stroke through it. */
export const phi = (x: number, y: number, s: number) => `${ring(x, y, s * 0.36, s * 0.27, 1.02, -1.6)} M${x} ${y - s * 0.55} L${x} ${y + s * 0.5}`;
/** A radical sign over `w` px of argument, baseline y. */
export const sqrt = (x: number, y: number, w: number, s: number) =>
  `M${x} ${y - s * 0.32} L${x + s * 0.12} ${y - s * 0.4} L${x + s * 0.3} ${y + s * 0.08} L${x + s * 0.55} ${y - s * 0.86} L${x + s * 0.6 + w} ${y - s * 0.86}`;

// ------------------------------------------------------------------ geometry for the pen

const lens = new Map<string, number>();
const lenOf = (d: string) => {
  let v = lens.get(d);
  if (v === undefined) { v = getLength(d); lens.set(d, v); }
  return v;
};
const textBox = (it: Extract<Item, { k: "text" }>) => {
  const size = it.size ?? 56;
  const w = W(plain(it.t), size, it.bold);
  const x0 = it.mid ? it.x - w / 2 : it.x;
  return { x0, w, size };
};
function durOf(it: Item): number {
  if (it.dur) return it.dur;
  if (it.k === "text") return Math.max(8, Math.round(plain(it.t).length * 1.15));
  if (it.k === "path") return Math.max(7, Math.round(lenOf(it.d) / 48) + (it.head ? 4 : 0));
  return 6;
}
const drawn = (it: Item) => (it.k === "text" || it.k === "path") && it.pen !== false;
function tipAt(it: Item, p: number, f: number): Pt {
  if (it.k === "text") {
    const { x0, w, size } = textBox(it);
    const n = plain(it.t).length;
    return [x0 + w * p, it.y - size * 0.32 + Math.sin(p * n * 2.2) * size * 0.2 + Math.cos(f * 1.7) * 2];
  }
  if (it.k === "path") {
    const L = lenOf(it.d);
    const q = it.head ? Math.min(1, p / 0.85) : p;
    const pt = getPointAtLength(it.d, L * q)!;
    return [pt.x, pt.y];
  }
  return [0, 0];
}

// ------------------------------------------------------------------ rendering

function Head({ d, color, w, progress }: { d: string; color: string; w: number; progress: number }) {
  const L = lenOf(d);
  const e = getPointAtLength(d, L)!;
  const b = getPointAtLength(d, Math.max(0, L - 14))!;
  const ang = Math.atan2(e.y - b.y, e.x - b.x);
  const s = 26;
  const hd = `M${r1(e.x + Math.cos(ang + 2.55) * s)} ${r1(e.y + Math.sin(ang + 2.55) * s)} L${r1(e.x)} ${r1(e.y)} L${r1(e.x + Math.cos(ang - 2.55) * s)} ${r1(e.y + Math.sin(ang - 2.55) * s)}`;
  const ev = evolvePath(progress, hd);
  return <path d={hd} stroke={color} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} />;
}

function ItemView({ it, f, uid }: { it: Item; f: number; uid: string }) {
  const d = durOf(it);
  const p = interpolate(f, [it.at, it.at + d], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (f < it.at) return null;
  const gone = it.until !== undefined ? interpolate(f, [it.until, it.until + 8], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  if (gone <= 0) return null;
  if (it.k === "fx") return <g opacity={gone}>{it.render(f - it.at)}</g>;
  if (it.k === "text") {
    const { x0, w, size } = textBox(it);
    const color = it.color ?? INK;
    const reveal = (w + 24) * p;
    return (
      <g opacity={gone} transform={it.rot ? `rotate(${it.rot} ${it.x} ${it.y})` : undefined}>
        <clipPath id={uid}><rect x={x0 - 12} y={it.y - size * 1.25} width={reveal} height={size * 1.7} /></clipPath>
        <text x={x0} y={it.y} clipPath={`url(#${uid})`} fill={color} fontFamily={HAND} fontSize={size} fontWeight={it.bold ? 700 : 400}>
          {typeof it.t === "string" ? it.t : it.t.map(([s, c], i) => <tspan key={i} fill={c}>{s}</tspan>)}
        </text>
      </g>
    );
  }
  if (it.k === "path") {
    const color = it.color ?? INK;
    const w = it.w ?? 6;
    const main = it.head ? Math.min(1, p / 0.85) : p;
    const ev = evolvePath(main, it.d);
    const common = { fill: "none", stroke: color, strokeWidth: w, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
    return (
      <g opacity={(it.opacity ?? 1) * gone}>
        {it.fill ? <path d={it.d} fill={it.fill} opacity={p} /> : null}
        {it.dash ? (
          <>
            <mask id={uid}><path d={it.d} {...common} stroke="#fff" strokeWidth={w + 6} strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} /></mask>
            <path d={it.d} {...common} strokeDasharray={`${w * 3.2} ${w * 2.6}`} mask={`url(#${uid})`} />
          </>
        ) : (
          <path d={it.d} {...common} strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} />
        )}
        {it.head && p > 0.85 ? <Head d={it.d} color={color} w={w} progress={(p - 0.85) / 0.15} /> : null}
      </g>
    );
  }
  // sticky notes and taped pictures are slapped on, not drawn
  const t = f - it.at;
  const s = interpolate(t, [0, 4, 7], [1.18, 0.98, 1], { extrapolateRight: "clamp" });
  const o = interpolate(t, [0, 3], [0, 1], { extrapolateRight: "clamp" }) * gone;
  const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
  const tr = `translate(${cx} ${cy}) rotate(${it.rot ?? 0}) scale(${s}) translate(${-cx} ${-cy})`;
  if (it.k === "sticky") {
    const size = it.size ?? 44;
    return (
      <g transform={tr} opacity={o}>
        <rect x={it.x + 8} y={it.y + 12} width={it.w} height={it.h} fill="rgba(0,0,0,0.13)" filter="url(#soft)" />
        <rect x={it.x} y={it.y} width={it.w} height={it.h} fill={it.tint ?? STICKY} />
        <rect x={it.x} y={it.y} width={it.w} height={18} fill="rgba(0,0,0,0.04)" />
        {it.lines.map((l, i) => (
          <text key={i} x={it.x + 30} y={it.y + 30 + size * 1.05 * (i + 1)} fontFamily={HAND} fontSize={size} fontWeight={i === 0 ? 700 : 400} fill={it.color ?? INK}>{l}</text>
        ))}
      </g>
    );
  }
  return (
    <g transform={tr} opacity={o}>
      <rect x={it.x - 14} y={it.y - 14} width={it.w + 28} height={it.h + 28} rx={10} fill="#fff" stroke="rgba(0,0,0,0.08)" />
      <foreignObject x={it.x} y={it.y} width={it.w} height={it.h}>
        <Img src={staticFile(it.src)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      </foreignObject>
      <rect x={it.x - 30} y={it.y - 24} width={70} height={22} fill="rgba(240,232,200,0.85)" transform={`rotate(-28 ${it.x} ${it.y})`} />
      <rect x={it.x + it.w - 40} y={it.y - 24} width={70} height={22} fill="rgba(240,232,200,0.85)" transform={`rotate(28 ${it.x + it.w} ${it.y})`} />
    </g>
  );
}

// ------------------------------------------------------------------ the marker

const OFF: Pt = [2150, 1250];
const PARK: Pt = [1800, 1010];
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function penState(items: Item[], f: number): { pos: Pt; down: boolean; color: string } {
  const list = items.filter(drawn).map((it) => ({ it, s: it.at, e: it.at + durOf(it) })).sort((a, b) => a.s - b.s);
  const colorOf = (it: Item) => ("color" in it && it.color) || INK;
  if (!list.length) return { pos: OFF, down: false, color: INK };
  let i = -1;
  for (let k = 0; k < list.length; k++) if (list[k].s <= f) i = k;
  if (i >= 0 && f < list[i].e) return { pos: tipAt(list[i].it, (f - list[i].s) / (list[i].e - list[i].s), f), down: true, color: colorOf(list[i].it) };
  const prevEnd: Pt = i >= 0 ? tipAt(list[i].it, 1, f) : OFF;
  const rest: Pt = i >= 0 ? [prevEnd[0] + 46, prevEnd[1] + 40] : OFF;
  const next = list[i + 1];
  const restT = i >= 0 ? ease(interpolate(f, [list[i].e, list[i].e + 8], [0, 1], { extrapolateRight: "clamp" })) : 1;
  const here = lerp(prevEnd, rest, restT);
  if (!next) {
    // done drawing: park the marker in the corner so it covers nothing
    const park = ease(interpolate(f, [list[i].e + 10, list[i].e + 30], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
    return { pos: lerp(here, PARK, park), down: false, color: colorOf(list[i].it) };
  }
  const travel = Math.min(16, next.s - (i >= 0 ? list[i].e : next.s - 16));
  const t = ease(interpolate(f, [next.s - travel, next.s], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return { pos: lerp(here, tipAt(next.it, 0, f), t), down: false, color: colorOf(next.it) };
}

/** A whiteboard marker, tip at the origin, body up and to the right. */
export const Marker: React.FC<{ pos: Pt; down: boolean; color: string; opacity?: number }> = ({ pos, down, color, opacity = 1 }) => {
  const lift = down ? 0 : 1;
  const [x, y] = [pos[0] + lift * 10, pos[1] - lift * 14];
  const sh = 10 + lift * 14;
  const body = (
    <>
      <path d="M0 0 L9 -6 L20 4 L13 11 Z" fill={color} />
      <path d="M9 -6 L36 -30 L48 -16 L20 4 Z" fill="#cfd3d8" />
      <path d="M36 -30 L170 -150 L192 -126 L48 -16 Z" fill="#f4f5f7" stroke="rgba(0,0,0,0.12)" strokeWidth={1.5} />
      <path d="M92 -80 L132 -116 L154 -92 L114 -56 Z" fill={color} opacity={0.9} />
      <path d="M170 -150 L198 -175 L220 -151 L192 -126 Z" fill={color} />
      <path d="M44 -26 L176 -144" stroke="#fff" strokeWidth={3} opacity={0.9} />
    </>
  );
  return (
    <g opacity={opacity}>
      <g transform={`translate(${x + sh} ${y + sh * 1.2})`} opacity={0.16} filter="url(#soft)">{body}</g>
      <g transform={`translate(${x} ${y})`}>{body}</g>
    </g>
  );
};

// ------------------------------------------------------------------ the board

/** Frame at which the chapter's marker is put away (the eraser takes over). */
export const PenOff = createContext<number | undefined>(undefined);

export interface Cam { at: number; s: number; x: number; y: number }
function camAt(cams: Cam[] | undefined, f: number) {
  if (!cams?.length) return "";
  let c = cams[0];
  for (let i = 1; i < cams.length; i++) {
    const a = cams[i - 1], b = cams[i];
    if (f >= b.at) { c = b; continue; }
    if (f > a.at) {
      const t = ease(interpolate(f, [a.at, b.at], [0, 1]));
      c = { at: f, s: a.s + (b.s - a.s) * t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    break;
  }
  // zoom of s centred on (x, y)
  return `translate(960 540) scale(${c.s}) translate(${-c.x} ${-c.y})`;
}

export const BoardBg: React.FC = () => (
  <AbsoluteFill style={{ background: "radial-gradient(ellipse at 30% 20%, #ffffff 0%, #f7f7f4 55%, #ecebe6 100%)" }}>
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
      <defs><filter id="smudge"><feGaussianBlur stdDeviation="40" /></filter></defs>
      <g filter="url(#smudge)" opacity={0.05} fill="#6b7280">
        <ellipse cx={420} cy={300} rx={260} ry={60} transform="rotate(-8 420 300)" />
        <ellipse cx={1380} cy={760} rx={320} ry={70} transform="rotate(6 1380 760)" />
        <ellipse cx={980} cy={180} rx={200} ry={40} />
      </g>
    </svg>
    <AbsoluteFill style={{ boxShadow: "inset 0 0 0 14px #c9ccd1, inset 0 0 0 16px #b4b8be, inset 0 0 60px rgba(0,0,0,0.08)" }} />
  </AbsoluteFill>
);

export const Board: React.FC<{ items: Item[]; n?: number; title?: string; cam?: Cam[]; penOff?: number }> = ({ items, n, title, cam, penOff }) => {
  const f = useCurrentFrame();
  const ctxOff = useContext(PenOff);
  penOff ??= ctxOff;
  const head: Item[] = title
    ? [
        ...(n !== undefined ? [{ k: "text", x: 150, y: 128, t: String(n), size: 50, bold: true, mid: true, color: A, at: 20, dur: 5 } as Item,
          { k: "path", d: ring(150, 112, 36, 34), color: A, w: 5, at: 25, dur: 9 } as Item] : []),
        { k: "text", x: n !== undefined ? 210 : 120, y: 128, t: title, size: 58, bold: true, at: n !== undefined ? 34 : 20 },
      ]
    : [];
  const all = [...head, ...items];
  const pen = penState(all, f);
  const penO = penOff !== undefined ? interpolate(f, [penOff - 2, penOff + 2], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <defs><filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter></defs>
        <g transform={camAt(cam, f)}>
          {all.map((it, i) => <ItemView key={i} it={it} f={f} uid={`i${i}`} />)}
          {penO > 0 ? <Marker {...pen} opacity={penO} /> : null}
        </g>
      </svg>
      <BoardSounds items={all} />
    </AbsoluteFill>
  );
};

/** Marker squeaks while a stroke is drawn, plus any one-shot effect an item asks for. */
const BoardSounds: React.FC<{ items: Item[] }> = ({ items }) => (
  <>
    {items.filter(drawn).map((it, i) => {
      const d = durOf(it);
      if (d < 6) return null; // fades need 2 frames each side
      const file = it.k === "text" ? "marker" : "marker2";
      return (
        <Sequence key={`m${i}`} from={it.at} durationInFrames={d} layout="none">
          <Audio src={staticFile(`audio/sfx/${file}.mp3`)} startFrom={(i * 23) % 60} volume={(t) => interpolate(t, [0, 2, d - 2, d], [0, 0.22, 0.22, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
        </Sequence>
      );
    })}
    {items.map((it, i) => {
      const fx = it.sfx ?? (it.k === "sticky" || it.k === "img" ? "sticky" : null);
      if (!fx) return null;
      return (
        <Sequence key={`s${i}`} from={it.at} durationInFrames={45} layout="none">
          <Audio src={staticFile(`audio/sfx/${fx}.mp3`)} volume={fx === "ding" ? 0.35 : 0.5} />
        </Sequence>
      );
    })}
  </>
);

/** The eraser wipes the board clean over `len` frames from `from`. */
export const Eraser: React.FC<{ from: number; len: number; children: React.ReactNode }> = ({ from, len, children }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [from, from + len], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const edge = -10 + t * 125; // percent across the board
  const mask = t > 0 ? `linear-gradient(100deg, transparent ${edge - 8}%, #000 ${edge + 4}%)` : undefined;
  const ex = -260 + t * 2440;
  const ey = 540 + Math.sin(t * Math.PI * 7) * 380;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={mask ? { WebkitMaskImage: mask, maskImage: mask } : undefined}>{children}</AbsoluteFill>
      {t > 0 && t < 1 ? (
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <g transform={`translate(${ex} ${ey}) rotate(${-12 + Math.cos(t * Math.PI * 7) * 10})`}>
            <rect x={-120} y={-40} width={250} height={92} rx={14} fill="rgba(0,0,0,0.15)" transform="translate(14 18)" />
            <rect x={-120} y={-12} width={250} height={64} rx={8} fill="#3a3f47" />
            <rect x={-120} y={-44} width={250} height={44} rx={14} fill="#2563a8" />
            <rect x={-104} y={-36} width={218} height={10} rx={5} fill="rgba(255,255,255,0.25)" />
          </g>
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};
