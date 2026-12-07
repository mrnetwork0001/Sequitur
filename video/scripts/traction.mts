// Counts what Sequitur has brought to the PREDICT pm-AMM on devnet, from the chain only:
// markets created, swaps, USDC-leg volume, the 2% swap fees, and the wallets that traded,
// with Sequitur's own bots counted apart from everyone else. Writes data/traction.json.
//   cd ../app && set -a && . ./.env.devnet.local && set +a && npx tsx ../video/scripts/traction.mts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Connection, PublicKey, type VersionedTransactionResponse } from "@solana/web3.js";
import bs58 from "bs58";
import { CLUSTER, RPC_URL } from "../../app/src/lib/config.ts";
import { fetchAllPairs } from "../../app/src/lib/sequitur.ts";
import { predictProgram } from "../../app/src/lib/predict.ts";

if (CLUSTER !== "devnet") throw new Error(`expected devnet, got ${CLUSTER}`);
const connection = new Connection(RPC_URL, "confirmed");
const PREDICT = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
const coder = predictProgram(connection).coder.instruction;
const FEE = 0.02;

// Sequitur's own wallets: deployer, keeper, resolver, faucet, and the local CLI wallet used in testing.
const BOTS = new Map([
  ["EaVMsvjjKQs7qT1uqv4K2vimnpA625XGRxtZg33BgNXd", "deployer"],
  ["DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ", "keeper"],
  ["CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz", "resolver"],
  ["FDMrRo7wzefbWL9mTW8aB37HR7kUttMUF5ynerf4kHP6", "faucet"],
  ["DTZF7WEKUw1oCrgbYvL5KGnPKfzeS6U8aE3fvSUDrtHD", "cli"],
]);

// Test wallets the team itself traded from (browser test wallets made while recording the demo
// or testing the live site). Listed so they are not counted as outside traders.
const TEAM_TEST = new Map<string, string>(Object.entries(JSON.parse(process.env.TEAM_TEST_JSON || "{}")));
for (const [k, v] of Object.entries((await import("../data/team-wallets.json", { with: { type: "json" } })).default.test as Record<string, string>)) TEAM_TEST.set(k, v);
const isTeam = (w: string) => BOTS.has(w) || TEAM_TEST.has(w);

const pairs = await fetchAllPairs(connection);
const markets = new Set<string>();
for (const p of pairs) for (const m of [p.marketA, p.marketBGivenA, p.marketBGivenNotA, p.marketB]) if (m) markets.add(m.toBase58());
console.log(`${pairs.length} pairs, ${markets.size} pm-AMM markets`);

async function allSigs(addr: string) {
  const out: string[] = [];
  let before: string | undefined;
  for (;;) {
    const page = await connection.getSignaturesForAddress(new PublicKey(addr), { before, limit: 1000 });
    out.push(...page.filter((s) => !s.err).map((s) => s.signature));
    if (page.length < 1000) return out;
    before = page[page.length - 1].signature;
  }
}

const sigs = new Set<string>();
for (const m of markets) for (const s of await allSigs(m)) sigs.add(s);
console.log(`${sigs.size} successful transactions touch those markets`);

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>) {
  const res: R[] = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]); } }));
  return res;
}
const txs = await pool([...sigs], 8, async (s) => {
  for (let t = 0; t < 4; t++) {
    try { return await connection.getTransaction(s, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }); }
    catch { await new Promise((r) => setTimeout(r, 800 * (t + 1))); }
  }
  return null;
});

interface Agg { swaps: number; buys: number; sells: number; volume: number; fees: number; wallets: Set<string>; txs: number }
const agg = (): Agg => ({ swaps: 0, buys: 0, sells: 0, volume: 0, fees: 0, wallets: new Set(), txs: 0 });
const bots = agg(), people = agg();
const perBot: Record<string, number> = {};
const personSwaps: Record<string, { swaps: number; first: number; last: number }> = {};
const teamTestSwaps: Record<string, number> = {};
let memoTagged = 0;
let marketsCreated = 0, first = Infinity, last = 0, liquidity = 0, deposits = 0;

function collateralDelta(tx: VersionedTransactionResponse, owner: string, mint: string) {
  const sum = (bals: typeof tx.meta.preTokenBalances) => (bals ?? []).filter((b) => b.owner === owner && b.mint === mint).reduce((n, b) => n + Number(b.uiTokenAmount.amount), 0);
  return (sum(tx.meta!.postTokenBalances) - sum(tx.meta!.preTokenBalances)) / 1e6;
}

