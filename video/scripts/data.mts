// Reads every figure the film shows from Solana devnet and the live site, into data/onchain.json.
// Run from app/ so the app's libraries and devnet settings resolve:
//   cd ../app && set -a && . ./.env.devnet.local && set +a && npx tsx ../video/scripts/data.mts
// Pair #5's transaction signatures are the ones recorded in the README's "A real run" section;
// the script re-reads pair #5 itself from chain to confirm it settled the way the film says.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Connection, PublicKey } from "@solana/web3.js";
import { CLUSTER, RPC_URL } from "../../app/src/lib/config.ts";
import { loadPairViews, type PairView } from "../../app/src/lib/pairs.ts";
import { isRoundPair } from "../../app/src/lib/rounds.ts";

const SITE = process.env.SITE || "https://onsequitur.vercel.app";
if (CLUSTER !== "devnet") throw new Error(`expected devnet, got ${CLUSTER}`);
const connection = new Connection(RPC_URL, "confirmed");
const views = await loadPairViews(connection);
const U = 1e6;
const RESOLVER = new PublicKey(process.env.NEXT_PUBLIC_RESOLVER_ADDRESS || "CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz");

const brief = (v: PairView) => ({
  id: v.pair.pairId,
  a: v.pair.eventATitle,
  b: v.pair.eventBTitle,
  category: v.pair.category,
  status: v.status,
  pA: v.prices.pA,
  pBA: v.prices.pBGivenA,
  pBNA: v.prices.pBGivenNotA,
  pB: v.prices.pB,
  lift: v.causality?.lift ?? null,
  implied: v.causality?.impliedPB ?? null,
  escrowedUsdc: Number(v.escrowed) / U,
  depthUsdc: v.depth / U,
  endA: v.a.endTs,
  aResolved: v.a.resolved,
  aWon: v.a.winningSide,
});

const byId = new Map(views.map((v) => [v.pair.pairId, v]));
const p5 = byId.get(5);
if (!p5 || p5.status !== "a_yes") throw new Error(`pair 5 should have A resolved YES, got ${p5?.status}`);
const rounds = views.filter((v) => isRoundPair(v.pair, RESOLVER));
// The open pair with the largest lift, for the "two worlds" figure.
const open = views.filter((v) => v.status === "open" && v.causality && !isRoundPair(v.pair, RESOLVER)).sort((x, y) => Math.abs(y.causality!.lift) - Math.abs(x.causality!.lift));
const live = await (await fetch(`${SITE}/api/rounds`)).json();

const out = {
  readAt: new Date().toISOString(),
  cluster: CLUSTER,
  site: SITE,
  programId: "7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp",
  predictId: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
  totals: {
    pairs: views.length,
    rounds: rounds.length,
    roundsSettled: rounds.filter((v) => v.a.resolved).length,
    settled: views.filter((v) => v.a.resolved).length,
    escrowedUsdc: views.reduce((n, v) => n + Number(v.escrowed) / U, 0),
  },
  pair5: {
    ...brief(p5),
    // From the README (read back from devnet on 2026-12-06):
    keeperGapBefore: 33.28,
    keeperGapMid: 21.03,
    keeperGapAfter: 0,
    keeperTx: ["XBiCSfYtcF3NYH3WwA4hN2APGrBkaVXeJ3cQQf2Fdta5ZPU459nhd9m1LRkbVp2NiUQuZ6Da3B8p6wAJTteKy1n", "5UiwaoiJhQ5rjK4ZHY6CtSJYc22Zq9xA3zpE1HV7abn3ZhCyoDppMvEnvJybPwxQRXANYm5WyUTWU2aPPagneS6i"],
    resolveATx: "2n51M2wfuDFqRjo1fdzqPH2wXK8BrNksWeqY9yQBDei95UThfXijVao1D44CLqXPwBNUsgAL4CuTz1jNfr1euLtV",
    pythSol: 56.535919,
    pythBtc: 42983.915663,
    created: "2026-12-05T23:36:57Z",
    settledA: "2026-12-05T23:57:08Z",
    settledB: "2026-12-06T00:01:37Z",
  },
  feature: open[0] ? brief(open[0]) : null,
  live: live.live ?? null,
  recent: (live.recent ?? []).slice(0, 5),
};
writeFileSync(join(import.meta.dirname, "../data/onchain.json"), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ totals: out.totals, pair5: { id: out.pair5.id, status: out.pair5.status, a: out.pair5.a, b: out.pair5.b }, feature: out.feature && { id: out.feature.id, a: out.feature.a, b: out.feature.b, pA: out.feature.pA, pBA: out.feature.pBA, pBNA: out.feature.pBNA, lift: out.feature.lift }, live: out.live && { id: out.live.pairId, a: out.live.a.title, b: out.live.b.title } }, null, 1));
