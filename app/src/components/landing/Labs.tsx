"use client";

import { useState, type CSSProperties } from "react";
import { pct, pp } from "../../lib/format";
import type { PairView } from "../../lib/pairs";
import { cx } from "../ui";
import { WorldMosaic } from "../WorldMosaic";

export interface Worlds {
  pA: number;
  pBA: number;
  pBNA: number;
  label: string;
}

export const EXAMPLE_WORLDS: Worlds = { pA: 0.42, pBA: 0.71, pBNA: 0.48, label: "Example" };

export function worldsOf(v: PairView): Worlds {
  return {
    pA: v.prices.pA,
    pBA: v.prices.pBGivenA ?? 0.5,
    pBNA: v.prices.pBGivenNotA ?? 0.5,
    label: `#${v.pair.pairId}`,
  };
}

function Slider({ label, value, onChange, tone, hint }: { label: string; value: number; onChange: (v: number) => void; tone: "fg" | "a" | "n"; hint: string }) {
  const color = tone === "a" ? "var(--color-world-a)" : tone === "n" ? "var(--color-world-n)" : "var(--color-fg)";
  return (
    <label className="block">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[11px] tracking-[0.08em]" style={{ color }}>
          {label}
        </span>
        <span className="text-[18px] font-light tabular-nums">{pct(value, 0)}</span>
      </div>
      <input
        type="range"
        min={2}
        max={98}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="world-range mt-1"
        style={{ "--thumb": color } as CSSProperties}
      />
      <div className="text-[11.5px] text-faint">{hint}</div>
    </label>
  );
}

