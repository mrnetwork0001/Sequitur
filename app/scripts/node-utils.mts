// Node-side helpers for scripts: load keys and send TxSteps with a Keypair,
// using exactly the transaction assembly the browser uses.
import fs from "node:fs";
import path from "node:path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { confirmOrThrow, prepareTransaction, type TxStep } from "../src/lib/tx.ts";

export function loadKeypair(file: string) {
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
}

export function loadOrCreateKeypair(file: string) {
  if (fs.existsSync(file)) return loadKeypair(file);
  const kp = Keypair.generate();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return kp;
}

export async function sendStep(connection: Connection, signer: Keypair, step: TxStep, quiet = false) {
  const prepared = await prepareTransaction(connection, signer.publicKey, step.instructions);
  prepared.tx.sign(signer);
  const signature = await connection.sendRawTransaction(prepared.tx.serialize(), {
    skipPreflight: true,
  });
  await confirmOrThrow(connection, signature, prepared.blockhash, prepared.lastValidBlockHeight);
  if (!quiet) console.log(`  ✓ ${step.label}  (${prepared.units} CU)  ${signature.slice(0, 16)}…`);
  return signature;
}

export async function ensureSol(connection: Connection, who: PublicKey, minSol: number) {
  const bal = await connection.getBalance(who);
  if (bal >= minSol * LAMPORTS_PER_SOL) return;
  const sig = await connection.requestAirdrop(who, Math.ceil(minSol * 2 * LAMPORTS_PER_SOL));
  const bh = await connection.getLatestBlockhash();
  await connection.confirmTransaction({ signature: sig, ...bh }, "confirmed");
}

/** Mint local USDC (localnet only: the stand-in mint is controlled by a local key, which also pays). */
export async function mintUsdc(
  connection: Connection,
  mintAuthority: Keypair,
  mint: PublicKey,
  to: PublicKey,
  amountRaw: bigint
) {
  await ensureSol(connection, mintAuthority.publicKey, 1);
  const ata = getAssociatedTokenAddressSync(mint, to, true);
  await sendStep(
    connection,
    mintAuthority,
    {
      label: `Mint ${Number(amountRaw) / 1e6} USDC`,
      instructions: [
        createAssociatedTokenAccountIdempotentInstruction(mintAuthority.publicKey, ata, to, mint),
        createMintToInstruction(mint, ata, mintAuthority.publicKey, amountRaw),
      ],
    },
    true
  );
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
