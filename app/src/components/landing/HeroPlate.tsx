"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CLUSTER } from "../../lib/config";
import { pct, pp, usd } from "../../lib/format";
import type { PairView } from "../../lib/pairs";

const EXAMPLE = {
  id: null as number | null,
  category: "Example",
  a: "The Fed cuts rates at the March meeting",
  b: "The S&P 500 closes the quarter higher",
  pA: 0.42,
  pBA: 0.71,
  pBNA: 0.48,
  escrowed: null as number | null,
};

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );
}

const UP = "M118 170 H196 L252 114 H334";
const DOWN = "M118 170 H196 L252 226 H334";
const PERIOD = 3.6; // seconds for one stake to cross the plate
const STREAM = 3; // stakes in flight per branch
const STAKES = [100, 250, 40, 1000, 500];

/** One stake: a bright head with a soft halo, riding a branch, fading in and out. */
function Particle({ path, color, delay }: { path: string; color: string; delay: number }) {
  const motion = {
    dur: `${PERIOD}s`,
    begin: `${-delay}s`,
    repeatCount: "indefinite",
    path,
    keyPoints: "0;1",
    keyTimes: "0;1",
    calcMode: "linear" as const,
  };
  const fade = { attributeName: "opacity", values: "0;1;1;0", keyTimes: "0;0.06;0.9;1", dur: `${PERIOD}s`, begin: `${-delay}s`, repeatCount: "indefinite" };
  return (
    <>
      <circle r="7" fill={color} opacity="0" style={{ filter: "blur(3px)" }}>
        <animateMotion {...motion} />
        <animate {...fade} values="0;0.35;0.35;0" />
      </circle>
      <circle r="2.4" fill={color} opacity="0">
        <animateMotion {...motion} />
        <animate {...fade} />
      </circle>
    </>
  );
}

/** A ring that opens every time a stake passes a point. */
function Pulse({ cx, cy, color, at, max = 15 }: { cx: number; cy: number; color: string; at: number; max?: number }) {
  const every = PERIOD / STREAM;
  return (
    <circle cx={cx} cy={cy} r="3" fill="none" stroke={color} opacity="0">
      <animate attributeName="r" values={`3;${max};${max}`} keyTimes="0;0.6;1" dur={`${every}s`} begin={`${at}s`} repeatCount="indefinite" />
      <animate attributeName="opacity" values="0.85;0;0" keyTimes="0;0.6;1" dur={`${every}s`} begin={`${at}s`} repeatCount="indefinite" />
    </circle>
  );
}

function useCycle(n: number, ms: number, on: boolean) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), ms);
    return () => clearInterval(t);
  }, [n, ms, on]);
  return i;
}

