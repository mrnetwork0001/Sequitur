"use client";

import { useEffect, useRef } from "react";

/**
 * Background field for Sequitur. A drafting grid where stakes arrive as
 * threads, hit a split node and fork into two worlds: the ember branch (A
 * happens) runs into a B market, the dashed tide branch (A doesn't) is the
 * held refund leg. Then A "resolves": one world brightens, the other goes
 * void, and the thread fades. Grid ticks warm up near the pointer.
 */

export interface ForkMark {
  /** Label at the end of the world-A branch, e.g. "B|A 0.71". */
  a: string;
  /** Label at the end of the world-¬A branch, e.g. "B|¬A 0.48". */
  n: string;
  /** Stake label at the thread's origin. */
  stake?: string;
}

const DEFAULT_MARKS: ForkMark[] = [
  { a: "B|A 0.71", n: "B|¬A 0.48", stake: "100 USDC" },
  { a: "B|A 0.64", n: "refund 1:1", stake: "250 USDC" },
  { a: "cA_YES → B", n: "cA_NO held", stake: "split 1:1" },
  { a: "lift +23pp", n: "B|¬A 0.41", stake: "40 USDC" },
  { a: "B|A 0.58", n: "refund 1:1", stake: "1,000 USDC" },
];

const STEP = 48;
const SPEED = 0.16; // px per ms
const HOLD = 1500;
const RESOLVE = 1000;
const FADE = 1400;

const C = {
  fg: [236, 235, 229],
  a: [240, 160, 90],
  n: [134, 180, 220],
};

function hex(v: string, fallback: number[]) {
  const m = /^#([0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Pull the current theme's inks into the canvas palette. */
function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  C.fg = hex(cs.getPropertyValue("--c-fg"), C.fg);
  C.a = hex(cs.getPropertyValue("--c-world-a"), C.a);
  C.n = hex(cs.getPropertyValue("--c-world-n"), C.n);
}

let MONO = "ui-monospace, SFMono-Regular, monospace";

