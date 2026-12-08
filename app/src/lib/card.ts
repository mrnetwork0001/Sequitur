// A wallet's result on one pair, for the share card.
//
// Everything is read from the chain: the wallet's own transactions give cost and
// payouts, its token accounts give what it still holds, and the keeper's price
// snapshots give the history. Nothing comes from the URL except which wallet and
// which pair, so a card cannot claim a result that did not happen.
import { Connection, PublicKey } from "@solana/web3.js";
import { BOT_ENV, fetchBotEvents, liftSeriesFrom, type LiftPoint } from "./bots";
import { CLUSTER, RPC_URL, USDC_MINT } from "./config";
import { computePnl, loadWalletEvents, type WalletEvent } from "./pnl";
import { hasPosition, loadHoldings, loadPairView, type Holdings, type PairView } from "./pairs";
import { loadServerKey } from "./server-keys";
import type { CardData, CardKind, CardLeg } from "./card-shared";

export * from "./card-shared";

const LEGS: CardLeg[] = ["bAYes", "bANo", "bNAYes", "bNANo", "cYes", "cNo"];

const worldOf = (l: CardLeg) => (l === "bAYes" || l === "bANo" ? "a" : l === "bNAYes" || l === "bNANo" ? "n" : null);

/**
 * The leg with the largest amount ever bought; escrow legs only if nothing else was traded.
 * Once A has resolved, a wallet that traded both worlds is described by its bet in the world that happened:
 * the other world's stake came back, so calling the whole position "refunded" would hide a real result.
 */
function mainLeg(events: WalletEvent[], happened: "a" | "n" | null): CardLeg {
  const bought = new Map<CardLeg, number>();
  for (const e of events) for (const l of LEGS) if ((e.legs[l] ?? 0) > 0) bought.set(l, (bought.get(l) ?? 0) + (e.legs[l] ?? 0));
  const ranked = [...bought].sort((a, b) => b[1] - a[1]);
  const inHappened = happened ? ranked.find(([l]) => worldOf(l) === happened) : undefined;
  return (inHappened ?? ranked.find(([l]) => l !== "cYes" && l !== "cNo") ?? ranked[0])?.[0] ?? "cYes";
}

/** Probability of the leg paying out, from one set of prices. */
function legProb(leg: CardLeg, p: { pA: number; pBA: number | null; pBNA: number | null }): number | null {
  switch (leg) {
    case "bAYes": return p.pBA;
    case "bANo": return p.pBA === null ? null : 1 - p.pBA;
    case "bNAYes": return p.pBNA;
    case "bNANo": return p.pBNA === null ? null : 1 - p.pBNA;
    case "cYes": return p.pA;
    case "cNo": return 1 - p.pA;
  }
}

function snapshotAt(snaps: LiftPoint[], t: number) {
  let best: LiftPoint | null = null;
  for (const s of snaps) if (s.t <= t) best = s;
  return best ?? snaps[0] ?? null;
}

