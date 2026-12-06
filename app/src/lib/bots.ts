// Shared by the keeper / resolver bots and the browser.
//
// The bots publish what they do as SPL Memo instructions inside the very
// transactions that do it, so the app reads the whole log back from the chain:
//   fix  the keeper traded a direct B market back toward the implied blend
//   obs  the keeper's lift snapshot for every open pair (the lift chart)
//   res  the resolver settled a market from an on-chain Pyth price
import {
  Connection,
  PublicKey,
  TransactionInstruction,
  type ParsedTransactionWithMeta,
} from "@solana/web3.js";
import { CLUSTER, RPC_URL } from "./config";
import type { MarketState } from "./predict";

export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const PREFIX = "sequitur:";

/** Gap (direct B − implied blend) below which the keeper leaves a pair alone. */
export const KEEPER_THRESHOLD = 0.015;

// ---------------------------------------------------------------- memo records

export interface FixRecord {
  k: "fix";
  /** pair id */
  p: number;
  /** gap before / after, in basis points of probability (100 = 1 pp) */
  g0: number;
  g1: number;
  /** what the keeper did on the direct B market */
  act: "buy_yes" | "buy_no" | "sell_yes" | "sell_no";
  /** raw units in (USDC for buys, shares for sells) */
  amt: number;
}

export interface ObsRecord {
  k: "obs";
  /** [pairId, P(A), P(B|A), P(B|¬A), P(B) or -1], all in bps */
  o: [number, number, number, number, number][];
}

export interface ResRecord {
  k: "res";
  /** resolved market */
  m: string;
  /** feed symbol, e.g. "SOL/USD" */
  f: string;
  op: ">" | "<";
  strike: number;
  /** Pyth price used and its publish time */
  px: number;
  t: number;
  /** Pyth price account read */
  acc: string;
  side: "yes" | "no";
  /** 1 when no update landed after expiry within the grace period */
  st?: 1;
}

export type BotRecord = FixRecord | ObsRecord | ResRecord;

export function memoIx(record: BotRecord, signer?: PublicKey) {
  return new TransactionInstruction({
    programId: MEMO_PROGRAM_ID,
    keys: signer ? [{ pubkey: signer, isSigner: true, isWritable: false }] : [],
    data: Buffer.from(PREFIX + JSON.stringify(record), "utf8"),
  });
}

export function parseMemo(text: string): BotRecord | null {
  const i = text.indexOf(PREFIX);
  if (i < 0) return null;
  try {
    const r = JSON.parse(text.slice(i + PREFIX.length));
    return r && (r.k === "fix" || r.k === "obs" || r.k === "res") ? (r as BotRecord) : null;
  } catch {
    return null;
  }
}

export const bps = (p: number) => Math.round(p * 10_000);

// ---------------------------------------------------------------- reading the log

export interface BotEvent {
  signature: string;
  time: number;
  record: BotRecord;
}

function memosOf(tx: ParsedTransactionWithMeta | null): string[] {
  if (!tx) return [];
  const out: string[] = [];
  for (const ix of tx.transaction.message.instructions) {
    if ("parsed" in ix && ix.program === "spl-memo" && typeof ix.parsed === "string") out.push(ix.parsed);
  }
  return out;
}

/** Newest first. Reads the bot wallet's recent transactions and decodes their memos. */
export async function fetchBotEvents(connection: Connection, bot: PublicKey, limit = 200): Promise<BotEvent[]> {
  const sigs = await connection.getSignaturesForAddress(bot, { limit }, "confirmed");
  const ok = sigs.filter((s) => !s.err && s.memo?.includes(PREFIX));
  const events: BotEvent[] = [];
  for (let i = 0; i < ok.length; i += 50) {
    const chunk = ok.slice(i, i + 50);
    const txs = await connection.getParsedTransactions(
      chunk.map((s) => s.signature),
      { maxSupportedTransactionVersion: 0, commitment: "confirmed" }
    );
    txs.forEach((tx, j) => {
      for (const m of memosOf(tx)) {
        const record = parseMemo(m);
        if (record) events.push({ signature: chunk[j].signature, time: chunk[j].blockTime ?? 0, record });
      }
    });
  }
  return events.sort((a, b) => b.time - a.time);
}

export interface LiftPoint {
  t: number;
  pA: number;
  pBA: number;
  pBNA: number;
  pB: number | null;
}

/** The keeper's price snapshots for one pair, oldest first. `events` newest first, as fetchBotEvents returns them. */
export function liftSeriesFrom(events: BotEvent[], pairId: number): LiftPoint[] {
  const out: LiftPoint[] = [];
  for (const e of events) {
    if (e.record.k !== "obs") continue;
    const row = e.record.o.find((r) => r[0] === pairId);
    if (row) out.push({ t: e.time, pA: row[1] / 1e4, pBA: row[2] / 1e4, pBNA: row[3] / 1e4, pB: row[4] < 0 ? null : row[4] / 1e4 });
  }
  return out.reverse();
}