for (const tx of txs) {
  if (!tx?.meta) continue;
  const keys = tx.transaction.message.getAccountKeys({ accountKeysFromLookups: tx.meta.loadedAddresses });
  const signer = keys.get(0)!.toBase58();
  const ixs = [
    ...tx.transaction.message.compiledInstructions.map((i) => ({ program: i.programIdIndex, accounts: i.accountKeyIndexes, data: Buffer.from(i.data) })),
    ...(tx.meta.innerInstructions ?? []).flatMap((g) => g.instructions.map((i) => ({ program: i.programIdIndex, accounts: i.accounts, data: Buffer.from(bs58.decode(i.data)) }))),
  ];
  let touched = false;
  for (const ix of ixs) {
    if (!keys.get(ix.program)?.equals(PREDICT)) continue;
    const d = coder.decode(ix.data);
    if (!d) continue;
    if (d.name === "initializeMarket" || d.name === "initialize_market") { marketsCreated++; continue; }
    if (d.name === "depositLiquidity" || d.name === "deposit_liquidity") {
      deposits++;
      liquidity += Number((d.data as { amount: { toString(): string } }).amount.toString()) / 1e6;
      continue;
    }
    if (d.name !== "swap") continue;
    const args = (d.data as { args?: unknown }).args ?? d.data;
    const dir = Object.keys((args as { direction: object }).direction)[0];
    const amountIn = Number((args as { amountIn: { toString(): string } }).amountIn.toString()) / 1e6;
    const memo = (tx.meta.logMessages ?? []).some((l) => l.includes("sequitur:"));
    if (memo) memoTagged++;
    const a = isTeam(signer) || memo ? bots : people;
    a.swaps++;
    touched = true;
    if (dir === "usdcToYes" || dir === "usdcToNo") { a.buys++; a.volume += amountIn; a.fees += amountIn * FEE; }
    else if (dir === "yesToUsdc" || dir === "noToUsdc") {
      // net collateral the signer received, grossed up for the 2% taken off the curve output
      const mints = new Set((tx.meta.postTokenBalances ?? []).filter((b) => b.owner === signer).map((b) => b.mint));
      let net = 0;
      for (const m of mints) net = Math.max(net, collateralDelta(tx, signer, m));
      const gross = net / (1 - FEE);
      a.sells++; a.volume += gross; a.fees += gross * FEE;
    }
    if (BOTS.has(signer)) perBot[BOTS.get(signer)!] = (perBot[BOTS.get(signer)!] ?? 0) + 1;
    else if (TEAM_TEST.has(signer)) teamTestSwaps[signer] = (teamTestSwaps[signer] ?? 0) + 1;
    else if (memo) perBot["memo-tagged"] = (perBot["memo-tagged"] ?? 0) + 1;
    else {
      const t = tx.blockTime ?? 0;
      const e = (personSwaps[signer] ??= { swaps: 0, first: t, last: t });
      e.swaps++; e.first = Math.min(e.first, t); e.last = Math.max(e.last, t);
    }
  }
  if (touched) {
    const memo = (tx.meta.logMessages ?? []).some((l) => l.includes("sequitur:"));
    const a = isTeam(signer) || memo ? bots : people;
    a.txs++;
    a.wallets.add(signer);
    if (tx.blockTime) { first = Math.min(first, tx.blockTime); last = Math.max(last, tx.blockTime); }
  }
}

const show = (a: Agg) => ({ swaps: a.swaps, buys: a.buys, sells: a.sells, txs: a.txs, wallets: a.wallets.size, volumeUsdc: +a.volume.toFixed(2), feesUsdc: +a.fees.toFixed(2) });
const out = {
  readAt: new Date().toISOString(),
  cluster: CLUSTER,
  note: "Devnet, test USDC. Volume is the USDC leg of each swap (collateral, incl. cA world tokens, which are 1:1 USDC). Fees are the pm-AMM's 2% on that leg.",
  pairs: pairs.length,
  markets: markets.size,
  marketsCreatedSeen: marketsCreated,
  liquidityDeposits: deposits,
  liquidityUsdc: +liquidity.toFixed(2),
  window: { first: new Date(first * 1000).toISOString(), last: new Date(last * 1000).toISOString() },
  total: show({ ...agg(), swaps: bots.swaps + people.swaps, buys: bots.buys + people.buys, sells: bots.sells + people.sells, txs: bots.txs + people.txs, volume: bots.volume + people.volume, fees: bots.fees + people.fees, wallets: new Set([...bots.wallets, ...people.wallets]) }),
  rules: "A swap is a PREDICT swap instruction on a market linked by a Sequitur pair. It is team activity if the signer is in data/team-wallets.json or the transaction carries a sequitur: memo; every other signer is an outside wallet.",
  memoTaggedSwaps: memoTagged,
  bots: { ...show(bots), byBot: perBot, teamTestSwaps },
  people: { ...show(people), perWallet: Object.fromEntries(Object.entries(personSwaps).map(([k, v]) => [k, { swaps: v.swaps, first: new Date(v.first * 1000).toISOString(), last: new Date(v.last * 1000).toISOString() }])) },
};
writeFileSync(join(import.meta.dirname, "../data/traction.json"), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
