// Full lifecycle against a validator running the official PREDICT binary
// (scripts/localnet.sh): launch a pair, protected trades, close, merge,
// resolve A = NO / B = YES, settle, LP withdrawal and escrow invariants.
// Runs the same lib code as the browser. Takes ~6 minutes (PREDICT's minimum
// market duration is 5 minutes).
//
//   cd app && NEXT_PUBLIC_SOLANA_RPC=http://127.0.0.1:8899 npx tsx scripts/e2e-lifecycle.mts
import path from "node:path";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { getMint, getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { RPC_URL, USDC_MINT } from "../src/lib/config.ts";
import {
  buildClaims,
  buildClosePosition,
  buildResolveA,
  buildResolveB,
  buildTrade,
  buildWithdrawLiquidity,
  launchSteps,
  newLaunchState,
  quoteTrade,
  resolvable,
} from "../src/lib/flows.ts";
import { loadHoldings, loadPairView, type PairView } from "../src/lib/pairs.ts";
import { nowTs, randomMarketId } from "../src/lib/predict.ts";
import { fetchRegistry, ixInitializeRegistry, ixSplit, ixRedeem } from "../src/lib/sequitur.ts";
import { ensureSol, loadOrCreateKeypair, mintUsdc, sendStep, sleep } from "./node-utils.mts";

const KEYS = process.env.SEQUITUR_KEYS_DIR ?? path.resolve("..", ".localnet-keys");
const conn = new Connection(RPC_URL, "confirmed");
const USDC = 1_000_000;

let failures = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) failures++;
};
const usdcOf = async (owner: PublicKey) => {
  try {
    return Number((await getAccount(conn, getAssociatedTokenAddressSync(USDC_MINT, owner))).amount);
  } catch {
    return 0;
  }
};
const expectFail = async (p: Promise<unknown>, needle: string, msg: string) => {
  try {
    await p;
    ok(false, `${msg} (succeeded unexpectedly)`);
  } catch (e) {
    const text = (e as Error).message;
    ok(text.includes(needle), `${msg}: "${text}"`);
  }
};

async function invariants(view: PairView, label: string) {
  const vault = Number((await getAccount(conn, view.pair.vault)).amount);
  const yes = Number((await getMint(conn, view.pair.cYesMint)).supply);
  const no = Number((await getMint(conn, view.pair.cNoMint)).supply);
  if (!view.a.resolved) ok(vault === yes && vault === no, `${label}: vault ${vault} = cYES ${yes} = cNO ${no}`);
  else {
    const win = view.a.winningSide === 1 ? yes : no;
    ok(vault === win, `${label}: vault ${vault} = winning supply ${win}`);
  }
}

const creator = loadOrCreateKeypair(path.join(KEYS, "authority.json"));
const mintAuth = loadOrCreateKeypair(path.join(KEYS, "usdc-mint-authority.json"));
const trader = Keypair.generate();
const closer = Keypair.generate();
console.log(`RPC ${RPC_URL}\ncreator ${creator.publicKey.toBase58()}\ntrader  ${trader.publicKey.toBase58()}`);

for (const k of [creator, trader, closer]) await ensureSol(conn, k.publicKey, 2);
await mintUsdc(conn, mintAuth, USDC_MINT, creator.publicKey, 5_000n * BigInt(USDC));
await mintUsdc(conn, mintAuth, USDC_MINT, trader.publicKey, 1_000n * BigInt(USDC));
await mintUsdc(conn, mintAuth, USDC_MINT, closer.publicKey, 1_000n * BigInt(USDC));

if (!(await fetchRegistry(conn))) {
  await sendStep(conn, creator, {
    label: "Initialize registry",
    instructions: [await ixInitializeRegistry(conn, creator.publicKey)],
  });
}