// ---------------------------------------------------------------- Pyth

/** Pyth push-oracle feeds (shard 0). Same accounts on mainnet and devnet. */
export const PYTH_FEEDS = {
  "SOL/USD": "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  "BTC/USD": "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
  "ETH/USD": "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
} as const;
export type FeedSymbol = keyof typeof PYTH_FEEDS;

const PYTH_PUSH_ORACLE = new PublicKey("pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT");

export function pythPriceAccount(feed: FeedSymbol) {
  const shard = new Uint8Array(2);
  return PublicKey.findProgramAddressSync([shard, Buffer.from(PYTH_FEEDS[feed], "hex")], PYTH_PUSH_ORACLE)[0];
}

/**
 * Where Pyth prices are read. Localnet has no Pyth, so it reads the real feed
 * from mainnet; devnet and mainnet read their own cluster.
 */
export const PYTH_RPC =
  process.env.NEXT_PUBLIC_PYTH_RPC ||
  (CLUSTER === "localnet" ? "https://api.mainnet-beta.solana.com" : RPC_URL);

export interface PythPrice {
  feed: FeedSymbol;
  account: string;
  price: number;
  conf: number;
  publishTime: number;
}

/** Decodes a pyth-solana-receiver PriceUpdateV2 account. */
export function decodePriceUpdate(feed: FeedSymbol, account: PublicKey, data: Uint8Array): PythPrice {
  const d = Buffer.from(data);
  let o = 8 + 32; // discriminator, write authority
  o += d[o] === 0 ? 2 : 1; // verification level: Partial { num_signatures } | Full
  const feedId = d.subarray(o, o + 32).toString("hex");
  o += 32;
  if (feedId !== PYTH_FEEDS[feed]) throw new Error(`Pyth account ${account.toBase58()} is not ${feed}`);
  const price = d.readBigInt64LE(o);
  o += 8;
  const conf = d.readBigUInt64LE(o);
  o += 8;
  const expo = d.readInt32LE(o);
  o += 4;
  const publishTime = Number(d.readBigInt64LE(o));
  const scale = 10 ** expo;
  return { feed, account: account.toBase58(), price: Number(price) * scale, conf: Number(conf) * scale, publishTime };
}

export async function readPythPrice(connection: Connection, feed: FeedSymbol): Promise<PythPrice> {
  const account = pythPriceAccount(feed);
  const info = await connection.getAccountInfo(account, "confirmed");
  if (!info) throw new Error(`Pyth ${feed} account not found`);
  return decodePriceUpdate(feed, account, info.data);
}

// ---------------------------------------------------------------- price conditions

export interface PriceCondition {
  feed: FeedSymbol;
  op: ">" | "<";
  strike: number;
}

const COND_RE = /\b(SOL|BTC|ETH)\/USD (above|below) \$([0-9][0-9,]*(?:\.[0-9]+)?)/;

/** "SOL/USD above $250 at expiry" → { feed, op, strike }. Market names and pair titles use this form. */
export function parseCondition(text: string): PriceCondition | null {
  const m = COND_RE.exec(text);
  if (!m) return null;
  return {
    feed: `${m[1]}/USD` as FeedSymbol,
    op: m[2] === "above" ? ">" : "<",
    strike: Number(m[3].replace(/,/g, "")),
  };
}

export function formatStrike(v: number) {
  return v.toLocaleString("en-US", { maximumFractionDigits: v >= 1000 ? 0 : 2 });
}

export function conditionTitle(c: PriceCondition) {
  return `${c.feed} ${c.op === ">" ? "above" : "below"} $${formatStrike(c.strike)} at expiry`;
}

export function conditionHolds(c: PriceCondition, price: number) {
  return c.op === ">" ? price > c.strike : price < c.strike;
}

/** A market the resolver settles from Pyth: it is the authority and the name is a price condition. */
export function oracleCondition(m: MarketState | null, resolver: PublicKey | null): PriceCondition | null {
  if (!m || !resolver || !m.authority.equals(resolver)) return null;
  return parseCondition(m.name);
}

// ---------------------------------------------------------------- bot addresses

export interface BotAddresses {
  keeper: PublicKey | null;
  resolver: PublicKey | null;
}

function envKey(v: string | undefined) {
  try {
    return v ? new PublicKey(v) : null;
  } catch {
    return null;
  }
}

export const BOT_ENV: BotAddresses = {
  keeper: envKey(process.env.NEXT_PUBLIC_KEEPER_ADDRESS),
  resolver: envKey(process.env.NEXT_PUBLIC_RESOLVER_ADDRESS),
};