/** 03 · Two worlds: drag the three prices, watch the implied P(B) and lift. */
export function WorldsLab({ worlds, setWorlds, presets }: { worlds: Worlds; setWorlds: (w: Worlds) => void; presets: PairView[] }) {
  const { pA, pBA, pBNA } = worlds;
  const implied = pA * pBA + (1 - pA) * pBNA;
  const lift = pBA - pBNA;
  const set = (patch: Partial<Worlds>) => setWorlds({ ...worlds, ...patch, label: "Custom" });
  const cells = [
    { k: "A ∧ B", v: pA * pBA, c: "text-world-a" },
    { k: "A ∧ ¬B", v: pA * (1 - pBA), c: "text-world-a" },
    { k: "¬A ∧ B", v: (1 - pA) * pBNA, c: "text-world-n" },
    { k: "¬A ∧ ¬B", v: (1 - pA) * (1 - pBNA), c: "text-world-n" },
  ];
  return (
    <div className="grid border border-line bg-sheet/80 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="space-y-5 border-line p-5 max-lg:border-b lg:border-r">
        <div>
          <div className="kicker mb-2">Load prices</div>
          <div className="flex flex-wrap gap-1.5">
            {[{ key: "ex", label: "Example", w: EXAMPLE_WORLDS }, ...presets.slice(0, 4).map((v) => ({ key: String(v.pair.pairId), label: `#${v.pair.pairId} ${v.pair.category || ""}`.trim(), w: worldsOf(v) }))].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setWorlds(p.w)}
                className={cx(
                  "h-7 border px-2.5 font-mono text-[11px] transition-colors",
                  worlds.label === p.w.label ? "border-fg text-fg" : "border-line-strong text-muted hover:text-fg"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          {presets.length > 0 && <div className="mt-1.5 text-[11.5px] text-faint">Numbered presets are live prices from the chain.</div>}
        </div>
        <Slider label="P(A)" value={pA} onChange={(v) => set({ pA: v })} tone="fg" hint="Market A: will the condition happen?" />
        <Slider label="P(B | A)" value={pBA} onChange={(v) => set({ pBA: v })} tone="a" hint="B priced in cA_YES: the world where A happens." />
        <Slider label="P(B | ¬A)" value={pBNA} onChange={(v) => set({ pBNA: v })} tone="n" hint="B priced in cA_NO: the world where it doesn’t." />
      </div>
      <div className="min-w-0 p-5">
        <WorldMosaic pA={pA} pBA={pBA} pBNA={pBNA} height={250} />
        <div className="mt-4 grid gap-px bg-line sm:grid-cols-3">
          <div className="bg-sheet p-3.5">
            <div className="kicker">Lift</div>
            <div className="serif-i mt-1 text-[28px] leading-none">{pp(lift, 1)}</div>
            <div className="mt-1.5 text-[11.5px] text-faint">P(B|A) − P(B|¬A)</div>
          </div>
          <div className="bg-sheet p-3.5">
            <div className="kicker">Implied P(B)</div>
            <div className="mt-1 text-[24px] font-light tabular-nums">{pct(implied)}</div>
            <div className="mt-1.5 text-[11.5px] text-faint">P(A)·P(B|A) + P(¬A)·P(B|¬A)</div>
          </div>
          <div className="bg-sheet p-3.5">
            <div className="kicker">Joint outcomes</div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[11px]">
              {cells.map((c) => (
                <div key={c.k} className="flex justify-between gap-2">
                  <span className={c.c}>{c.k}</span>
                  <span className="tabular-nums text-fg">{pct(c.v, 0)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-faint">
          {Math.abs(lift) < 0.02
            ? "The two worlds agree: the market thinks A barely moves B."
            : lift > 0
              ? `The market thinks A makes B more likely, by ${pp(lift, 0).replace("+", "")}.`
              : `The market thinks A makes B less likely, by ${pp(lift, 0).replace("−", "")}.`}{" "}
          Lift is a price, not a proof of cause: it is what traders will pay for B in each world.
        </p>
      </div>
    </div>
  );
}

const FEE = 0.02;
const fmt = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** 04 · Payoffs: one stake, three leaves. */
export function PayoffLab({ worlds }: { worlds: Worlds }) {
  const [world, setWorld] = useState<"a" | "n">("a");
  const [side, setSide] = useState<"yes" | "no">("yes");
  const [stakeText, setStakeText] = useState("100");
  const stake = Math.max(0, Number(stakeText) || 0);
  const pYes = world === "a" ? worlds.pBA : worlds.pBNA;
  const price = side === "yes" ? pYes : 1 - pYes;
  const shares = price > 0 ? (stake * (1 - FEE)) / price : 0;
  const pWorld = world === "a" ? worlds.pA : 1 - worlds.pA;
  const fair = pWorld * price * shares + (1 - pWorld) * stake;
  const wTone = world === "a" ? "var(--color-world-a)" : "var(--color-world-n)";
  const oTone = world === "a" ? "var(--color-world-n)" : "var(--color-world-a)";
  const wName = world === "a" ? "A happens" : "A doesn’t";
  const oName = world === "a" ? "A doesn’t" : "A happens";
  const sideName = side === "yes" ? "B yes" : "B no";
  const otherSide = side === "yes" ? "B no" : "B yes";

  const leaves = [
    { y: 46, label: `${wName} · ${sideName}`, value: fmt(shares), net: shares - stake, tone: wTone, note: `${shares.toFixed(2)} shares × $1` },
    { y: 116, label: `${wName} · ${otherSide}`, value: fmt(0), net: -stake, tone: wTone, note: "shares expire worthless" },
    { y: 186, label: `${oName} · either`, value: fmt(stake), net: 0, tone: oTone, note: "held token redeems 1:1" },
  ];

  const seg = (on: boolean) => cx("h-8 flex-1 border px-3 text-[12.5px] transition-colors", on ? "border-fg bg-fg text-ink" : "border-line-strong text-muted hover:text-fg");

  return (
    <div className="grid border border-line bg-sheet/80 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="space-y-4 border-line p-5 max-lg:border-b lg:border-r">
        <div>
          <div className="kicker mb-2">Your world</div>
          <div className="flex">
            <button type="button" className={seg(world === "a")} onClick={() => setWorld("a")}>If A happens</button>
            <button type="button" className={cx(seg(world === "n"), "-ml-px")} onClick={() => setWorld("n")}>If A doesn’t</button>
          </div>
        </div>
        <div>
          <div className="kicker mb-2">Your view on B</div>
          <div className="flex">
            <button type="button" className={seg(side === "yes")} onClick={() => setSide("yes")}>B yes · {pct(pYes, 0)}</button>
            <button type="button" className={cx(seg(side === "no"), "-ml-px")} onClick={() => setSide("no")}>B no · {pct(1 - pYes, 0)}</button>
          </div>
        </div>
        <label className="block">
          <div className="kicker mb-2">Stake</div>
          <div className="relative">
            <input
              inputMode="decimal"
              value={stakeText}
              onChange={(e) => setStakeText(e.target.value.replace(/[^0-9.]/g, ""))}
              className="h-10 w-full border border-line-strong bg-bg px-3 pr-14 text-[16px] font-light tabular-nums text-fg focus:border-world-a focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3 top-3 font-mono text-[11px] text-faint">USDC</span>
          </div>
        </label>
        <div className="space-y-1 border-t border-line pt-3 text-[12.5px]">
          <div className="flex justify-between"><span className="text-muted">Price per share</span><span className="tabular-nums">${price.toFixed(3)}</span></div>
          <div className="flex justify-between"><span className="text-muted">PREDICT fee, traded leg</span><span className="tabular-nums">{fmt(stake * FEE)}</span></div>
          <div className="flex justify-between"><span className="text-muted">Value at today’s prices</span><span className="tabular-nums">{fmt(fair)}</span></div>
        </div>
        <p className="text-[11.5px] leading-relaxed text-faint">
          Spot price, before price impact. The trade ticket quotes against the live pool and enforces your slippage limit.
        </p>
      </div>
      <div className="min-w-0 p-5">
        <div className="kicker mb-2">Fig. 2 · Where {fmt(stake)} can end up</div>
        <svg viewBox="0 0 640 232" className="h-auto w-full" aria-label="Payoff tree">
          <rect x="4" y="96" width="92" height="40" fill="none" stroke="var(--color-line-strong)" />
          <text x="14" y="111" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.1em">STAKE</text>
          <text x="14" y="127" fontSize="13" fill="var(--color-fg)" fontFamily="var(--font-mono)">{fmt(stake)}</text>
          <path d="M96 116 H150" stroke="var(--color-fg)" strokeOpacity="0.6" />
          <rect x="146" y="112" width="8" height="8" transform="rotate(45 150 116)" fill="var(--color-fg)" />
          {/* your world */}
          <path d="M150 116 L190 81 H230" stroke={wTone} fill="none" strokeDasharray={world === "n" ? "5 4" : undefined} />
          <rect x="226" y="77" width="8" height="8" transform="rotate(45 230 81)" fill={wTone} />
          <text x="178" y="70" fontSize="9" fill={wTone} fontFamily="var(--font-mono)" letterSpacing="0.08em">{wName.toUpperCase()}</text>
          <path d="M230 81 L262 46 H330" stroke={wTone} fill="none" strokeDasharray={world === "n" ? "5 4" : undefined} />
          <path d="M230 81 L262 116 H330" stroke={wTone} strokeOpacity="0.5" fill="none" strokeDasharray={world === "n" ? "5 4" : undefined} />
          {/* other world */}
          <path d="M150 116 L190 151 H230 L262 186 H330" stroke={oTone} fill="none" strokeDasharray={world === "a" ? "5 4" : undefined} />
          <text x="178" y="170" fontSize="9" fill={oTone} fontFamily="var(--font-mono)" letterSpacing="0.08em">{oName.toUpperCase()}</text>
          {leaves.map((l) => (
            <g key={l.y}>
              <rect x="330" y={l.y - 22} width="306" height="44" fill="var(--color-bg)" stroke="var(--color-line-strong)" />
              <text x="342" y={l.y - 6} fontSize="9.5" fill={l.tone} fontFamily="var(--font-mono)">{l.label}</text>
              <text x="342" y={l.y + 11} fontSize="9.5" fill="var(--color-faint)" fontFamily="var(--font-mono)">{l.note}</text>
              <text x="624" y={l.y - 3} textAnchor="end" fontSize="17" fill="var(--color-fg)" fontWeight="300">{l.value}</text>
              <text x="624" y={l.y + 13} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill={l.net > 0.005 ? "var(--color-yes)" : l.net < -0.005 ? "var(--color-no)" : "var(--color-faint)"}>
                {l.net > 0.005 ? "+" : l.net < -0.005 ? "−" : "±"}
                {fmt(Math.abs(l.net))}
              </text>
            </g>
          ))}
        </svg>
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
          A plain bet on B loses whenever B goes against you. Here the loss needs two things to go wrong: your world has to happen{" "}
          <em className="serif-i text-[14px] text-fg">and</em> B has to miss. In the other world nothing was traded, so nothing is lost
          but time.
        </p>
      </div>
    </div>
  );
}
