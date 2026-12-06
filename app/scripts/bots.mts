// Sequitur autopilot: the coherence keeper and the Pyth resolver, in one process.
//
//   keeper    Each pair can link a standalone B market. Its price should equal the
//             blend the conditional markets imply: P(A)·P(B|A) + P(¬A)·P(B|¬A).
//             When it drifts more than 1.5 pp, the keeper trades the direct market
//             back to the blend, sized exactly with the app's own quote math, and
//             writes the gap before and after into a memo in the same transaction.
//             It also posts lift snapshots for every open pair (the lift chart).
//   resolver  Markets the resolver is authority of whose name is a price condition
//             ("SOL/USD above $60 at expiry") are settled from Pyth's on-chain price
//             account: the first price published at or after expiry. The price, its
//             publish time and the account read go into the resolution transaction.
//
//   rounds    Keeps a short "live round" open at all times: a fresh pair of Pyth price
//             conditions (A closes ~6 min after launch, B a minute later) launched
//             by the resolver, which then settles it. Each launch locks ~0.09 SOL on devnet (~0.14 against the local fixture) of
//             rent that PREDICT never returns, so the pace follows the resolver's
//             SOL: back to back above ROUND_FAST_SOL, ROUND_SLOW_MINUTES apart below
//             it, paused under ROUND_MIN_SOL. Seed liquidity is withdrawn and
//             redeemed to USDC once a round settles. ROUNDS=off disables it.
//
//   cd app && NEXT_PUBLIC_CLUSTER=localnet NEXT_PUBLIC_SOLANA_RPC=http://127.0.0.1:8899 npx tsx scripts/bots.mts
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CLUSTER, RPC_URL, USDC_MINT } from "../src/lib/config.ts";
import {
  KEEPER_THRESHOLD,
  PYTH_RPC,
  bps,
  conditionHolds,
  conditionTitle,
  formatStrike,
  memoIx,
  parseCondition,
  readPythPrice,
  type FeedSymbol,
  type FixRecord,
  type ObsRecord,
} from "../src/lib/bots.ts";
import { buildClaims, buildWithdrawLiquidity, ensureAtas, launchSteps, newLaunchState } from "../src/lib/flows.ts";
import { loadHoldings, loadPairView, loadPairViews, loadRecentPairViews, type PairView } from "../src/lib/pairs.ts";
import { ROUND_CATEGORY, isRoundPair } from "../src/lib/rounds.ts";
import {
  fetchMarketsByAuthority,
  isTradable,
  ixResolveMarket,
  ixSwap,
  nowTs,
  quoteBuy,
  quoteSell,
  randomMarketId,
  swapAccountOwners,
  swapDirection,
  withSlippage,
  type MarketState,
} from "../src/lib/predict.ts";
import { loadServerKey } from "../src/lib/server-keys.ts";
import { ensureSol, mintUsdc, sendStep, sleep } from "./node-utils.mts";

const conn = new Connection(RPC_URL, "confirmed");
const pythConn = new Connection(PYTH_RPC, "confirmed");
const U = 1_000_000;
const KEEPER_EVERY = Number(process.env.KEEPER_SECONDS ?? 20) * 1000;
const OBS_EVERY = Number(process.env.OBS_SECONDS ?? (CLUSTER === "localnet" ? 60 : 120)) * 1000;
const RESOLVER_EVERY = Number(process.env.RESOLVER_SECONDS ?? 15) * 1000;
/** Max collateral per fix (raw). */
const MAX_FIX = Number(process.env.KEEPER_MAX_USDC ?? (CLUSTER === "localnet" ? 500 : 60)) * U;
/** After expiry, how long to wait for a fresh Pyth update before using the latest one. */
const PYTH_GRACE = Number(process.env.PYTH_GRACE_SECONDS ?? 1200);

