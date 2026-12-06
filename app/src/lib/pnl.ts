// Portfolio P&L from on-chain data only.
//
// Cost basis: the wallet's own transactions. Every split, trade, merge, redeem
// and claim changes token balances, and each transaction records the wallet's
// balances before and after, so we get exact USDC flows and holdings deltas
// per pair without trusting any server.
//
// History: holdings are rebuilt backwards from today's balances, then valued at
// the coherence keeper's on-chain price snapshots (and current prices for "now").
import type { Connection, ParsedTransactionWithMeta, PublicKey } from "@solana/web3.js";
import type { LiftPoint } from "./bots";
import { EMPTY_HOLDINGS, markToMarket, type Holdings, type PairView } from "./pairs";

type Leg = Exclude<keyof Holdings, "usdc">;
const LEGS: Leg[] = ["cYes", "cNo", "bAYes", "bANo", "bNAYes", "bNANo"];

export interface WalletEvent {
  signature: string;
  time: number;
  pairId: number;
  /** USDC change for the wallet, raw units (negative = spent). */
  usdc: number;
  legs: Partial<Record<Leg, number>>;
}

export interface PairPnl {
  pairId: number;
  /** USDC put in minus USDC taken out, raw units. */
  netCost: number;
  /** USDC taken out (sells, merges, redeems, claims), raw units. */
  received: number;
  value: number;
  pnl: number;
  trades: number;
}

export interface PnlPoint {
  t: number;
  value: number;
  pnl: number;
}

function mintIndex(views: PairView[]) {
  const map = new Map<string, { pairId: number; leg: Leg }>();
  for (const v of views) {
    const add = (mint: PublicKey | undefined, leg: Leg) => mint && map.set(mint.toBase58(), { pairId: v.pair.pairId, leg });
    add(v.pair.cYesMint, "cYes");
    add(v.pair.cNoMint, "cNo");
    add(v.bGivenA?.yesMint, "bAYes");
    add(v.bGivenA?.noMint, "bANo");
    add(v.bGivenNotA?.yesMint, "bNAYes");
    add(v.bGivenNotA?.noMint, "bNANo");
  }
  return map;
}

function deltas(tx: ParsedTransactionWithMeta, owner: string) {
  const out = new Map<string, number>();
  const pre = tx.meta?.preTokenBalances ?? [];
  const post = tx.meta?.postTokenBalances ?? [];
  for (const b of pre) if (b.owner === owner) out.set(b.mint, (out.get(b.mint) ?? 0) - Number(b.uiTokenAmount.amount));
  for (const b of post) if (b.owner === owner) out.set(b.mint, (out.get(b.mint) ?? 0) + Number(b.uiTokenAmount.amount));
  return out;
}

/** The wallet's Sequitur activity, oldest first. */
export async function loadWalletEvents(connection: Connection, wallet: PublicKey, views: PairView[], usdcMint: PublicKey, limit = 400): Promise<WalletEvent[]> {
  const owner = wallet.toBase58();
  const usdc = usdcMint.toBase58();
  const index = mintIndex(views);
  const sigs = (await connection.getSignaturesForAddress(wallet, { limit }, "confirmed")).filter((s) => !s.err);
  const events: WalletEvent[] = [];
  for (let i = 0; i < sigs.length; i += 25) {
    const chunk = sigs.slice(i, i + 25);
    const txs = await connection.getParsedTransactions(
      chunk.map((s) => s.signature),
      { maxSupportedTransactionVersion: 0, commitment: "confirmed" }
    );
    txs.forEach((tx, j) => {
      if (!tx || tx.meta?.err) return;
      const d = deltas(tx, owner);
      const byPair = new Map<number, Partial<Record<Leg, number>>>();
      for (const [mint, amt] of d) {
        const hit = index.get(mint);
        if (!hit || amt === 0) continue;
        const legs = byPair.get(hit.pairId) ?? {};
        legs[hit.leg] = (legs[hit.leg] ?? 0) + amt;
        byPair.set(hit.pairId, legs);
      }
      if (byPair.size === 0) return;
      // A transaction touches one pair in practice; if several, attribute USDC to the first.
      let first = true;
      for (const [pairId, legs] of byPair) {
        events.push({ signature: chunk[j].signature, time: chunk[j].blockTime ?? 0, pairId, usdc: first ? d.get(usdc) ?? 0 : 0, legs });
        first = false;
      }
    });
  }
  return events.sort((a, b) => a.time - b.time);
}

type Prices = { pA: number; pBGivenA: number; pBGivenNotA: number };

