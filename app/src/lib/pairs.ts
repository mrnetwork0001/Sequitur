// View models: pairs joined with their live PREDICT markets, and a user's
// holdings across a pair's tokens.
import { AccountLayout, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";
import { TRUSTED_CREATORS } from "./config";
import { causality } from "./pm-math";
import { fetchMarkets, isTradable, lEffAt, nowTs, yesPrice, type MarketState } from "./predict";
import { fetchAllPairs, fetchPair, fetchRecentPairs, type PairState } from "./sequitur";

export type PairStatus = "setup" | "open" | "awaiting_a" | "a_yes" | "a_no";

export interface PairView {
  pair: PairState;
  a: MarketState;
  bGivenA: MarketState | null;
  bGivenNotA: MarketState | null;
  b: MarketState | null;
  status: PairStatus;
  trusted: boolean;
  prices: { pA: number; pBGivenA: number | null; pBGivenNotA: number | null; pB: number | null };
  causality: ReturnType<typeof causality> | null;
  /** Mark-to-market USDC value of the two branch pools (raw units). */
  depth: number;
  /** Total collateral escrowed by Sequitur for this pair (raw units). */
  escrowed: bigint;
}

/** Collateral-denominated value of a pool's reserves (raw units). */
export function poolValue(m: MarketState): number {
  const p = yesPrice(m);
  return m.reserveYes * p + m.reserveNo * (1 - p);
}

function statusOf(pair: PairState, a: MarketState, bA: MarketState | null): PairStatus {
  if (a.resolved) return a.winningSide === 1 ? "a_yes" : "a_no";
  if (!pair.linked || !bA) return "setup";
  return isTradable(a) && isTradable(bA) ? "open" : "awaiting_a";
}

function buildView(pair: PairState, byKey: Map<string, MarketState>): PairView | null {
  const a = byKey.get(pair.marketA.toBase58());
  if (!a) return null;
  const bA = pair.linked ? byKey.get(pair.marketBGivenA.toBase58()) ?? null : null;
  const bNA = pair.linked ? byKey.get(pair.marketBGivenNotA.toBase58()) ?? null : null;
  const b = pair.marketB ? byKey.get(pair.marketB.toBase58()) ?? null : null;
  const pA = yesPrice(a);
  const pBA = bA ? yesPrice(bA) : null;
  const pBNA = bNA ? yesPrice(bNA) : null;
  const pB = b ? yesPrice(b) : null;
  // The branch pools are denominated in cA_YES / cA_NO, worth pA / (1 - pA) USDC each.
  const depthA = bA ? poolValue(bA) * pA : 0;
  const depthNA = bNA ? poolValue(bNA) * (1 - pA) : 0;
  return {
    pair,
    a,
    bGivenA: bA,
    bGivenNotA: bNA,
    b,
    status: statusOf(pair, a, bA),
    trusted:
      TRUSTED_CREATORS.length === 0 ||
      TRUSTED_CREATORS.includes(pair.creator.toBase58()) ||
      pair.featured,
    prices: { pA, pBGivenA: pBA, pBGivenNotA: pBNA, pB },
    causality: pBA !== null && pBNA !== null ? causality(pA, pBA, pBNA, pB) : null,
    depth: depthA + depthNA,
    escrowed: pair.totalSplit,
  };
}

function marketKeys(pairs: PairState[]) {
  const keys = new Map<string, PublicKey>();
  for (const p of pairs) {
    const list = [p.marketA];
    if (p.linked) list.push(p.marketBGivenA, p.marketBGivenNotA);
    if (p.marketB) list.push(p.marketB);
    for (const k of list) keys.set(k.toBase58(), k);
  }
  return [...keys.values()];
}

async function joinMarkets(connection: Connection, pairs: PairState[]) {
  const keys = marketKeys(pairs);
  const markets = await fetchMarkets(connection, keys);
  const byKey = new Map<string, MarketState>();
  markets.forEach((m, i) => m && byKey.set(keys[i].toBase58(), m));
  return pairs.map((p) => buildView(p, byKey)).filter((v): v is PairView => v !== null);
}

export async function loadPairViews(connection: Connection): Promise<PairView[]> {
  return joinMarkets(connection, await fetchAllPairs(connection));
}

/** Views for the newest `count` pairs only: cheap enough to poll. */
export async function loadRecentPairViews(connection: Connection, count: number): Promise<PairView[]> {
  return joinMarkets(connection, await fetchRecentPairs(connection, count));
}

export async function loadPairView(connection: Connection, pairId: number): Promise<PairView | null> {
  const pair = await fetchPair(connection, pairId);
  if (!pair) return null;
  const [view] = await joinMarkets(connection, [pair]);
  return view ?? null;
}

/** Seconds until Market A's trading window closes (0 when closed). */
export function secondsToClose(v: PairView) {
  const end = Math.min(v.a.endTs, v.bGivenA?.endTs ?? v.a.endTs, v.bGivenNotA?.endTs ?? v.a.endTs);
  return Math.max(0, end - nowTs());
}

export function branchLiquidity(m: MarketState | null) {
  return m ? lEffAt(m, nowTs()) : 0;
}

// ---------------------------------------------------------------- holdings

export interface Holdings {
  usdc: bigint;
  cYes: bigint;
  cNo: bigint;
  /** B|A YES / NO shares (denominated in cA_YES). */
  bAYes: bigint;
  bANo: bigint;
  /** B|not-A YES / NO shares (denominated in cA_NO). */
  bNAYes: bigint;
  bNANo: bigint;
}

export const EMPTY_HOLDINGS: Holdings = {
  usdc: 0n,
  cYes: 0n,
  cNo: 0n,
  bAYes: 0n,
  bANo: 0n,
  bNAYes: 0n,
  bNANo: 0n,
};

export async function loadHoldings(
  connection: Connection,
  view: PairView,
  owner: PublicKey
): Promise<Holdings> {
  const mints: [keyof Holdings, PublicKey | undefined][] = [
    ["usdc", view.pair.collateralMint],
    ["cYes", view.pair.cYesMint],
    ["cNo", view.pair.cNoMint],
    ["bAYes", view.bGivenA?.yesMint],
    ["bANo", view.bGivenA?.noMint],
    ["bNAYes", view.bGivenNotA?.yesMint],
    ["bNANo", view.bGivenNotA?.noMint],
  ];
  const present = mints.filter((m): m is [keyof Holdings, PublicKey] => !!m[1]);
  const atas = present.map(([, mint]) => getAssociatedTokenAddressSync(mint, owner, true));
  const infos = await connection.getMultipleAccountsInfo(atas, "confirmed");
  const out: Holdings = { ...EMPTY_HOLDINGS };
  present.forEach(([key], i) => {
    const info = infos[i];
    if (info && info.data.length >= AccountLayout.span) {
      out[key] = AccountLayout.decode(info.data).amount;
    }
  });
  return out;
}

export function hasPosition(h: Holdings) {
  return h.cYes > 0n || h.cNo > 0n || h.bAYes > 0n || h.bANo > 0n || h.bNAYes > 0n || h.bNANo > 0n;
}

/**
 * Mark-to-market value (raw collateral units) of a pair position, using spot
 * prices. Resolved markets price at 0 / 1.
 */
export function markToMarket(v: PairView, h: Holdings): number {
  const pA = v.prices.pA;
  const pBA = v.prices.pBGivenA ?? 0;
  const pBNA = v.prices.pBGivenNotA ?? 0;
  const n = (x: bigint) => Number(x);
  return (
    n(h.cYes) * pA +
    n(h.cNo) * (1 - pA) +
    (n(h.bAYes) * pBA + n(h.bANo) * (1 - pBA)) * pA +
    (n(h.bNAYes) * pBNA + n(h.bNANo) * (1 - pBNA)) * (1 - pA)
  );
}
