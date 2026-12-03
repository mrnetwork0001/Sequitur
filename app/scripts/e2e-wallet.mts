// End-to-end test of the wallet path against a running app + validator.
// Runs the exact browser code (src/lib/sequitur-tx.ts) with a fresh keypair standing in
// for Phantom: faucet → signed IF→THEN + parlay (with slippage guard) → sandbox
// refund + win claims → guards. Usage (from repo root, app + validator running):
//   API=http://127.0.0.1:3000 RPC=http://127.0.0.1:8899 npm run test:e2e
import { Connection, Keypair, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import * as tx from "../src/lib/sequitur-tx.ts";
import * as math from "../src/lib/pm-amm-math.ts";

const API = process.env.API ?? "http://127.0.0.1:3000";
const conn = new Connection(process.env.RPC ?? "http://127.0.0.1:8899", "confirmed");
const w = Keypair.generate();
const W = w.publicKey.toBase58();
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "PASS" : "FAIL"}  ${m}`);
  if (!c) process.exitCode = 1;
};

async function post(path: string, body: unknown) {
  const r = await fetch(API + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`${path}: ${d.error}`);
  return d;
}
async function overview() {
  return (await fetch(`${API}/api/overview?wallet=${W}`)).json();
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function send(ixs: any[]) {
  const sig = await sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [w], {
    commitment: "confirmed",
  });
  const info = await conn.getTransaction(sig, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  return { sig, cus: info?.meta?.computeUnitsConsumed ?? 0 };
}

// 1. Faucet to the connected wallet
await post("/api/faucet", { amountUsdc: 5000, targetAddress: W });
let ov = await overview();
ok(ov.walletMode === "connected" && ov.traderAddress === W, "overview reports the connected wallet");
ok(
  Math.abs(ov.traderUsdc - 5000) < 1e-6 && ov.traderSol > 0,
  `faucet funded wallet: $${ov.traderUsdc}, ${ov.traderSol} SOL`
);

// 2. Wallet-signed IF->THEN with slippage guard from the app's own quote
const pair = ov.pairs[0];
const q = math.quoteConditionalTrade({
  mode: "if_then", stakeUsdc: 100, conditionYes: true, targetBYes: true,
  marketA: pair.marketA, marketBCond: pair.marketBGivenA,
});
const t1 = await send(
  await tx.buildTradeInstructions(conn, w.publicKey, {
    pairId: pair.pairId, mode: "if_then", amountUsdc: 100, conditionYes: true, targetBYes: true,
    minSharesOut: q.sharesOut * 0.97,
  })
);
ov = await overview();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const p1 = ov.pairs.find((p: any) => p.pairId === pair.pairId);
ok(Math.abs(p1.userBalances.aNo - 100) < 1e-6, `IF->THEN kept 100 A_NO refund tokens (${t1.cus} CUs)`);
const quoteErr = Math.abs(p1.userBalances.bGivenAYes - q.sharesOut) / q.sharesOut;
ok(
  quoteErr < 0.01,
  `B|A shares ${p1.userBalances.bGivenAYes.toFixed(4)} vs quote ${q.sharesOut.toFixed(4)} (${(quoteErr * 100).toFixed(3)}% off)`
);
ok(Math.abs(ov.traderUsdc - 4900) < 1e-6, `wallet USDC 5000 -> ${ov.traderUsdc}`);

// 3. Wallet-signed parlay with slippage guard
const qp = math.quoteConditionalTrade({
  mode: "parlay", stakeUsdc: 50, conditionYes: false, targetBYes: true,
  marketA: p1.marketA, marketBCond: p1.marketBGivenNotA,
});
const t2 = await send(
  await tx.buildTradeInstructions(conn, w.publicKey, {
    pairId: pair.pairId, mode: "parlay", amountUsdc: 50, conditionYes: false, targetBYes: true,
    minSharesOut: qp.sharesOut * 0.97,
  })
);
ov = await overview();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const p2 = ov.pairs.find((p: any) => p.pairId === pair.pairId);
const perr = Math.abs(p2.userBalances.bGivenNotAYes - qp.sharesOut) / qp.sharesOut;
ok(
  perr < 0.03,
  `parlay B|notA shares ${p2.userBalances.bGivenNotAYes.toFixed(4)} vs quote ${qp.sharesOut.toFixed(4)} (${(perr * 100).toFixed(3)}% off, ${t2.cus} CUs)`
);

// 4. Slippage guard actually reverts an impossible floor
try {
  await send(
    await tx.buildTradeInstructions(conn, w.publicKey, {
      pairId: pair.pairId, mode: "if_then", amountUsdc: 10, conditionYes: true, targetBYes: true,
      minSharesOut: 1e6,
    })
  );
  ok(false, "slippage guard should revert");
} catch (e) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const err = e as any;
  ok(/Slippage|0x/.test(String(err?.message ?? err) + (err?.logs ?? []).join()), "slippage guard reverts an unreachable minSharesOut");
}

// 5. Claims are empty on an unresolved pair
ok((await tx.buildClaimActions(conn, w.publicKey, pair.pairId)).length === 0, "no claims on unresolved pair");

// 6. Sandbox flows, wallet-signed trade + claim
for (const scenario of ["auto_refund", "win_both"] as const) {
  const s = await post("/api/sandbox", { action: "setup", wallet: W });
  const before = await tx.getPairUsdcBalance(conn, w.publicKey, s.pairId);
  await send(
    await tx.buildTradeInstructions(conn, w.publicKey, {
      pairId: s.pairId, mode: "if_then", amountUsdc: 100, conditionYes: true, targetBYes: true,
    })
  );
  const t0 = Date.now();
  const r = await post("/api/sandbox", { action: "resolve", pairId: s.pairId, scenario });
  const actions = await tx.buildClaimActions(conn, w.publicKey, s.pairId);
  const want = scenario === "auto_refund" ? "refund" : "conditional_win";
  ok(
    actions.length === 1 && actions[0].kind === want,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    `${scenario}: claim action = ${actions.map((a: any) => a.kind)}; resolved after ${((Date.now() - t0) / 1000).toFixed(0)}s wait (${r.signatures.length} sigs)`
  );
  await send(actions[0].instructions);
  const after = await tx.getPairUsdcBalance(conn, w.publicKey, s.pairId);
  const returned = after - (before - 100);
  if (scenario === "auto_refund") ok(Math.abs(returned - 100) < 1e-6, `refund returned exactly $${returned.toFixed(6)} of $100`);
  else ok(returned > 100, `win paid $${returned.toFixed(2)} on $100`);
  ok((await tx.buildClaimActions(conn, w.publicKey, s.pairId)).length === 0, `${scenario}: nothing left to claim afterwards`);
}

// 7. Guard: resolving a seeded (non-sandbox) pair is refused
try {
  await post("/api/sandbox", { action: "resolve", pairId: pair.pairId, scenario: "auto_refund" });
  ok(false, "seeded pair must not be force-resolvable");
} catch (e) {
  ok(/not a sandbox pair/.test((e as Error).message), "seeded pair cannot be force-resolved");
}

// 8. Demo-wallet path still works through /api/trade
const d = await post("/api/trade", {
  pairId: pair.pairId, mode: "if_then", amountUsdc: 25, conditionYes: true, targetBYes: false,
});
ok(typeof d.signature === "string" && d.computeUnits > 0, `demo-wallet /api/trade ok (${d.computeUnits} CUs)`);
