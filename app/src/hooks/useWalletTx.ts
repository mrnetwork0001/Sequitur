"use client";

import { useCallback } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { TransactionInstruction } from "@solana/web3.js";
import { toTransaction } from "../lib/sequitur-tx";

/** Turn wallet / RPC errors into one readable line, keeping program logs when present. */
export function describeTxError(err: unknown): string {
  if (!err || typeof err !== "object") return String(err);
  const e = err as { message?: string; logs?: string[]; name?: string };
  const logHint = Array.isArray(e.logs)
    ? e.logs.find((l) => l.includes("Error Message:") || l.includes("failed:"))
    : undefined;
  if (e.name === "WalletSignTransactionError" || /rejected/i.test(e.message ?? "")) {
    return "Transaction was rejected in the wallet.";
  }
  return logHint ? `${e.message ?? "Transaction failed"} (${logHint})` : e.message ?? "Transaction failed";
}

/** Sign + send instructions with the connected browser wallet and wait for confirmation. */
export function useWalletTx() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, connected } = useWallet();

  const send = useCallback(
    async (instructions: TransactionInstruction[]) => {
      if (!publicKey) throw new Error("Connect a wallet first");
      const { tx, blockhash, lastValidBlockHeight } = await toTransaction(
        connection,
        publicKey,
        instructions
      );
      // Simulate first so program errors surface with logs instead of a vague wallet error.
      const sim = await connection.simulateTransaction(tx);
      if (sim.value.err) {
        const err = new Error(`Simulation failed: ${JSON.stringify(sim.value.err)}`) as Error & {
          logs?: string[];
        };
        err.logs = sim.value.logs ?? undefined;
        throw err;
      }
      const signature = await sendTransaction(tx, connection, { skipPreflight: true });
      const conf = await connection.confirmTransaction(
        { signature, blockhash, lastValidBlockHeight },
        "confirmed"
      );
      if (conf.value.err) {
        throw new Error(`Transaction failed on-chain: ${JSON.stringify(conf.value.err)}`);
      }
      const info = await connection.getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      return { signature, computeUnits: info?.meta?.computeUnitsConsumed ?? 0 };
    },
    [connection, publicKey, sendTransaction]
  );

  return { connection, publicKey, connected, send };
}