const keeper = loadServerKey("keeper", true)!;
const resolver = loadServerKey("resolver", true)!;
const log = (who: string, msg: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${who.padEnd(8)} ${msg}`);

async function usdcBalance(owner: PublicKey) {
  try {
    return Number((await getAccount(conn, getAssociatedTokenAddressSync(USDC_MINT, owner))).amount);
  } catch {
    return 0;
  }
}

async function fund(owner: PublicKey, label: string, minUsdc: number) {
  if (CLUSTER === "localnet") {
    await ensureSol(conn, owner, 2);
    if ((await usdcBalance(owner)) < minUsdc * U) {
      const mintAuth = loadServerKey("usdc-mint-authority");
      if (mintAuth) await mintUsdc(conn, mintAuth, USDC_MINT, owner, BigInt(minUsdc * 4 * U));
    }
  } else if (CLUSTER === "devnet") {
    await ensureSol(conn, owner, 0.2).catch(() => log(label, "devnet airdrop failed; fund it with SOL manually"));
    if ((await usdcBalance(owner)) < minUsdc * U) {
      await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: owner.toBase58() }),
      }).catch(() => undefined);
    }
  }
  log(label, `${owner.toBase58()} · ${(await usdcBalance(owner)) / U} USDC`);
}

// ---------------------------------------------------------------- keeper

/** Spot YES price with accrual, as the next swap will see it. */
const spot = (m: MarketState) => quoteBuy(m, 1_000, "yes").priceBefore;

/** Smallest input in [0, max] whose YES price after the trade reaches `target` (monotone search). */
function solve(max: number, priceAfter: (x: number) => number, target: number, rising: boolean) {
  const reaches = (x: number) => (rising ? priceAfter(x) >= target : priceAfter(x) <= target);
  if (!reaches(max)) return max;
  let lo = 0;
  let hi = max;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (reaches(mid)) hi = mid;
    else lo = mid;
  }
  return Math.floor(hi);
}

async function tokenBalance(mint: PublicKey, owner: PublicKey) {
  try {
    return Number((await getAccount(conn, getAssociatedTokenAddressSync(mint, owner))).amount);
  } catch {
    return 0;
  }
}

async function fixPair(v: PairView): Promise<boolean> {
  const m = v.b!;
  const implied = v.causality!.impliedPB;
  const p = spot(m);
  const gap = p - implied;
  if (Math.abs(gap) < KEEPER_THRESHOLD) return false;

  const down = gap > 0; // direct B is too expensive: push YES down
  const heldSide = down ? "yes" : "no";
  const held = await tokenBalance(down ? m.yesMint : m.noMint, keeper.publicKey);
  let act: FixRecord["act"];
  let amountIn: number;
  let minOut: number;
  let after: number;

  if (held > 1_000) {
    // unwind inventory first: selling the side we hold moves the price the right way
    amountIn = solve(held, (s) => {
      const q = quoteSell(m, s, heldSide);
      return heldSide === "yes" ? q.priceAfter : 1 - q.priceAfter;
    }, implied, !down);
    const q = quoteSell(m, amountIn, heldSide);
    act = down ? "sell_yes" : "sell_no";
    minOut = withSlippage(q.amountOut, 100);
    after = heldSide === "yes" ? q.priceAfter : 1 - q.priceAfter;
  } else {
    const buySide = down ? "no" : "yes";
    amountIn = solve(MAX_FIX, (a) => {
      const q = quoteBuy(m, a, buySide);
      return buySide === "yes" ? q.priceAfter : 1 - q.priceAfter;
    }, implied, !down);
    const q = quoteBuy(m, amountIn, buySide);
    act = down ? "buy_no" : "buy_yes";
    minOut = withSlippage(q.sharesOut, 100);
    after = buySide === "yes" ? q.priceAfter : 1 - q.priceAfter;
  }
  if (amountIn < U || minOut <= 0) return false;

  const record: FixRecord = { k: "fix", p: v.pair.pairId, g0: bps(gap), g1: bps(after - implied), act, amt: amountIn };
  const atas = await ensureAtas(conn, keeper.publicKey, swapAccountOwners(m, keeper.publicKey));
  const swap = await ixSwap(conn, {
    signer: keeper.publicKey,
    market: m,
    direction: act.startsWith("buy") ? swapDirection("buy", act === "buy_yes" ? "yes" : "no") : swapDirection("sell", heldSide),
    amountIn,
    minOutput: minOut,
  });
  const sig = await sendStep(conn, keeper, { label: `fix pair #${v.pair.pairId}`, instructions: [...atas, swap, memoIx(record)] }, true);
  log("keeper", `pair #${v.pair.pairId}: gap ${(gap * 100).toFixed(2)} pp → ${((after - implied) * 100).toFixed(2)} pp · ${act} ${(amountIn / U).toFixed(2)} · ${sig.slice(0, 12)}…`);
  return true;
}

