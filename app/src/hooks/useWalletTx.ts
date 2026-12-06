"use client";

import { useCallback, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useActivity, useMarketData } from "../components/Providers";
import { confirmOrThrow, prepareTransaction, TxError, type TxStep } from "../lib/tx";

export function describeTxError(err: unknown): string {
  if (err instanceof TxError) return err.message;
  const e = err as { name?: string; message?: string } | null;
  if (!e) return "Transaction failed";
  if (e.name === "WalletSignTransactionError" || e.name === "WalletSendTransactionError" || /reject/i.test(e.message ?? "")) {
    return /reject/i.test(e.message ?? "") ? "Rejected in wallet" : e.message || "Wallet could not send the transaction";
  }
  return e.message || "Transaction failed";
}

/**
 * Sign and send one or more steps with the connected wallet, in order.
 * Each step is simulated first (decoded program errors, fitted compute budget).
 */
export function useWalletTx() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const activity = useActivity();
  const { bump } = useMarketData();
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (
      steps: TxStep[] | (() => Promise<TxStep[]>),
      opts: { title: string; onStepDone?: (index: number, signature: string) => void; card?: number }
    ): Promise<string[] | null> => {
      if (!publicKey) throw new Error("Connect a wallet first");
      setBusy(true);
      const id = activity.push({ state: "pending", title: opts.title, detail: "Preparing…", phase: "prepare", step: 0, steps: [opts.title] });
      const signatures: string[] = [];
      try {
        const list = typeof steps === "function" ? await steps() : steps;
        activity.update(id, { steps: list.map((s) => s.label) });
        for (let i = 0; i < list.length; i++) {
          const step = list[i];
          const counter = list.length > 1 ? ` (${i + 1}/${list.length})` : "";
          activity.update(id, { detail: `${step.label}${counter}: preparing`, step: i, phase: "prepare" });
          const prepared = await prepareTransaction(connection, publicKey, step.instructions);
          activity.update(id, { detail: `${step.label}${counter}: approve in wallet`, phase: "approve" });
          const signature = await sendTransaction(prepared.tx, connection, { skipPreflight: true });
          activity.update(id, { detail: `${step.label}${counter}: confirming`, signature, phase: "confirm" });
          await confirmOrThrow(connection, signature, prepared.blockhash, prepared.lastValidBlockHeight);
          signatures.push(signature);
          opts.onStepDone?.(i, signature);
        }
        activity.update(id, {
          state: "success",
          detail: list.length > 1 ? `${list.length} transactions confirmed` : "Confirmed",
          signature: signatures.at(-1),
          step: list.length,
          card: opts.card,
        });
        return signatures;
      } catch (err) {
        activity.update(id, { state: "error", detail: describeTxError(err) });
        return null;
      } finally {
        setBusy(false);
        bump();
      }
    },
    [activity, bump, connection, publicKey, sendTransaction]
  );

  return { publicKey, connection, run, busy };
}