function rgba(c: number[], a: number) {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

interface Thread {
  x0: number;
  y0: number;
  fx: number; // fork x
  d: number; // diagonal offset (px)
  arm: number; // arm length after diagonal (px)
  born: number;
  win: "a" | "n";
  mark: ForkMark;
  l1: number;
  l2: number;
  tTrunk: number;
  tBranch: number;
}

function makeThread(w: number, h: number, now: number, mark: ForkMark, others: Thread[], minX = 0): Thread | null {
  const cols = Math.floor(w / STEP);
  const rows = Math.floor(h / STEP);
  if (cols < 8 || rows < 5) return null;
  for (let tries = 0; tries < 14; tries++) {
    const trunkCells = 2 + Math.floor(Math.random() * 3);
    const dCells = 1 + Math.floor(Math.random() * 2);
    const armCells = 2 + Math.floor(Math.random() * 4);
    const span = trunkCells + dCells + armCells;
    const minCol = w >= 1024 ? Math.floor(cols * minX) : 1;
    const c0 = minCol + Math.floor(Math.random() * Math.max(1, cols - span - 4 - minCol));
    const r0 = dCells + 1 + Math.floor(Math.random() * Math.max(1, rows - 2 * dCells - 2));
    const x0 = c0 * STEP;
    const y0 = r0 * STEP;
    const box = { x1: x0 - STEP, x2: x0 + span * STEP + STEP * 2, y1: y0 - (dCells + 1) * STEP, y2: y0 + (dCells + 1) * STEP };
    const clash = others.some((o) => {
      const ox2 = o.fx + o.d + o.arm + STEP * 2;
      return !(box.x2 < o.x0 - STEP || box.x1 > ox2 || box.y2 < o.y0 - o.d - STEP || box.y1 > o.y0 + o.d + STEP);
    });
    if (clash) continue;
    const d = dCells * STEP;
    const arm = armCells * STEP;
    const l1 = trunkCells * STEP;
    const l2 = d * Math.SQRT2 + arm;
    return {
      x0,
      y0,
      fx: x0 + l1,
      d,
      arm,
      born: now,
      win: Math.random() < 0.55 ? "a" : "n",
      mark,
      l1,
      l2,
      tTrunk: l1 / SPEED,
      tBranch: l2 / SPEED,
    };
  }
  return null;
}

/** Point at distance s along a branch (diagonal then horizontal). */
function along(t: Thread, s: number, dir: -1 | 1): [number, number] {
  const diag = t.d * Math.SQRT2;
  if (s <= diag) {
    const k = s / Math.SQRT2;
    return [t.fx + k, t.y0 + dir * k];
  }
  return [t.fx + t.d + (s - diag), t.y0 + dir * t.d];
}

function strokeBranch(ctx: CanvasRenderingContext2D, t: Thread, s: number, dir: -1 | 1) {
  const diag = t.d * Math.SQRT2;
  ctx.beginPath();
  ctx.moveTo(t.fx, t.y0);
  if (s <= diag) {
    const [x, y] = along(t, s, dir);
    ctx.lineTo(x, y);
  } else {
    ctx.lineTo(t.fx + t.d, t.y0 + dir * t.d);
    const [x, y] = along(t, s, dir);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function typed(text: string, k: number) {
  return text.slice(0, Math.max(0, Math.floor(text.length * Math.min(1, k))));
}

function drawThread(ctx: CanvasRenderingContext2D, t: Thread, now: number) {
  const age = now - t.born;
  const t1 = t.tTrunk;
  const t2 = t1 + t.tBranch;
  const t3 = t2 + HOLD;
  const t4 = t3 + RESOLVE;
  const t5 = t4 + FADE;
  if (age > t5) return false;

  const fade = age > t4 ? 1 - (age - t4) / FADE : 1;
  const res = age > t3 ? Math.min(1, (age - t3) / RESOLVE) : 0;
  const winA = t.win === "a";
  const alphaA = (winA ? 0.85 + 0.15 * res : 0.85 - 0.65 * res) * fade;
  const alphaN = (winA ? 0.7 - 0.5 * res : 0.7 + 0.3 * res) * fade;

  ctx.lineWidth = 1;
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = "middle";

  // origin + stake label
  const sTrunk = Math.min(t.l1, age * SPEED);
  ctx.fillStyle = rgba(C.fg, 0.5 * fade);
  ctx.fillRect(t.x0 - 1.5, t.y0 - 1.5, 3, 3);
  if (t.mark.stake) {
    ctx.fillStyle = rgba(C.fg, 0.38 * fade);
    ctx.fillText(typed(t.mark.stake, age / 500), t.x0 + 6, t.y0 - 10);
  }

  // trunk
  ctx.strokeStyle = rgba(C.fg, 0.42 * fade);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(t.x0, t.y0);
  ctx.lineTo(t.x0 + sTrunk, t.y0);
  ctx.stroke();
  if (age < t1) {
    ctx.fillStyle = rgba(C.fg, 0.95);
    ctx.fillRect(t.x0 + sTrunk - 1.5, t.y0 - 1.5, 3, 3);
    return true;
  }

  // split node
  ctx.save();
  ctx.translate(t.fx, t.y0);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = rgba(C.fg, 0.9 * fade);
  ctx.fillRect(-2.5, -2.5, 5, 5);
  ctx.restore();

  const s = Math.min(t.l2, (age - t1) * SPEED);

  // world A: solid ember, upwards
  ctx.strokeStyle = rgba(C.a, alphaA);
  ctx.setLineDash([]);
  strokeBranch(ctx, t, s, -1);
  // world ¬A: dashed tide, downwards
  ctx.strokeStyle = rgba(C.n, alphaN);
  ctx.setLineDash([4, 4]);
  strokeBranch(ctx, t, s, 1);
  ctx.setLineDash([]);

  const [ax, ay] = along(t, s, -1);
  const [nx, ny] = along(t, s, 1);
  if (age < t2) {
    ctx.fillStyle = rgba(C.a, 1);
    ctx.fillRect(ax - 1.5, ay - 1.5, 3, 3);
    ctx.fillStyle = rgba(C.n, 1);
    ctx.fillRect(nx - 1.5, ny - 1.5, 3, 3);
    return true;
  }

  // ends: ring opens, labels type in
  const k = Math.min(1, (age - t2) / 600);
  const ring = 3 + 9 * k;
  ctx.lineWidth = 1;
  ctx.strokeStyle = rgba(C.a, (1 - k) * 0.7 * fade + 0.25 * alphaA);
  ctx.beginPath();
  ctx.arc(ax, ay, ring, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = rgba(C.n, (1 - k) * 0.6 * fade + 0.2 * alphaN);
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.arc(nx, ny, ring, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = rgba(C.a, alphaA);
  ctx.fillRect(ax - 2, ay - 2, 4, 4);
  ctx.fillStyle = rgba(C.n, alphaN);
  ctx.fillRect(nx - 2, ny - 2, 4, 4);

  const lk = (age - t2) / 700;
  ctx.fillStyle = rgba(C.a, alphaA);
  ctx.fillText(typed(t.mark.a, lk), ax + 16, ay);
  ctx.fillStyle = rgba(C.n, alphaN);
  ctx.fillText(typed(t.mark.n, lk), nx + 16, ny);

  // resolution: verdict at the fork, loser struck through
  if (res > 0) {
    const verdict = winA ? "A → YES" : "A → NO";
    ctx.fillStyle = rgba(C.fg, 0.7 * fade);
    ctx.fillText(typed(verdict, res * 2), t.fx + 8, t.y0);
    const lx = winA ? nx : ax;
    const ly = winA ? ny : ay;
    const label = winA ? t.mark.n : t.mark.a;
    const wText = ctx.measureText(label).width;
    ctx.strokeStyle = rgba(C.fg, 0.35 * fade);
    ctx.beginPath();
    ctx.moveTo(lx + 16, ly);
    ctx.lineTo(lx + 16 + wText * Math.min(1, res * 1.6), ly);
    ctx.stroke();
  }
  return true;
}

export function ForkField({
  className,
  marks = DEFAULT_MARKS,
  maxThreads = 4,
  minX = 0,
  narrowThreads = 2,
  threadOpacity = 1,
}: {
  className?: string;
  marks?: ForkMark[];
  maxThreads?: number;
  /** On wide screens, keep threads right of this fraction of the width (clear of text). */
  minX?: number;
  /** Thread cap below 720px wide (0: grid only). */
  narrowThreads?: number;
  /** Multiplier for the threads and their labels only; the grid and pointer glow keep full strength. */
  threadOpacity?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const marksRef = useRef(marks);
  const threadAlpha = useRef(threadOpacity);
  useEffect(() => {
    threadAlpha.current = threadOpacity;
  }, [threadOpacity]);
  useEffect(() => {
    marksRef.current = marks.length ? marks : DEFAULT_MARKS;
  }, [marks]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono").trim();
    if (mono) MONO = `${mono}, ui-monospace, monospace`;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    let raf = 0;
    let last = 0;
    let nextSpawn = 0;
    let markIdx = 0;
    let visible = true;
    let onScreen = true;
    const threads: Thread[] = [];
    const pointer = { x: -9999, y: -9999, k: 0 };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawGrid = (now: number) => {
      // slow drifting light
      const lx = w * (0.55 + 0.25 * Math.sin(now / 9000));
      const ly = h * (0.35 + 0.2 * Math.cos(now / 11000));
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.55);
      g.addColorStop(0, rgba(C.a, 0.04));
      g.addColorStop(1, rgba(C.a, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      for (let x = STEP; x < w; x += STEP) {
        for (let y = STEP; y < h; y += STEP) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const near = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 170) * pointer.k;
          const a = 0.07 + near * 0.5;
          ctx.fillStyle = near > 0.02 ? rgba(C.a, a) : rgba(C.fg, a);
          const arm = 2 + near * 2;
          ctx.fillRect(x - arm, y - 0.5, arm * 2, 1);
          ctx.fillRect(x - 0.5, y - arm, 1, arm * 2);
        }
      }
    };

    const spawn = (now: number) => {
      const list = marksRef.current.length ? marksRef.current : DEFAULT_MARKS;
      const t = makeThread(w, h, now, list[markIdx % list.length], threads, minX);
      if (t) {
        markIdx++;
        threads.push(t);
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || !onScreen) return;
      if (now - last < 24) return;
      last = now;
      pointer.k += ((pointer.x > -9000 ? 1 : 0) - pointer.k) * 0.08;
      ctx.clearRect(0, 0, w, h);
      drawGrid(now);
      const cap = w < 720 ? Math.min(narrowThreads, maxThreads) : maxThreads;
      if (now > nextSpawn && threads.length < cap) {
        spawn(now);
        nextSpawn = now + 900 + Math.random() * 1600;
      }
      ctx.globalAlpha = threadAlpha.current;
      for (let i = threads.length - 1; i >= 0; i--) {
        if (!drawThread(ctx, threads[i], now)) threads.splice(i, 1);
      }
      ctx.globalAlpha = 1;
    };

    const drawStatic = () => {
      ctx.clearRect(0, 0, w, h);
      drawGrid(0);
      threads.length = 0;
      for (let i = 0; i < Math.min(3, maxThreads, w < 720 ? narrowThreads : 3); i++) spawn(0);
      ctx.globalAlpha = threadAlpha.current;
      for (const t of threads) {
        // freeze at the "hold" stage: both worlds drawn, labels shown
        drawThread(ctx, t, t.tTrunk + t.tBranch + 900);
      }
      ctx.globalAlpha = 1;
    };

    readPalette();
    const themeObs = new MutationObserver(() => {
      readPalette();
      if (reduced) drawStatic();
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      threads.length = 0;
      if (reduced) drawStatic();
    });
    ro.observe(canvas);

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) {
        pointer.x = pointer.y = -9999;
      } else {
        pointer.x = x;
        pointer.y = y;
      }
    };
    const onVis = () => {
      visible = document.visibilityState === "visible";
    };
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
    });
    io.observe(canvas);

    if (reduced) {
      drawStatic();
    } else {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("visibilitychange", onVis);
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      themeObs.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [maxThreads, minX, narrowThreads]);

  return <canvas ref={ref} aria-hidden className={className ?? "pointer-events-none absolute inset-0 h-full w-full"} />;
}
