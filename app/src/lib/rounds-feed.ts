// Server-only: the live-rounds payload (the round to show now, the others still
// open, recent results and the Pyth prices they settle on). Shared by
// /api/rounds and the MCP server. Reads only the newest pairs, and caches for a
// few seconds.
import { Connection } from "@solana/web3.js";
import { RPC_URL } from "./config";
import { BOT_ENV, PYTH_FEEDS, PYTH_RPC, decodePriceUpdate, pythPriceAccount, type FeedSymbol } from "./bots";
import { loadRecentPairViews } from "./pairs";
import { nowTs } from "./predict";
import { isRoundPair, pickLive, toRound, type Round, type RoundsPayload } from "./rounds";
import { loadServerKey } from "./server-keys";

const TTL_MS = 4_000;
const SCAN = 24;
let cache: { at: number; body: RoundsPayload } | null = null;
let inflight: Promise<RoundsPayload> | null = null;

async function prices(): Promise<RoundsPayload["prices"]> {
  const connection = new Connection(process.env.PYTH_RPC_SERVER || PYTH_RPC, "confirmed");
  const feeds = Object.keys(PYTH_FEEDS) as FeedSymbol[];
  const keys = feeds.map(pythPriceAccount);
  const infos = await connection.getMultipleAccountsInfo(keys, "confirmed");
  const out: RoundsPayload["prices"] = {};
  infos.forEach((info, i) => {
    if (!info) return;
    const p = decodePriceUpdate(feeds[i], keys[i], info.data);
    out[feeds[i]] = { price: p.price, publishTime: p.publishTime };
  });
  return out;
}

/** The resolver bot's address: rounds are the pairs it creates. */
export function resolverAddress() {
  return BOT_ENV.resolver ?? loadServerKey("resolver")?.publicKey ?? null;
}

async function load(): Promise<RoundsPayload> {
  const now = nowTs();
  const resolver = resolverAddress();
  if (!resolver) return { now, live: null, upcoming: [], recent: [], prices: {}, enabled: false };
  const connection = new Connection(RPC_URL, "confirmed");
  const [views, px] = await Promise.all([
    loadRecentPairViews(connection, SCAN),
    prices().catch(() => ({})),
  ]);
  const rounds = views
    .filter((v) => isRoundPair(v.pair, resolver))
    .map((v) => toRound(v, now))
    .filter((r): r is Round => r !== null);
  const open = rounds.filter((r) => r.phase === "open");
  const live = pickLive(open, now);
  return {
    now,
    live,
    upcoming: open.filter((r) => r.pairId !== live?.pairId).sort((x, y) => x.endA - y.endA),
    recent: rounds
      .filter((r) => r.phase !== "open")
      .sort((x, y) => y.endA - x.endA)
      .slice(0, 5),
    prices: px,
    enabled: true,
  };
}

export async function loadRounds(): Promise<RoundsPayload> {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    inflight ??= load().finally(() => (inflight = null));
    cache = { at: Date.now(), body: await inflight };
  }
  return cache.body;
}
