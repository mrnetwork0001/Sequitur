// Seed demo pairs (localnet or devnet). The creator key launches and funds
// every market and becomes their resolver; on localnet USDC is minted locally,
// on devnet the creator must already hold PREDICT mock USDC (faucet).
//
//   cd app && NEXT_PUBLIC_CLUSTER=localnet NEXT_PUBLIC_SOLANA_RPC=http://127.0.0.1:8899 npx tsx scripts/seed-demo.mts
import path from "node:path";
import { Connection, Keypair } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CLUSTER, RPC_URL, USDC_MINT } from "../src/lib/config.ts";
import { buildTrade, launchSteps, newLaunchState, type LaunchParams } from "../src/lib/flows.ts";
import { loadPairView } from "../src/lib/pairs.ts";
import { nowTs, randomMarketId } from "../src/lib/predict.ts";
import { fetchRegistry, ixInitializeRegistry, ixSetFeatured, pairPda } from "../src/lib/sequitur.ts";
import { ensureSol, loadOrCreateKeypair, mintUsdc, sendStep } from "./node-utils.mts";

if (CLUSTER === "mainnet") throw new Error("seed-demo is for localnet/devnet only");
const KEYS = process.env.SEQUITUR_KEYS_DIR ?? path.resolve("..", CLUSTER === "devnet" ? ".devnet-keys" : ".localnet-keys");
const conn = new Connection(RPC_URL, "confirmed");
const U = 1_000_000;
const DAY = 86_400;
const scale = Number(process.env.SEED_SCALE ?? (CLUSTER === "devnet" ? 0.1 : 1));

const creator = loadOrCreateKeypair(path.join(KEYS, "authority.json"));
console.log(`${CLUSTER} · ${RPC_URL}\ncreator ${creator.publicKey.toBase58()}`);

if (CLUSTER === "localnet") {
  await ensureSol(conn, creator.publicKey, 5);
  const mintAuth = loadOrCreateKeypair(path.join(KEYS, "usdc-mint-authority.json"));
  await mintUsdc(conn, mintAuth, USDC_MINT, creator.publicKey, 50_000n * BigInt(U));
}
const bal = Number((await getAccount(conn, getAssociatedTokenAddressSync(USDC_MINT, creator.publicKey))).amount);
console.log(`creator USDC ${bal / U}`);

if (!(await fetchRegistry(conn))) {
  await sendStep(conn, creator, { label: "Initialize registry", instructions: [await ixInitializeRegistry(conn, creator.publicKey)] });
}

const t = nowTs();
const PAIRS: (Omit<LaunchParams, "seedA" | "seedBranch" | "seedB"> & { trades: [("yes" | "no"), ("yes" | "no"), number][] })[] = [
  {
    eventATitle: "The Fed cuts rates at its next FOMC meeting",
    eventBTitle: "The S&P 500 closes the month above its current level",
    category: "Macro",
    endA: t + 20 * DAY,
    endB: t + 28 * DAY,
    priceABps: 3800,
    priceBGivenABps: 6800,
    priceBGivenNotABps: 5200,
    priceBBps: 5800,
    trades: [["yes", "yes", 120], ["no", "no", 60]],
  },
  {
    eventATitle: "Spot SOL ETFs record $1B of net inflows this month",
    eventBTitle: "SOL trades above $300 at month end",
    category: "Crypto",
    endA: t + 25 * DAY,
    endB: t + 29 * DAY,
    priceABps: 3000,
    priceBGivenABps: 6200,
    priceBGivenNotABps: 2800,
    priceBBps: 3800,
    trades: [["yes", "yes", 150], ["no", "yes", 40]],
  },
  {
    eventATitle: "OpenAI ships a new frontier model this month",
    eventBTitle: "NVDA outperforms the Nasdaq-100 this month",
    category: "Tech",
    endA: t + 18 * DAY,
    endB: t + 27 * DAY,
    priceABps: 5500,
    priceBGivenABps: 5800,
    priceBGivenNotABps: 4700,
    priceBBps: 5300,
    trades: [["yes", "no", 50]],
  },
  {
    eventATitle: "A US government shutdown begins before the deadline",
    eventBTitle: "The 10-year Treasury yield ends the month above 4.5%",
    category: "Politics",
    endA: t + 15 * DAY,
    endB: t + 26 * DAY,
    priceABps: 2500,
    priceBGivenABps: 4100,
    priceBGivenNotABps: 3300,
    priceBBps: 3500,
    trades: [],
  },
];

const trader = Keypair.generate();
if (CLUSTER === "localnet") {
  await ensureSol(conn, trader.publicKey, 2);
  const mintAuth = loadOrCreateKeypair(path.join(KEYS, "usdc-mint-authority.json"));
  await mintUsdc(conn, mintAuth, USDC_MINT, trader.publicKey, 2_000n * BigInt(U));
}

for (const spec of PAIRS) {
  const { trades, ...rest } = spec;
  const state = newLaunchState(
    { ...rest, seedA: Math.round(2000 * scale) * U, seedBranch: Math.round(1500 * scale) * U, seedB: Math.round(1000 * scale) * U },
    creator.publicKey,
    USDC_MINT,
    randomMarketId
  );
  console.log(`\n${spec.eventATitle} → ${spec.eventBTitle}`);
  for (const step of launchSteps(state)) {
    await sendStep(conn, creator, await step.build(conn, state));
    state.done.push(step.key);
  }
  await sendStep(conn, creator, {
    label: "Feature",
    instructions: [await ixSetFeatured(conn, { admin: creator.publicKey, pair: pairPda(state.pairId!), featured: true })],
  });
  if (CLUSTER === "localnet") {
    for (const [branch, side, usdc] of trades) {
      const view = (await loadPairView(conn, state.pairId!))!;
      const { step } = await buildTrade(conn, view, trader.publicKey, { branch, side, amount: usdc * U, slippageBps: 200 });
      await sendStep(conn, trader, step);
    }
  }
  console.log(`  pair #${state.pairId}`);
}
console.log("\nDone.");
