"use client";

import { useSyncExternalStore } from "react";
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

const TRUNK = "M118 170 H196";
const UP = "M118 170 H196 L252 114 H334";
const DOWN = "M118 170 H196 L252 226 H334";

/** FIG. 0: one live pair drawn as a fork. */
export function HeroPlate({ view, loading }: { view: PairView | null; loading: boolean }) {
  const reduced = useReducedMotion();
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

  return (
    <figure className="plate drift relative border border-line-strong bg-sheet/90 backdrop-blur-[2px]">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="kicker">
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
        {/* stake */}
        <rect x="18" y="148" width="100" height="44" fill="none" stroke="var(--color-line-strong)" />
        <text x="28" y="164" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.12em">STAKE</text>
        <text x="28" y="182" fontSize="13" fill="var(--color-fg)" fontFamily="var(--font-mono)">100 USDC</text>

        {/* rails */}
        <path d={TRUNK} stroke="var(--color-fg)" strokeOpacity="0.6" fill="none" />
        <path d="M196 170 L252 114 H334" stroke="var(--color-world-a)" fill="none" strokeWidth="1.25" />
        <path d="M196 170 L252 226 H334" stroke="var(--color-world-n)" fill="none" strokeWidth="1.25" strokeDasharray="5 4" />
        <rect x="191" y="165" width="10" height="10" transform="rotate(45 196 170)" fill="var(--color-fg)" />
        <text x="196" y="200" textAnchor="middle" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.1em">SPLIT 1:1</text>
        <text x="262" y="106" fontSize="9.5" fill="var(--color-world-a)" fontFamily="var(--font-mono)">100 cA_YES</text>
        <text x="262" y="244" fontSize="9.5" fill="var(--color-world-n)" fontFamily="var(--font-mono)">100 cA_NO</text>

        {/* world A market */}
        <rect x="334" y="78" width="208" height="72" fill="var(--color-world-a)" fillOpacity="0.06" stroke="var(--color-world-a)" strokeOpacity="0.7" />
        <text x="346" y="96" fontSize="9" fill="var(--color-world-a)" fontFamily="var(--font-mono)" letterSpacing="0.12em">B | A HAPPENS</text>
        <text x="346" y="124" fontSize="24" fill="var(--color-fg)" fontWeight="300" letterSpacing="-0.02em">{pct(d.pBA)}</text>
        <rect x="346" y="136" width="184" height="2" fill="var(--color-line-strong)" />
        <rect x="346" y="136" width={184 * d.pBA} height="2" fill="var(--color-world-a)" />

        {/* world ¬A market */}
        <rect x="334" y="190" width="208" height="72" fill="none" stroke="var(--color-world-n)" strokeOpacity="0.75" strokeDasharray="5 4" />
        <text x="346" y="208" fontSize="9" fill="var(--color-world-n)" fontFamily="var(--font-mono)" letterSpacing="0.12em">B | A DOESN’T</text>
        <text x="346" y="236" fontSize="24" fill="var(--color-fg)" fontWeight="300" letterSpacing="-0.02em">{pct(d.pBNA)}</text>
        <rect x="346" y="248" width="184" height="2" fill="var(--color-line-strong)" />
        <rect x="346" y="248" width={184 * d.pBNA} height="2" fill="var(--color-world-n)" />

        {/* P(A) gauge on the split */}
        <text x="18" y="126" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.12em">P(A)</text>
        <text x="18" y="140" fontSize="13" fill="var(--color-fg)" fontFamily="var(--font-mono)">{pct(d.pA)}</text>

        {/* the stake moving through the split */}
        {!reduced && (
          <>
            <circle r="2.6" fill="var(--color-world-a)">
              <animateMotion dur="3.2s" repeatCount="indefinite" path={UP} keyPoints="0;1;1" keyTimes="0;0.7;1" calcMode="linear" />
              <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.7;1" dur="3.2s" repeatCount="indefinite" />
            </circle>
            <circle r="2.6" fill="var(--color-world-n)">
              <animateMotion dur="3.2s" repeatCount="indefinite" path={DOWN} keyPoints="0;1;1" keyTimes="0;0.7;1" calcMode="linear" />
              <animate attributeName="opacity" values="1;1;0" keyTimes="0;0.7;1" dur="3.2s" repeatCount="indefinite" />
            </circle>
            <circle cx="334" cy="114" r="3" fill="none" stroke="var(--color-world-a)" opacity="0">
              <animate attributeName="r" values="3;16;16" keyTimes="0;0.3;1" dur="3.2s" begin="2.24s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.9;0;0" keyTimes="0;0.3;1" dur="3.2s" begin="2.24s" repeatCount="indefinite" />
            </circle>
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
          <div className="kicker">In escrow</div>
          <div className="mt-1.5 text-[20px] font-light tabular-nums">{d.escrowed !== null ? usd(d.escrowed, { compact: true }) : "—"}</div>
        </div>
      </div>
      <figcaption className="border-t border-line px-5 py-2.5 text-[11.5px] leading-relaxed text-faint">
        Buy B in one world with that world’s token; the other token stays with you and redeems 1:1 if your world doesn’t happen.
      </figcaption>
    </figure>
  );
}
