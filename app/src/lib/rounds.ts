// Live rounds: short Pyth-settled pairs the resolver bot launches back to back,
// so there is always something to try that settles within minutes. A pair is
// a round when the resolver created it and its category is ROUND_CATEGORY.
// Client-safe.
import type { PublicKey } from "@solana/web3.js";
import { parseCondition, type FeedSymbol, type PriceCondition } from "./bots";
import type { PairView } from "./pairs";
import type { PairState } from "./sequitur";

export const ROUND_CATEGORY = "Live round";

/** PREDICT refuses markets shorter than five minutes, so no round can be shorter. */
export const ROUND_MIN_SECONDS = 300;

export function isRoundPair(pair: PairState, resolver: PublicKey | null): boolean {
  return pair.category === ROUND_CATEGORY && !!resolver && pair.creator.equals(resolver);
}

export type RoundPhase = "open" | "a_closed" | "settling" | "settled";

export interface RoundCondition extends PriceCondition {
  title: string;
}

/** What the browser needs to draw a round (JSON-safe). */
export interface Round {
  pairId: number;
  a: RoundCondition;
  b: RoundCondition;
  /** Unix seconds. Trading on A closes at endA; the B branches at endB. */
  startTs: number;
  endA: number;
  endB: number;
  pA: number;
  pBA: number;
  pBNA: number;
  phase: RoundPhase;
  /** 1 YES, 2 NO, 0 unresolved. */
  aWon: number;
  /** The B branch that counted (A's world), 0 until it settles. */
  bWon: number;
  /** Mark-to-market USDC depth of the two branch pools (whole dollars). */
  depth: number;
}

export interface RoundsPayload {
  now: number;
  /** The round to show first: open, with the most useful time left. */
  live: Round | null;
  /** Other rounds still open. */
  upcoming: Round[];
  /** Recently closed rounds, newest first. */
  recent: Round[];
  prices: Partial<Record<FeedSymbol, { price: number; publishTime: number }>>;
  /** False when no resolver is configured (the bots are not part of this deployment). */
  enabled: boolean;
}

export function toRound(v: PairView, now: number): Round | null {
  const a = parseCondition(v.pair.eventATitle);
  const b = parseCondition(v.pair.eventBTitle);
  if (!a || !b) return null;
  const endB = Math.max(v.bGivenA?.endTs ?? v.a.endTs, v.bGivenNotA?.endTs ?? v.a.endTs);
  const branch = v.a.winningSide === 1 ? v.bGivenA : v.a.winningSide === 2 ? v.bGivenNotA : null;
  const phase: RoundPhase =
    v.a.resolved && branch?.resolved
      ? "settled"
      : now < v.a.endTs && v.status === "open"
        ? "open"
        : now < endB && !v.a.resolved
          ? "a_closed"
          : "settling";
  return {
    pairId: v.pair.pairId,
    a: { ...a, title: v.pair.eventATitle },
    b: { ...b, title: v.pair.eventBTitle },
    startTs: v.a.startTs,
    endA: v.a.endTs,
    endB,
    pA: v.prices.pA,
    pBA: v.prices.pBGivenA ?? 0.5,
    pBNA: v.prices.pBGivenNotA ?? 0.5,
    phase,
    aWon: v.a.winningSide,
    bWon: branch?.resolved ? branch.winningSide : 0,
    depth: Math.round(v.depth / 1e6),
  };
}

/**
 * The round worth showing: an open one with at least `minLeft` seconds to go,
 * soonest first; failing that, the open round with the most time left.
 */
export function pickLive(open: Round[], now: number, minLeft = 45): Round | null {
  const sorted = [...open].sort((x, y) => x.endA - y.endA);
  return sorted.find((r) => r.endA - now >= minLeft) ?? sorted[sorted.length - 1] ?? null;
}

/** "14:06" in the viewer's local time. */
export function clockTime(ts: number) {
  return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** "4:07" (or "1:02:07"). */
export function countdown(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(r).padStart(2, "0")}`;
}

/** "SOL above $142.31" without the "at expiry" tail. */
export function shortCondition(c: RoundCondition) {
  return c.title.replace(/\/USD/, "").replace(/\s+at expiry$/, "");
}
