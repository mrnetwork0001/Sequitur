// Transaction assembly shared by the browser wallet hook and node scripts:
// simulate once to size the compute budget, add the priority fee, and turn
// program errors into readable messages.
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { PREDICT_PROGRAM_ID, PRIORITY_FEE_MICROLAMPORTS, SEQUITUR_PROGRAM_ID } from "./config";
import { PREDICT_ERRORS } from "./predict";
import { SEQUITUR_ERRORS } from "./sequitur";

const MAX_CU = 1_400_000;

export class TxError extends Error {
  logs?: string[];
  constructor(message: string, logs?: string[]) {
    super(message);
    this.name = "TxError";
    this.logs = logs;
  }
}

const SPL_TOKEN_ERRORS: Record<number, string> = {
  1: "Insufficient token balance",
  4: "Token account owner mismatch",
  17: "Token account is frozen",
};

/** Best-effort human message for a failed simulation or transaction. */
export function explainFailure(err: unknown, logs?: string[] | null): string {
  const lines = logs ?? [];
  for (const line of lines) {
    const anchor = line.match(/Error Message: (.+?)\.?$/);
    if (anchor) return anchor[1];
  }
  for (const line of lines) {
    const m = line.match(/Program (\w+) failed: custom program error: 0x([0-9a-f]+)/i);
    if (!m) continue;
    const code = parseInt(m[2], 16);
    if (m[1] === PREDICT_PROGRAM_ID.toBase58() && PREDICT_ERRORS[code]) return PREDICT_ERRORS[code];
    if (m[1] === SEQUITUR_PROGRAM_ID.toBase58() && SEQUITUR_ERRORS[code]) return SEQUITUR_ERRORS[code];
    if (SPL_TOKEN_ERRORS[code]) return SPL_TOKEN_ERRORS[code];
    return `Program error ${code}`;
  }
  if (lines.some((l) => l.includes("insufficient lamports") || l.includes("insufficient funds"))) {
    return "Not enough SOL to pay fees and rent";
  }
  const text = typeof err === "string" ? err : JSON.stringify(err);
  // A wallet with no SOL at all fails simulation as AccountNotFound or InvalidAccountForFee.
  if (text?.includes("AccountNotFound") || text?.includes("InvalidAccountForFee")) {
    return "This wallet has no SOL for network fees. Use Get test USDC to top it up, then try again.";
  }
  return `Transaction failed: ${text}`;
}

export interface PreparedTx {
  tx: Transaction;
  blockhash: string;
  lastValidBlockHeight: number;
  units: number;
}

/**
 * Simulate `instructions` (compute-budget free) and return a transaction with
 * a fitted CU limit and the configured priority fee. Throws TxError with
 * decoded program logs when simulation fails.
 */
export async function prepareTransaction(
  connection: Connection,
  payer: PublicKey,
  instructions: TransactionInstruction[]
): Promise<PreparedTx> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const probe = new Transaction({ feePayer: payer, blockhash, lastValidBlockHeight });
  probe.add(ComputeBudgetProgram.setComputeUnitLimit({ units: MAX_CU }), ...instructions);
  const sim = await connection.simulateTransaction(probe);
  if (sim.value.err) {
    throw new TxError(explainFailure(sim.value.err, sim.value.logs), sim.value.logs ?? undefined);
  }
  const used = sim.value.unitsConsumed ?? MAX_CU;
  // PREDICT swap cost varies with time-to-expiry and pool state between
  // simulation and execution, so leave generous headroom.
  const units = Math.min(MAX_CU, Math.ceil(used * 1.5) + 50_000);

  const tx = new Transaction({ feePayer: payer, blockhash, lastValidBlockHeight });
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units }));
  if (PRIORITY_FEE_MICROLAMPORTS > 0) {
    tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: PRIORITY_FEE_MICROLAMPORTS }));
  }
  tx.add(...instructions);
  return { tx, blockhash, lastValidBlockHeight, units: used };
}

/** Wait for confirmation and surface on-chain failures as TxError. */
export async function confirmOrThrow(
  connection: Connection,
  signature: string,
  blockhash: string,
  lastValidBlockHeight: number
) {
  const conf = await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed"
  );
  if (conf.value.err) {
    const info = await connection.getTransaction(signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    const logs = info?.meta?.logMessages ?? undefined;
    throw new TxError(explainFailure(conf.value.err, logs), logs);
  }
}

/** A labelled group of instructions sent as one transaction. */
export interface TxStep {
  label: string;
  instructions: TransactionInstruction[];
}
