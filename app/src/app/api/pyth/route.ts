// Pyth prices for the browser. Reads the on-chain PriceUpdateV2 accounts
// server-side (public RPCs reject many browser origins) and caches briefly.
import { NextRequest, NextResponse } from "next/server";
import { Connection } from "@solana/web3.js";
import { PYTH_FEEDS, PYTH_RPC, decodePriceUpdate, pythPriceAccount, type FeedSymbol, type PythPrice } from "../../../lib/bots";

export const dynamic = "force-dynamic";

const TTL_MS = 10_000;
let cache: { at: number; prices: PythPrice[] } | null = null;
let inflight: Promise<PythPrice[]> | null = null;

async function readAll(): Promise<PythPrice[]> {
  const connection = new Connection(process.env.PYTH_RPC_SERVER || PYTH_RPC, "confirmed");
  const feeds = Object.keys(PYTH_FEEDS) as FeedSymbol[];
  const keys = feeds.map(pythPriceAccount);
  const infos = await connection.getMultipleAccountsInfo(keys, "confirmed");
  return infos.flatMap((info, i) => (info ? [decodePriceUpdate(feeds[i], keys[i], info.data)] : []));
}

export async function GET(req: NextRequest) {
  const want = (req.nextUrl.searchParams.get("feeds") ?? "").split(",").filter(Boolean);
  try {
    if (!cache || Date.now() - cache.at > TTL_MS) {
      inflight ??= readAll().finally(() => (inflight = null));
      cache = { at: Date.now(), prices: await inflight };
    }
    const prices = want.length ? cache.prices.filter((p) => want.includes(p.feed)) : cache.prices;
    return NextResponse.json({ prices }, { headers: { "cache-control": "public, max-age=5" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message, prices: cache?.prices ?? [] }, { status: 502 });
  }
}