function valueAt(view: PairView, h: Holdings, p: Prices | null) {
  if (!p) return markToMarket(view, h);
  return markToMarket({ ...view, prices: { ...view.prices, pA: p.pA, pBGivenA: p.pBGivenA, pBGivenNotA: p.pBGivenNotA } }, h);
}

/**
 * P&L per pair and over time.
 * `current`: today's holdings per pair. `snapshots`: keeper price history per pair, oldest first.
 */
export function computePnl(views: PairView[], current: Map<number, Holdings>, events: WalletEvent[], snapshots: Map<number, LiftPoint[]>, now: number) {
  const byId = new Map(views.map((v) => [v.pair.pairId, v]));
  const pairIds = [...new Set(events.map((e) => e.pairId))].filter((id) => byId.has(id));

  // Rebuild each pair's holdings after every event, walking back from today.
  const timeline = new Map<number, { t: number; h: Holdings }[]>();
  for (const id of pairIds) {
    let h: Holdings = { ...(current.get(id) ?? EMPTY_HOLDINGS) };
    const evs = events.filter((e) => e.pairId === id);
    const states: { t: number; h: Holdings }[] = [{ t: now, h }];
    for (let i = evs.length - 1; i >= 0; i--) {
      const before = { ...h };
      for (const leg of LEGS) before[leg] = BigInt(Math.max(0, Number(h[leg]) - (evs[i].legs[leg] ?? 0)));
      states.unshift({ t: evs[i].time, h }); // holdings right after this event
      h = before;
    }
    states.unshift({ t: (evs[0]?.time ?? now) - 1, h }); // before the first known event
    timeline.set(id, states);
  }

  const holdingsAt = (id: number, t: number) => {
    const s = timeline.get(id)!;
    let h = s[0].h;
    for (const x of s) if (x.t <= t) h = x.h;
    return h;
  };
  const pricesAt = (id: number, t: number): Prices | null => {
    if (t >= now - 1) return null; // today's prices
    const view = byId.get(id)!;
    const snaps = snapshots.get(id) ?? [];
    const last = snaps.at(-1);
    // Past the last snapshot of a pair that is no longer trading: use where it settled.
    if (view.status !== "open" && (!last || t > last.t)) return null;
    let best: LiftPoint | null = null;
    for (const p of snaps) if (p.t <= t) best = p;
    best ??= snaps[0] ?? null;
    return best ? { pA: best.pA, pBGivenA: best.pBA, pBGivenNotA: best.pBNA } : null;
  };

  // Per pair, today.
  const pairs: PairPnl[] = pairIds.map((id) => {
    const evs = events.filter((e) => e.pairId === id);
    const spent = evs.reduce((s, e) => s + Math.min(0, e.usdc), 0);
    const received = evs.reduce((s, e) => s + Math.max(0, e.usdc), 0);
    const value = markToMarket(byId.get(id)!, current.get(id) ?? EMPTY_HOLDINGS);
    return { pairId: id, netCost: -spent - received, received, value, pnl: value + received + spent, trades: evs.length };
  });

  // Over time: every event and snapshot time from the first event on, plus now.
  const t0 = events.length ? events[0].time : now;
  const times = new Set<number>([now]);
  for (const e of events) times.add(e.time);
  for (const id of pairIds) for (const p of snapshots.get(id) ?? []) if (p.t >= t0) times.add(p.t);
  // At a trade's own timestamp the only price on record is the snapshot from before it,
  // which would show a jump that never happened. Carry P&L across the trade instead
  // (holdings and cash from just before); the next snapshot moves it from there.
  const tradeTimes = new Set(events.map((e) => e.time));
  const series: PnlPoint[] = [...times]
    .sort((a, b) => a - b)
    .map((t) => {
      const at = tradeTimes.has(t) && t < now ? t - 1 : t;
      let value = 0;
      let cash = 0;
      for (const id of pairIds) value += valueAt(byId.get(id)!, holdingsAt(id, at), pricesAt(id, at));
      for (const e of events) if (e.time <= at) cash += e.usdc;
      return { t, value: value / 1e6, pnl: (value + cash) / 1e6 };
    });

  const total = pairs.reduce(
    (s, p) => ({ value: s.value + p.value, pnl: s.pnl + p.pnl, cost: s.cost + p.netCost, received: s.received + p.received }),
    { value: 0, pnl: 0, cost: 0, received: 0 }
  );
  return { pairs, series, total, first: events[0]?.time ?? null };
}