async function postObservation(views: PairView[]) {
  const rows: ObsRecord["o"] = views
    .filter((v) => v.status === "open" && v.causality)
    .slice(0, 20)
    .map((v) => [v.pair.pairId, bps(v.prices.pA), bps(v.prices.pBGivenA!), bps(v.prices.pBGivenNotA!), v.b ? bps(spot(v.b)) : -1]);
  if (rows.length === 0) return;
  await sendStep(conn, keeper, { label: "observation", instructions: [memoIx({ k: "obs", o: rows })] }, true);
  log("keeper", `snapshot · ${rows.length} pairs`);
}

let lastObs = 0;
async function keeperTick() {
  let views = await loadPairViews(conn);
  let fixed = false;
  for (const v of views) {
    if (v.status !== "open" || !v.b || !v.causality || !isTradable(v.b)) continue;
    try {
      fixed = (await fixPair(v)) || fixed;
    } catch (e) {
      log("keeper", `pair #${v.pair.pairId} failed: ${(e as Error).message}`);
    }
  }
  if (fixed) views = await loadPairViews(conn);
  if (fixed || Date.now() - lastObs > OBS_EVERY) {
    await postObservation(views);
    lastObs = Date.now();
  }
}

// ---------------------------------------------------------------- resolver

async function resolverTick() {
  const markets = await fetchMarketsByAuthority(conn, resolver.publicKey);
  const now = nowTs();
  for (const m of markets) {
    if (m.resolved || now < m.endTs) continue;
    const cond = parseCondition(m.name);
    if (!cond) continue;
    const px = await readPythPrice(pythConn, cond.feed);
    const fresh = px.publishTime >= m.endTs;
    if (!fresh && now - m.endTs < PYTH_GRACE) {
      log("resolver", `${m.name}: waiting for a Pyth update after expiry (latest ${now - px.publishTime}s old)`);
      continue;
    }
    const side = conditionHolds(cond, px.price) ? "yes" : "no";
    const ix = await ixResolveMarket(conn, { signer: resolver.publicKey, market: m.address, side });
    const memo = memoIx({
      k: "res",
      m: m.address.toBase58(),
      f: cond.feed,
      op: cond.op,
      strike: cond.strike,
      px: Number(px.price.toFixed(6)),
      t: px.publishTime,
      acc: px.account,
      side,
      ...(fresh ? {} : { st: 1 as const }),
    });
    try {
      const sig = await sendStep(conn, resolver, { label: `resolve ${m.name}`, instructions: [ix, memo] }, true);
      log("resolver", `${m.name} → ${side.toUpperCase()} (Pyth ${cond.feed} ${px.price.toFixed(4)} @ ${new Date(px.publishTime * 1000).toISOString()}) · ${sig.slice(0, 12)}…`);
    } catch (e) {
      log("resolver", `${m.name} failed: ${(e as Error).message}`);
    }
  }
}


// ---------------------------------------------------------------- rounds