// ---------------------------------------------------------------- launch
const t0 = nowTs();
const state = newLaunchState(
  {
    eventATitle: "E2E: Fed cuts rates in March",
    eventBTitle: "E2E: S&P 500 closes the quarter higher",
    category: "Macro",
    endA: t0 + 320,
    endB: t0 + 330,
    priceABps: 4000,
    priceBGivenABps: 7000,
    priceBGivenNotABps: 4500,
    seedA: 500 * USDC,
    seedBranch: 300 * USDC,
    seedB: 200 * USDC,
    priceBBps: 5500,
  },
  creator.publicKey,
  USDC_MINT,
  randomMarketId
);
console.log("\nLaunch");
for (const step of launchSteps(state)) {
  await sendStep(conn, creator, await step.build(conn, state));
  state.done.push(step.key);
}
let view = (await loadPairView(conn, state.pairId!))!;
ok(view.status === "open", `pair #${state.pairId} is open`);
ok(Math.abs(view.prices.pA - 0.4) < 0.01, `P(A) ≈ 40% (${(view.prices.pA * 100).toFixed(2)}%)`);
ok(Math.abs(view.prices.pBGivenA! - 0.7) < 0.01, `P(B|A) ≈ 70% (${(view.prices.pBGivenA! * 100).toFixed(2)}%)`);
ok(Math.abs(view.prices.pBGivenNotA! - 0.45) < 0.01, `P(B|¬A) ≈ 45%`);
ok(view.causality !== null && Math.abs(view.causality.lift - 0.25) < 0.02, `lift ≈ +25pp`);
await invariants(view, "after launch");

// ---------------------------------------------------------------- trades
console.log("\nTrades");
const trade1 = { branch: "yes" as const, side: "yes" as const, amount: 100 * USDC, slippageBps: 100 };
const q1 = quoteTrade(view, trade1)!;
const before = await usdcOf(trader.publicKey);
const b1 = await buildTrade(conn, view, trader.publicKey, trade1);
await sendStep(conn, trader, b1.step);
let h = await loadHoldings(conn, view, trader.publicKey);
ok(before - (await usdcOf(trader.publicKey)) === 100 * USDC, "trade 1 debited exactly 100 USDC");
ok(h.cNo === BigInt(100 * USDC), `trade 1 kept 100 cA_NO as the refund leg`);
const err1 = Math.abs(Number(h.bAYes) - q1.sharesOut) / q1.sharesOut;
ok(err1 < 0.002, `B|A YES shares ${Number(h.bAYes) / USDC} match quote ${q1.sharesOut / USDC} (err ${(err1 * 100).toFixed(3)}%)`);
view = (await loadPairView(conn, state.pairId!))!;
ok(view.prices.pBGivenA! > 0.7, `P(B|A) moved up to ${(view.prices.pBGivenA! * 100).toFixed(2)}%`);

const trade2 = { branch: "no" as const, side: "no" as const, amount: 50 * USDC, slippageBps: 100 };
await sendStep(conn, trader, (await buildTrade(conn, view, trader.publicKey, trade2)).step);
h = await loadHoldings(conn, view, trader.publicKey);
ok(h.cYes === BigInt(50 * USDC) && h.cNo === BigInt(100 * USDC), "trade 2 kept 50 cA_YES");

// Slippage guard: an impossible minimum must fail.
await expectFail(
  (async () => {
    const t = await buildTrade(conn, view, trader.publicKey, { ...trade1, amount: 10 * USDC, slippageBps: -5000 });
    await sendStep(conn, trader, t.step, true);
  })(),
  "",
  "trade with an unreachable min output is rejected"
);

// Merge matched cA pairs back to USDC.
const claimsOpen = await buildClaims(conn, view, trader.publicKey, h);
const merge = claimsOpen.find((c) => c.key === "merge");
ok(merge?.payout === 50 * USDC, "merge offers the 50 matched cA pairs");
const pre = await usdcOf(trader.publicKey);
await sendStep(conn, trader, merge!.step);
ok((await usdcOf(trader.publicKey)) - pre === 50 * USDC, "merge returned 50 USDC");

