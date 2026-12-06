// Creates a Pyth-resolved Market A for a new pair: the resolver bot becomes its
// authority, seeds its liquidity, and settles it at expiry from Pyth's on-chain
// price. Test clusters only: on mainnet, conditions are created by the operator.
import { NextRequest, NextResponse } from "next/server";
import { Connection } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CLUSTER, RPC_URL, USDC_MINT } from "../../../../lib/config";
import { PYTH_FEEDS, conditionTitle, type FeedSymbol } from "../../../../lib/bots";
import { ixDepositLiquidity, ixInitializeMarket, marketPda, nowTs, randomMarketId } from "../../../../lib/predict";
import { confirmOrThrow, prepareTransaction } from "../../../../lib/tx";
import { loadServerKey } from "../../../../lib/server-keys";

export const dynamic = "force-dynamic";

const SEED = (CLUSTER === "localnet" ? 500 : 50) * 1_000_000;

export async function POST(req: NextRequest) {
  if (CLUSTER === "mainnet") return NextResponse.json({ error: "Not available on mainnet" }, { status: 404 });
  const resolver = loadServerKey("resolver");
  if (!resolver) return NextResponse.json({ error: "The resolver bot is not set up on this server" }, { status: 503 });

  let feed: FeedSymbol, op: ">" | "<", strike: number, endTs: number, priceBps: number;
  try {
    const b = await req.json();
    feed = b.feed;
    op = b.op === "<" ? "<" : ">";
    strike = Number(b.strike);
    endTs = Math.floor(Number(b.endTs));
    priceBps = Math.round(Number(b.priceBps));
    if (!(feed in PYTH_FEEDS)) throw new Error("Unknown feed");
    if (!(strike > 0)) throw new Error("Strike must be positive");
    if (!(endTs >= nowTs() + 300)) throw new Error("Expiry must be at least 5 minutes away");
    if (endTs > nowTs() + 30 * 86_400) throw new Error("Expiry must be within 30 days (PREDICT's limit)");
    if (!(priceBps >= 100 && priceBps <= 9900)) throw new Error("Opening P(A) must be 1–99%");
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Invalid request" }, { status: 400 });
  }

  const connection = new Connection(process.env.SOLANA_RPC_URL || RPC_URL, "confirmed");
  try {
    const bal = await getAccount(connection, getAssociatedTokenAddressSync(USDC_MINT, resolver.publicKey))
      .then((a) => Number(a.amount))
      .catch(() => 0);
    if (bal < SEED) return NextResponse.json({ error: "The resolver is out of test USDC; try again later" }, { status: 503 });

    const name = conditionTitle({ feed, op, strike });
    const marketId = randomMarketId();
    const market = marketPda(marketId);
    const instructions = [
      await ixInitializeMarket(connection, {
        authority: resolver.publicKey,
        marketId,
        collateralMint: USDC_MINT,
        endTs,
        name,
        initialPriceBps: priceBps,
      }),
      await ixDepositLiquidity(connection, { signer: resolver.publicKey, market, collateralMint: USDC_MINT, amount: SEED }),
    ];
    const prepared = await prepareTransaction(connection, resolver.publicKey, instructions);
    prepared.tx.sign(resolver);
    const signature = await connection.sendRawTransaction(prepared.tx.serialize(), { skipPreflight: true });
    await confirmOrThrow(connection, signature, prepared.blockhash, prepared.lastValidBlockHeight);
    return NextResponse.json({ market: market.toBase58(), name, endTs, signature, resolver: resolver.publicKey.toBase58() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export function GET() {
  return NextResponse.json({ feeds: Object.keys(PYTH_FEEDS), resolver: loadServerKey("resolver")?.publicKey.toBase58() ?? null, seed: SEED, available: CLUSTER !== "mainnet" });
}