const ROUNDS = (process.env.ROUNDS ?? (CLUSTER === "mainnet" ? "off" : "on")) !== "off";
const ROUNDS_EVERY = Number(process.env.ROUNDS_SECONDS ?? 10) * 1000;
/** Market A's life when SOL is plentiful, and when it is not (seconds). */
const ROUND_FAST = Number(process.env.ROUND_MINUTES ?? 6) * 60;
const ROUND_SLOW = Number(process.env.ROUND_SLOW_MINUTES ?? 30) * 60;
/** The B branches settle this long after A. */
const ROUND_B_AFTER = 60;
/** Launch the next round when the newest open one has this little time left. */
const ROUND_LEAD = Number(process.env.ROUND_LEAD_SECONDS ?? 75);
const ROUND_FAST_SOL = Number(process.env.ROUND_FAST_SOL ?? 5);
const ROUND_MIN_SOL = Number(process.env.ROUND_MIN_SOL ?? 0.3);
const ROUND_SEED_A = Number(process.env.ROUND_SEED_A ?? (CLUSTER === "localnet" ? 2000 : 300)) * U;
const ROUND_SEED_BRANCH = Number(process.env.ROUND_SEED_BRANCH ?? (CLUSTER === "localnet" ? 1500 : 250)) * U;
const ROUND_FEEDS: FeedSymbol[] = ["SOL/USD", "BTC/USD", "ETH/USD"];
/** A feed must have published this recently to be used: rounds settle on its next update. */
const ROUND_FRESH = Number(process.env.ROUND_FRESH_SECONDS ?? 300);

/** Strike = live price at the precision the title prints, so A starts as a coin flip. */
const strikeAt = (price: number) => Number(formatStrike(price).replace(/,/g, ""));

let roundCount = 0;
let lowSolWarned = 0;
const recycled = new Set<number>();

async function launchRound(life: number) {
  const t = nowTs();
  const all = await Promise.all(ROUND_FEEDS.map((f) => readPythPrice(pythConn, f)));
  const fresh = all.filter((p) => t - p.publishTime <= ROUND_FRESH);
  if (fresh.length < 2) {
    log("rounds", `waiting: fewer than two Pyth feeds updated in the last ${ROUND_FRESH}s (${all.map((p) => `${p.feed} ${t - p.publishTime}s`).join(", ")})`);
    return;
  }
  // Rotate through the fresh feeds: SOL→BTC, BTC→ETH, ETH→SOL (or SOL→BTC, BTC→SOL).
  const k = roundCount++;
  const pa = fresh[k % fresh.length];
  const pb = fresh[(k + 1) % fresh.length];
  const [fa, fb] = [pa.feed, pb.feed];
  const endA = t + life;
  const state = newLaunchState(
    {
      eventATitle: conditionTitle({ feed: fa, op: ">", strike: strikeAt(pa.price) }),
      eventBTitle: conditionTitle({ feed: fb, op: ">", strike: strikeAt(pb.price) }),
      category: ROUND_CATEGORY,
      endA,
      endB: endA + ROUND_B_AFTER,
      // A starts at even odds; crypto moves together, so B leans with A.
      priceABps: 5000,
      priceBGivenABps: 6000,
      priceBGivenNotABps: 4000,
      priceBBps: 5000,
      seedA: ROUND_SEED_A,
      seedBranch: ROUND_SEED_BRANCH,
      seedB: 0,
    },
    resolver.publicKey,
    USDC_MINT,
    randomMarketId
  );
  for (const step of launchSteps(state)) {
    await sendStep(conn, resolver, await step.build(conn, state), true);
    state.done.push(step.key);
  }
  log("rounds", `#${state.pairId} open until ${new Date(endA * 1000).toISOString().slice(11, 19)} · IF ${state.params.eventATitle} THEN ${state.params.eventBTitle}`);
}