// Open and close a position: round trip costs the two 2% fees plus impact.
console.log("\nClose position");
view = (await loadPairView(conn, state.pairId!))!;
const c0 = await usdcOf(closer.publicKey);
await sendStep(conn, closer, (await buildTrade(conn, view, closer.publicKey, { branch: "yes", side: "no", amount: 40 * USDC, slippageBps: 100 })).step);
view = (await loadPairView(conn, state.pairId!))!;
const ch = await loadHoldings(conn, view, closer.publicKey);
const close = await buildClosePosition(conn, view, closer.publicKey, ch, 100);
await sendStep(conn, closer, close!.step);
const back = (await usdcOf(closer.publicKey)) - (c0 - 40 * USDC);
ok(back > 36 * USDC && back < 40 * USDC, `closing returned ${back / USDC} of 40 USDC`);
view = (await loadPairView(conn, state.pairId!))!;
await invariants(view, "before resolution");

// ---------------------------------------------------------------- resolve
const waitFor = view.bGivenA!.endTs - nowTs() + 3;
console.log(`\nWaiting ${waitFor}s for the markets to expire…`);
await sleep(Math.max(0, waitFor) * 1000);
view = (await loadPairView(conn, state.pairId!))!;
const r = resolvable(view, creator.publicKey, nowTs());
ok(!!r.a && r.b.length === 3, "creator can resolve A and the three B markets");
await sendStep(conn, creator, await buildResolveA(conn, view, creator.publicKey, "no"));
await sendStep(conn, creator, await buildResolveB(conn, r.b, creator.publicKey, "yes"));
view = (await loadPairView(conn, state.pairId!))!;
ok(view.status === "a_no", "pair shows A resolved NO");
await invariants(view, "after resolution");

await expectFail(
  sendStep(conn, trader, { label: "late split", instructions: [await ixSplit(conn, { pair: view.pair, user: trader.publicKey, amount: USDC })] }, true),
  "already resolved",
  "split after A resolves is rejected"
);
await expectFail(
  sendStep(conn, trader, { label: "redeem loser", instructions: [await ixRedeem(conn, { pair: view.pair, user: trader.publicKey, winningMint: view.pair.cYesMint, amount: 1 })] }, true),
  "not the winning",
  "redeeming the losing cA token is rejected"
);

// ---------------------------------------------------------------- settle
console.log("\nSettle");
h = await loadHoldings(conn, view, trader.publicKey);
const claims = await buildClaims(conn, view, trader.publicKey, h);
const settle = claims.find((c) => c.key === "settle");
// Trade 1's refund leg was 100 cA_NO; 50 of it was already merged with trade 2's
// cA_YES. B|¬A NO shares lost (B = YES), so settle pays the remaining 50 cA_NO.
ok(settle?.payout === 50 * USDC, `settle pays the remaining 50 USDC of refund (got ${(settle?.payout ?? 0) / USDC})`);
const s0 = await usdcOf(trader.publicKey);
await sendStep(conn, trader, settle!.step);
ok((await usdcOf(trader.publicKey)) - s0 === 50 * USDC, "refund paid 1:1; with the merge, trade 1 got 100% back");
const traderEnd = await usdcOf(trader.publicKey);
console.log(`  trader: started 1000, ended ${traderEnd / USDC} USDC (lost only trade 2's 50 on a wrong B call)`);
ok(traderEnd === 950 * USDC, "trader net: −50 (trade 2 lost), trade 1 fully refunded");
view = (await loadPairView(conn, state.pairId!))!;
await invariants(view, "after settle");

console.log("\nCreator liquidity");
const cBefore = await usdcOf(creator.publicKey);
for (const step of await buildWithdrawLiquidity(conn, view, creator.publicKey)) {
  await sendStep(conn, creator, step);
}
view = (await loadPairView(conn, state.pairId!))!;
const ch2 = await loadHoldings(conn, view, creator.publicKey);
for (const c of await buildClaims(conn, view, creator.publicKey, ch2)) await sendStep(conn, creator, c.step);
const recovered = (await usdcOf(creator.publicKey)) - cBefore;
console.log(`  creator recovered ${recovered / USDC} USDC from liquidity and fees`);
ok(recovered > 0, "creator recovered liquidity");
view = (await loadPairView(conn, state.pairId!))!;
await invariants(view, "final");

console.log(failures === 0 ? "\nALL PASSED" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