export async function loadCard(walletAddress: string, pairId: number, connection = new Connection(RPC_URL, "confirmed")): Promise<CardData | null> {
  const wallet = new PublicKey(walletAddress);
  const view: PairView | null = await loadPairView(connection, pairId);
  if (!view) return null;

  const keeper = BOT_ENV.keeper ?? loadServerKey("keeper")?.publicKey ?? null;
  const [allEvents, holdings, botEvents] = await Promise.all([
    loadWalletEvents(connection, wallet, [view], USDC_MINT),
    loadHoldings(connection, view, wallet),
    keeper ? fetchBotEvents(connection, keeper, 300).catch(() => []) : Promise.resolve([]),
  ]);
  const events = allEvents.filter((e) => e.pairId === pairId);
  if (events.length === 0) return null;

  const snaps = liftSeriesFrom(botEvents, pairId);
  const now = Math.floor(Date.now() / 1000);
  const current = new Map<number, Holdings>([[pairId, holdings]]);
  const { pairs, series } = computePnl([view], current, events, new Map([[pairId, snaps]]), now);
  const p = pairs[0];

  const aOutcome = view.a.resolved ? (view.a.winningSide === 1 ? "yes" : "no") : null;
  const leg = mainLeg(events, aOutcome === "yes" ? "a" : aOutcome === "no" ? "n" : null);
  const world = worldOf(leg);

  const cost = (p.netCost + p.received) / 1e6;
  const pnl = p.pnl / 1e6;
  const settled = view.status === "a_yes" || view.status === "a_no";
  let kind: CardKind;
  const branch = world === "a" ? view.bGivenA : world === "n" ? view.bGivenNotA : null;
  if (settled && world && aOutcome && (world === "a") !== (aOutcome === "yes")) kind = "refunded";
  else if (settled && (world === null || branch?.resolved)) kind = pnl >= 0 ? "won" : "lost";
  else if (!hasPosition(holdings)) kind = "closed";
  else {
    // Still holding: is anything it depends on still trading?
    const market = world === null ? view.a : settled ? branch : view.a;
    const ended = view.status === "awaiting_a" || (market !== null && !market.resolved && market.endTs <= now);
    kind = ended ? "awaiting" : "open";
  }

  // Entry: the average fill (collateral paid per share bought), which includes the trade's own price impact.
  // A split turns 1 USDC into 1 cA_YES + 1 cA_NO, so USDC spent equals the collateral swapped into the branch.
  let spent = 0;
  let shares = 0;
  for (const e of events) {
    const got = e.legs[leg] ?? 0;
    if (got > 0 && e.usdc < 0) {
      spent += -e.usdc;
      shares += got;
    }
  }
  const entry = snapshotAt(snaps, events[0].time);
  const pEntry = shares > 0 ? Math.min(1, spent / shares) : entry ? legProb(leg, { pA: entry.pA, pBA: entry.pBA, pBNA: entry.pBNA }) : null;
  const pNow = legProb(leg, { pA: view.prices.pA, pBA: view.prices.pBGivenA, pBNA: view.prices.pBGivenNotA });

  return {
    wallet: walletAddress,
    pairId,
    cluster: CLUSTER,
    eventA: view.pair.eventATitle,
    eventB: view.pair.eventBTitle,
    category: view.pair.category,
    kind,
    leg,
    world,
    aOutcome,
    cost,
    received: p.received / 1e6,
    value: p.value / 1e6,
    pnl,
    pEntry,
    pNow,
    firstTime: events[0].time,
    lastTime: events.at(-1)!.time,
    heldUntil:
      kind === "open" || kind === "awaiting"
        ? now
        : kind === "closed"
          ? events.at(-1)!.time
          : Math.max(events.at(-1)!.time, Math.min(now, (world === null ? view.a : branch ?? view.a).endTs)),
    lastSignature: events.at(-1)!.signature,
    // From the first trade (P&L 0) through keeper snapshots to now.
    series: series.filter((s) => s.t >= events[0].time).map((s) => ({ t: s.t, pnl: s.pnl })),
    generatedAt: now,
  };
}

// Card pages and their images ask for the same data within moments of each other.
const cache = new Map<string, { at: number; data: Promise<CardData | null> }>();
const TTL_MS = 30_000;

/** `version` (e.g. the latest signature) starts a fresh entry, so a card asked for right after a trade includes it. */
export function loadCardCached(wallet: string, pairId: number, version = "") {
  const key = `${wallet}:${pairId}:${version.slice(0, 16)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  const data = loadCard(wallet, pairId).catch((e) => {
    cache.delete(key);
    throw e;
  });
  cache.set(key, { at: Date.now(), data });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return data;
}

export function parseCardParams(wallet: string, pair: string): { wallet: string; pairId: number } | null {
  if (!/^\d{1,9}$/.test(pair)) return null;
  try {
    return { wallet: new PublicKey(wallet).toBase58(), pairId: Number(pair) };
  } catch {
    return null;
  }
}