/** Pull the seed liquidity out of settled rounds and redeem it to USDC. */
async function recycle(views: PairView[]) {
  for (const v of views) {
    if (recycled.has(v.pair.pairId) || !v.a.resolved) continue;
    const branch = v.a.winningSide === 1 ? v.bGivenA : v.bGivenNotA;
    const other = v.a.winningSide === 1 ? v.bGivenNotA : v.bGivenA;
    if (!branch?.resolved || (other && !other.resolved)) continue;
    try {
      for (const step of await buildWithdrawLiquidity(conn, v, resolver.publicKey)) {
        await sendStep(conn, resolver, step, true);
      }
      const fresh = (await loadPairView(conn, v.pair.pairId)) ?? v;
      const h = await loadHoldings(conn, fresh, resolver.publicKey);
      for (const action of await buildClaims(conn, fresh, resolver.publicKey, h)) {
        await sendStep(conn, resolver, action.step, true);
      }
      recycled.add(v.pair.pairId);
      log("rounds", `#${v.pair.pairId} settled · seed liquidity back to USDC (${(await usdcBalance(resolver.publicKey)) / U} USDC)`);
    } catch (e) {
      log("rounds", `#${v.pair.pairId} recycle failed: ${(e as Error).message}`);
      recycled.add(v.pair.pairId); // don't retry every tick; a restart tries again
    }
  }
}

async function roundsTick() {
  const views = (await loadRecentPairViews(conn, 40)).filter((v) => isRoundPair(v.pair, resolver.publicKey));
  const now = nowTs();
  const open = views.filter((v) => !v.a.resolved && v.a.endTs > now);
  const newest = Math.max(0, ...open.map((v) => v.a.endTs));
  if (newest - now <= ROUND_LEAD) {
    const sol = (await conn.getBalance(resolver.publicKey)) / LAMPORTS_PER_SOL;
    if (sol < ROUND_MIN_SOL) {
      if (Date.now() - lowSolWarned > 10 * 60_000) {
        log("rounds", `paused: resolver has ${sol.toFixed(3)} SOL (needs ${ROUND_MIN_SOL}); send devnet SOL to ${resolver.publicKey.toBase58()}`);
        lowSolWarned = Date.now();
      }
    } else {
      await fund(resolver.publicKey, "rounds", (ROUND_SEED_A + ROUND_SEED_BRANCH) / U + 50);
      await launchRound(sol >= ROUND_FAST_SOL ? ROUND_FAST : ROUND_SLOW);
    }
  }
  await recycle(views);
}

// ---------------------------------------------------------------- main

if (CLUSTER === "mainnet" && process.env.BOTS_MAINNET !== "yes") {
  throw new Error("Refusing to run on mainnet without BOTS_MAINNET=yes (the keeper trades real USDC).");
}
// RPC addresses often carry an API key: keep it out of the logs.
const hideKey = (url: string) => url.replace(/(api[-_]?key=)[^&]+/gi, "$1<hidden>");
console.log(`Sequitur autopilot · ${CLUSTER} · ${hideKey(RPC_URL)}\nPyth prices from ${hideKey(PYTH_RPC)}`);
await fund(keeper.publicKey, "keeper", 2_000);
await fund(resolver.publicKey, "resolver", 1_000);
console.log("Set these in the app's env to show the feeds without the keys folder:");
console.log(`  NEXT_PUBLIC_KEEPER_ADDRESS=${keeper.publicKey.toBase58()}\n  NEXT_PUBLIC_RESOLVER_ADDRESS=${resolver.publicKey.toBase58()}\n`);

async function loop(name: string, every: number, tick: () => Promise<void>) {
  for (;;) {
    try {
      await tick();
    } catch (e) {
      log(name, `tick failed: ${(e as Error).message}`);
    }
    await sleep(every);
  }
}

await Promise.all([
  loop("keeper", KEEPER_EVERY, keeperTick),
  loop("resolver", RESOLVER_EVERY, resolverTick),
  ...(ROUNDS ? [loop("rounds", ROUNDS_EVERY, roundsTick)] : []),
]);
