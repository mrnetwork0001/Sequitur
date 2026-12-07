// Test-funds faucet. Never available on mainnet.
//   localnet: airdrops SOL and mints the local USDC stand-in (key in SEQUITUR_KEYS_DIR)
//   devnet:   airdrops SOL and forwards to PREDICT's devnet USDC faucet
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { SystemProgram } from "@solana/web3.js";
import { CLUSTER, RPC_URL, USDC_MINT } from "../../../lib/config";
import { loadServerKey } from "../../../lib/server-keys";

export const dynamic = "force-dynamic";

const LOCAL_USDC = 5_000;
const PREDICT_FAUCET = "https://pm-amm-devnet.vercel.app/api/faucet";

function keysDir() {
  return process.env.SEQUITUR_KEYS_DIR
    ? path.resolve(/*turbopackIgnore: true*/ process.env.SEQUITUR_KEYS_DIR)
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), "..", ".localnet-keys");
}

async function airdrop(connection: Connection, to: PublicKey, sol: number) {
  try {
    if ((await connection.getBalance(to)) >= sol * LAMPORTS_PER_SOL) return "already funded";
    const sig = await connection.requestAirdrop(to, sol * LAMPORTS_PER_SOL);
    const bh = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig, ...bh }, "confirmed");
    return `${sol} SOL`;
  } catch {
    return null;
  }
}

/** Devnet airdrops are unreliable; top up from the deployment's own faucet wallet instead. */
// Enough for the token accounts and fees of several trades (each new token account is ~0.002 SOL).
const GAS_SOL = 0.02;
async function gas(connection: Connection, to: PublicKey) {
  const faucet = loadServerKey("faucet");
  if (!faucet) return null;
  try {
    if ((await connection.getBalance(to)) >= 0.01 * LAMPORTS_PER_SOL) return "already funded";
    const tx = new Transaction().add(SystemProgram.transfer({ fromPubkey: faucet.publicKey, toPubkey: to, lamports: GAS_SOL * LAMPORTS_PER_SOL }));
    await sendAndConfirmTransaction(connection, tx, [faucet], { commitment: "confirmed" });
    return `${GAS_SOL} SOL`;
  } catch {
    return null;
  }
}

/**
 * When PREDICT's devnet faucet is capped or down, pay test USDC from this deployment's own
 * faucet wallet instead, if it holds a reserve. Same mint, so the app can't tell the difference.
 */
const RESERVE_USDC = 20;
async function reserveUsdc(connection: Connection, to: PublicKey) {
  const faucet = loadServerKey("faucet");
  if (!faucet) return null;
  try {
    const from = getAssociatedTokenAddressSync(USDC_MINT, faucet.publicKey, true);
    const bal = await connection.getTokenAccountBalance(from).catch(() => null);
    if (!bal || Number(bal.value.amount) < RESERVE_USDC * 1_000_000) return null;
    const ata = getAssociatedTokenAddressSync(USDC_MINT, to, true);
    const tx = new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(faucet.publicKey, ata, to, USDC_MINT),
      createTransferInstruction(from, ata, faucet.publicKey, BigInt(RESERVE_USDC * 1_000_000))
    );
    const signature = await sendAndConfirmTransaction(connection, tx, [faucet], { commitment: "confirmed" });
    return { usdc: RESERVE_USDC, signature };
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  if (CLUSTER === "mainnet") {
    return NextResponse.json({ error: "No faucet on mainnet" }, { status: 404 });
  }
  let wallet: PublicKey;
  try {
    const body = await req.json();
    wallet = new PublicKey(String(body.wallet));
  } catch {
    return NextResponse.json({ error: "Pass a valid wallet address" }, { status: 400 });
  }
  const connection = new Connection(process.env.SOLANA_RPC_URL || RPC_URL, "confirmed");

  if (CLUSTER === "localnet") {
    const sol = await airdrop(connection, wallet, 2);
    const keyFile = path.join(keysDir(), "usdc-mint-authority.json");
    if (!fs.existsSync(keyFile)) {
      return NextResponse.json({ error: "USDC mint authority key not found: start the validator with scripts/localnet.sh" }, { status: 500 });
    }
    const authority = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keyFile, "utf8"))));
    await airdrop(connection, authority.publicKey, 1);
    const ata = getAssociatedTokenAddressSync(USDC_MINT, wallet, true);
    const tx = new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, ata, wallet, USDC_MINT),
      createMintToInstruction(USDC_MINT, ata, authority.publicKey, BigInt(LOCAL_USDC * 1_000_000))
    );
    try {
      const signature = await sendAndConfirmTransaction(connection, tx, [authority], { commitment: "confirmed" });
      return NextResponse.json({ ok: true, usdc: LOCAL_USDC, airdrop: sol, signature });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 500 });
    }
  }

  // devnet
  const sol = (await airdrop(connection, wallet, 1)) ?? (await gas(connection, wallet));
  const res = await fetch(PREDICT_FAUCET, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet: wallet.toBase58() }),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok) {
    const backup = await reserveUsdc(connection, wallet);
    if (backup) return NextResponse.json({ ok: true, usdc: backup.usdc, airdrop: sol, signature: backup.signature, source: "reserve" });
    const reason = (data as { error?: string }).error ?? "PREDICT faucet unavailable";
    return NextResponse.json(
      { error: res?.status === 429 ? `${reason}. The PREDICT devnet faucet allows one request per wallet per hour.` : reason, airdrop: sol },
      { status: res?.status ?? 502 }
    );
  }
  const d = data as { amount?: number; signature?: string };
  return NextResponse.json({ ok: true, usdc: d.amount ?? 0, airdrop: sol, signature: d.signature });
}