/** FIG. 0: one live pair drawn as a fork, always in motion. */
export function HeroPlate({ view, loading }: { view: PairView | null; loading: boolean }) {
  const reduced = useReducedMotion();
  const tilt = useRef<HTMLDivElement>(null);
  const stake = STAKES[useCycle(STAKES.length, (PERIOD * 1000) / STREAM, !reduced)];
  const d = view
    ? {
        id: view.pair.pairId,
        category: view.pair.category || "Pair",
        a: view.pair.eventATitle,
        b: view.pair.eventBTitle,
        pA: view.prices.pA,
        pBA: view.prices.pBGivenA ?? 0.5,
        pBNA: view.prices.pBGivenNotA ?? 0.5,
        escrowed: Number(view.escrowed),
      }
    : EXAMPLE;
  const implied = d.pA * d.pBA + (1 - d.pA) * d.pBNA;
  const lift = d.pBA - d.pBNA;
  // where along the path the split node and the market boxes sit (by length)
  const atSplit = PERIOD * (78 / 239);
  const atMarket = PERIOD * 0.97;
  const stakeLabel = `${stake.toLocaleString("en-US")}`;

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || !tilt.current) return;
    const r = tilt.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    tilt.current.style.setProperty("--tx", `${(x * 7).toFixed(2)}deg`);
    tilt.current.style.setProperty("--ty", `${(-y * 6).toFixed(2)}deg`);
  };
  const onLeave = () => {
    tilt.current?.style.setProperty("--tx", "0deg");
    tilt.current?.style.setProperty("--ty", "0deg");
  };

  return (
    <div className="hero-stage" onPointerMove={onMove} onPointerLeave={onLeave}>
      <div ref={tilt} className="hero-tilt">
        <figure className="plate hero-float relative overflow-visible border border-line-strong bg-sheet/90 backdrop-blur-[2px]">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="hero-scan" />
          </div>
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <span className="kicker flex items-center gap-2">
              {view && <span className="blink inline-block h-1.5 w-1.5 bg-world-a" />}
              Fig. 0 · {view ? `Live on ${CLUSTER}` : loading ? "Reading the chain…" : "Illustrative pair"}
            </span>
            <span className="kicker text-muted">
              {d.id !== null ? `Pair #${d.id}` : "Pair"} · {d.category}
            </span>
          </div>

          <div className="space-y-1.5 px-5 pt-4">
            <div className="flex gap-3 text-[15px] leading-snug">
              <span className="w-10 shrink-0 pt-[3px] font-mono text-[10.5px] tracking-[0.14em] text-world-a">IF</span>
              <span className="text-fg">{d.a}</span>
            </div>
            <div className="flex gap-3 text-[15px] leading-snug">
              <span className="w-10 shrink-0 pt-[3px] font-mono text-[10.5px] tracking-[0.14em] text-faint">THEN</span>
              <span className="text-muted">{d.b}</span>
            </div>
          </div>

          <svg viewBox="0 0 560 300" className="mt-2 h-auto w-full" aria-hidden>
            <defs>
              <linearGradient id="bar-shine" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#fff" stopOpacity="0" />
                <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <clipPath id="bar-a"><rect x="346" y="135" width={184 * d.pBA} height="4" /></clipPath>
              <clipPath id="bar-n"><rect x="346" y="247" width={184 * d.pBNA} height="4" /></clipPath>
            </defs>

            {/* stake */}
            <rect x="18" y="148" width="100" height="44" fill="none" stroke="var(--color-line-strong)" />
            <text x="28" y="164" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.12em">STAKE</text>
            <text key={stake} className="tick-in" x="28" y="182" fontSize="13" fill="var(--color-fg)" fontFamily="var(--font-mono)">{stakeLabel} USDC</text>

            {/* rails: quiet base + crawling flow on top */}
            <path d="M118 170 H196" stroke="var(--color-fg)" strokeOpacity="0.35" fill="none" />
            <path d="M196 170 L252 114 H334" stroke="var(--color-world-a)" strokeOpacity="0.45" fill="none" strokeWidth="1.25" />
            <path d="M196 170 L252 226 H334" stroke="var(--color-world-n)" strokeOpacity="0.5" fill="none" strokeWidth="1.25" strokeDasharray="5 4" />
            {!reduced && (
              <>
                <path className="flow" d="M118 170 H196" stroke="var(--color-fg)" strokeOpacity="0.8" fill="none" />
                <path className="flow" d="M196 170 L252 114 H334" stroke="var(--color-world-a)" fill="none" strokeWidth="1.25" />
                <path className="flow-slow" d="M196 170 L252 226 H334" stroke="var(--color-world-n)" fill="none" strokeWidth="1.25" />
              </>
            )}

            {/* split node */}
            <g className={reduced ? undefined : "spin-node"} style={{ transformOrigin: "196px 170px" }}>
              <rect x="191" y="165" width="10" height="10" transform="rotate(45 196 170)" fill="var(--color-fg)" />
            </g>
            <text x="196" y="200" textAnchor="middle" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.1em">SPLIT 1:1</text>
            <text key={`a${stake}`} className="tick-in" x="262" y="106" fontSize="9.5" fill="var(--color-world-a)" fontFamily="var(--font-mono)">{stakeLabel} cA_YES</text>
            <text key={`n${stake}`} className="tick-in" x="262" y="244" fontSize="9.5" fill="var(--color-world-n)" fontFamily="var(--font-mono)">{stakeLabel} cA_NO</text>

            {/* world A market */}
            <rect x="334" y="78" width="208" height="72" fill="var(--color-world-a)" fillOpacity="0.06" stroke="var(--color-world-a)" strokeOpacity="0.7">
              {!reduced && <animate attributeName="fill-opacity" values="0.05;0.14;0.05" dur={`${PERIOD / STREAM}s`} begin={`${atMarket}s`} repeatCount="indefinite" />}
            </rect>
            <text x="346" y="96" fontSize="9" fill="var(--color-world-a)" fontFamily="var(--font-mono)" letterSpacing="0.12em">B | A HAPPENS</text>
            <text x="346" y="124" fontSize="24" fill="var(--color-fg)" fontWeight="300" letterSpacing="-0.02em">{pct(d.pBA)}</text>
            <rect x="346" y="136" width="184" height="2" fill="var(--color-line-strong)" />
            <rect x="346" y="136" width={184 * d.pBA} height="2" fill="var(--color-world-a)" />

            {/* world ¬A market */}
            <rect x="334" y="190" width="208" height="72" fill="var(--color-world-n)" fillOpacity="0.03" stroke="var(--color-world-n)" strokeOpacity="0.75" strokeDasharray="5 4">
              {!reduced && <animate attributeName="fill-opacity" values="0.02;0.1;0.02" dur={`${PERIOD / STREAM}s`} begin={`${atMarket}s`} repeatCount="indefinite" />}
            </rect>
            <text x="346" y="208" fontSize="9" fill="var(--color-world-n)" fontFamily="var(--font-mono)" letterSpacing="0.12em">B | A DOESN’T</text>
            <text x="346" y="236" fontSize="24" fill="var(--color-fg)" fontWeight="300" letterSpacing="-0.02em">{pct(d.pBNA)}</text>
            <rect x="346" y="248" width="184" height="2" fill="var(--color-line-strong)" />
            <rect x="346" y="248" width={184 * d.pBNA} height="2" fill="var(--color-world-n)" />

            {/* P(A) on the split */}
            <text x="18" y="126" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.12em">P(A)</text>
            <text x="18" y="140" fontSize="13" fill="var(--color-fg)" fontFamily="var(--font-mono)">{pct(d.pA)}</text>

            {!reduced && (
              <>
                {/* light sweeping along the price bars */}
                <g clipPath="url(#bar-a)">
                  <rect x="300" y="135" width="40" height="4" fill="url(#bar-shine)">
                    <animate attributeName="x" values={`300;${346 + 184 * d.pBA}`} dur="2.6s" repeatCount="indefinite" />
                  </rect>
                </g>
                <g clipPath="url(#bar-n)">
                  <rect x="300" y="247" width="40" height="4" fill="url(#bar-shine)">
                    <animate attributeName="x" values={`300;${346 + 184 * d.pBNA}`} dur="2.6s" begin="-1.3s" repeatCount="indefinite" />
                  </rect>
                </g>

                {/* the stream of stakes */}
                {Array.from({ length: STREAM }).map((_, k) => (
                  <g key={k}>
                    <Particle path={UP} color="var(--color-world-a)" delay={(k * PERIOD) / STREAM} />
                    <Particle path={DOWN} color="var(--color-world-n)" delay={(k * PERIOD) / STREAM} />
                  </g>
                ))}

                <Pulse cx={196} cy={170} color="var(--color-fg)" at={atSplit} max={13} />
                <Pulse cx={334} cy={114} color="var(--color-world-a)" at={atMarket} />
                <Pulse cx={334} cy={226} color="var(--color-world-n)" at={atMarket} />
              </>
            )}
          </svg>

          <div className="grid grid-cols-3 border-t border-line">
            <div className="border-r border-line px-5 py-3.5">
              <div className="kicker">Lift</div>
              <div className="serif-i mt-1 text-[30px] leading-none text-fg">{pp(lift, 1)}</div>
            </div>
            <div className="border-r border-line px-5 py-3.5">
              <div className="kicker">Implied P(B)</div>
              <div className="mt-1.5 text-[20px] font-light tabular-nums">{pct(implied)}</div>
            </div>
            <div className="px-5 py-3.5">
              <div className="kicker">Split to date</div>
              <div className="mt-1.5 text-[20px] font-light tabular-nums">{d.escrowed !== null ? usd(d.escrowed, { compact: true }) : "—"}</div>
            </div>
          </div>
          <figcaption className="border-t border-line px-5 py-2.5 text-[11.5px] leading-relaxed text-faint">
            Buy B in one world with that world’s token; the other token stays with you and redeems 1:1 if your world doesn’t happen.
          </figcaption>
        </figure>
        <div className="hero-shadow" aria-hidden />
      </div>
    </div>
  );
}
