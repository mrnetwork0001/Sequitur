// Seed Pyth-resolved pairs (localnet / devnet). The resolver key creates every
// market, so the autopilot (scripts/bots.mts) settles them from Pyth's on-chain
// price accounts. Strikes are set near the live price so outcomes are open.
//
//   cd app && NEXT_PUBLIC_CLUSTER=localnet NEXT_PUBLIC_SOLANA_RPC=http://127.0.0.1:8899 npx tsx scripts/seed-oracle.mts
import { Connection } from "@solana/web3.js";
import { CLUSTER, RPC_URL, USDC_MINT } from "../src/lib/config.ts";
import { PYTH_RPC, conditionTitle, readPythPrice, type FeedSymbol } from "../src/lib/bots.ts";
import { launchSteps, newLaunchState } from "../src/lib/flows.ts";
import { nowTs, randomMarketId } from "../src/lib/predict.ts";
import { ixSetFeatured, pairPda } from "../src/lib/sequitur.ts";
import { loadServerKey } from "../src/lib/server-keys.ts";
import { ensureSol, mintUsdc, sendStep } from "./node-utils.mts";

if (CLUSTER === "mainnet") throw new Error("seed-oracle is for localnet/devnet only");
const conn = new Connection(RPC_URL, "confirmed");
const pyth = new Connection(PYTH_RPC, "confirmed");
const U = 1_000_000;
const MIN = 60;
const DAY = 86_400;
const scale = CLUSTER === "devnet" ? 0.05 : 1;

const resolver = loadServerKey("resolver", true)!;
const admin = loadServerKey("authority");
if (CLUSTER === "localnet") {
  await ensureSol(conn, resolver.publicKey, 5);
  const mintAuth = loadServerKey("usdc-mint-authority");
  if (!mintAuth) throw new Error("usdc-mint-authority.json missing from the keys folder");
  await mintUsdc(conn, mintAuth, USDC_MINT, resolver.publicKey, 20_000n * BigInt(U));
}

const price = async (f: FeedSymbol) => (await readPythPrice(pyth, f)).price;
const round = (v: number, step: number) => Math.round(v / step) * step;
const [sol, btc, eth] = [await price("SOL/USD"), await price("BTC/USD"), await price("ETH/USD")];
console.log(`Pyth now: SOL ${sol.toFixed(2)} · BTC ${btc.toFixed(0)} · ETH ${eth.toFixed(2)}`);

const t = nowTs();
const quick = Number(process.env.ORACLE_MINUTES ?? 12);
const PAIRS = [
  {
    // short-lived: watch the resolver settle it live
    a: conditionTitle({ feed: "SOL/USD", op: ">", strike: round(sol, 0.25) }),
    b: conditionTitle({ feed: "BTC/USD", op: ">", strike: round(btc, 50) }),
    endA: t + quick * MIN,
    endB: t + (quick + 3) * MIN,
    pA: 5200,
    pBA: 6400,
    pBNA: 3900,
    // direct B deliberately off the implied blend (~52%) so the keeper has work
    pB: 4300,
  },
  {
    a: conditionTitle({ feed: "ETH/USD", op: ">", strike: round(eth * 1.03, 10) }),
    b: conditionTitle({ feed: "SOL/USD", op: ">", strike: round(sol * 1.05, 0.5) }),
    endA: t + 3 * DAY,
    endB: t + 4 * DAY,
    pA: 3600,
    pBA: 7100,
    pBNA: 2600,
    pB: 4600,
  },
];

for (const spec of PAIRS) {
  const state = newLaunchState(
    {
      eventATitle: spec.a,
      eventBTitle: spec.b,
      category: "Crypto",
      endA: spec.endA,
      endB: spec.endB,
      priceABps: spec.pA,
      priceBGivenABps: spec.pBA,
      priceBGivenNotABps: spec.pBNA,
      priceBBps: spec.pB,
      seedA: Math.round(1500 * scale) * U,
      seedBranch: Math.round(1200 * scale) * U,
      seedB: Math.round(800 * scale) * U,
    },
    resolver.publicKey,
    USDC_MINT,
    randomMarketId
  );
  console.log(`\nIF ${spec.a}\nTHEN ${spec.b}`);
  for (const step of launchSteps(state)) {
    await sendStep(conn, resolver, await step.build(conn, state));
    state.done.push(step.key);
  }
  if (admin) {
    await sendStep(conn, admin, {
      label: "Feature",
      instructions: [await ixSetFeatured(conn, { admin: admin.publicKey, pair: pairPda(state.pairId!), featured: true })],
    });
  }
  console.log(`  pair #${state.pairId}`);
}
console.log("\nDone. Run scripts/bots.mts to keep and resolve them.");
