// Wallet adapter for the Solflare mobile app, used inside the Telegram Mini App.
//
// Telegram's in-app browser has no wallet extension. This adapter connects and
// signs through Solflare's deeplinks instead: the server builds each link
// (/api/tg/solflare), the person taps "Open Solflare" (Telegram only opens
// links from a tap, hence the sheet in TelegramBridge), approves in Solflare,
// and Solflare sends them back through /tg/return.
//
// Telegram may reopen the Mini App with the answer (handled by /tg), or the
// page may still be open when they come back. For a sent transaction the
// adapter does not need the answer at all: it watches the chain for a
// transaction from this wallet with the blockhash it asked Solflare to sign.
import {
  BaseWalletAdapter,
  WalletConnectionError,
  WalletNotConnectedError,
  WalletReadyState,
  WalletSendTransactionError,
  type SendTransactionOptions,
  type WalletName,
} from "@solana/wallet-adapter-base";
import { PublicKey, Transaction, type Connection, type TransactionSignature, type VersionedTransaction } from "@solana/web3.js";
import {
  SOLFLARE_APP,
  clearConnection,
  clearPending,
  loadConnection,
  savePending,
  telegramBot,
  type SolflareConnection,
} from "./client";

export const SolflareAppName = SOLFLARE_APP as WalletName<typeof SOLFLARE_APP>;

/** Window events between the adapter and the "Open Solflare" sheet (TelegramBridge). */
export const SOLFLARE_OPEN = "sequitur:solflare-open";
export const SOLFLARE_CANCEL = "sequitur:solflare-cancel";
export const SOLFLARE_DONE = "sequitur:solflare-done";
export interface SolflareOpenDetail {
  kind: "connect" | "sign";
  url: string;
}

const SIGN_TIMEOUT_MS = 4 * 60_000;
const CONNECT_TIMEOUT_MS = 10 * 60_000;

async function relay(body: Record<string, unknown>): Promise<{ url: string; rid?: string }> {
  const res = await fetch("/api/tg/solflare", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, bot: telegramBot() }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Relay error ${res.status}`);
  return json;
}

const here = () => window.location.pathname + window.location.search;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Shows the sheet and resolves once `check` returns a value, rejects on Cancel
 * or after `timeoutMs`. The sheet closes either way.
 */
function waitFor<T>(detail: SolflareOpenDetail, check: () => Promise<T | null>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      window.removeEventListener(SOLFLARE_CANCEL, onCancel);
      window.dispatchEvent(new Event(SOLFLARE_DONE));
      fn();
    };
    const onCancel = () => finish(() => reject(new Error("Cancelled")));
    window.addEventListener(SOLFLARE_CANCEL, onCancel);
    window.dispatchEvent(new CustomEvent<SolflareOpenDetail>(SOLFLARE_OPEN, { detail }));
    const started = Date.now();
    (async () => {
      while (!done) {
        try {
          const v = await check();
          if (v !== null) return finish(() => resolve(v));
        } catch {
          // RPC hiccup: keep watching
        }
        if (Date.now() - started > timeoutMs) {
          return finish(() => reject(new Error("No answer from Solflare. If you rejected it there, nothing was sent.")));
        }
        await sleep(document.visibilityState === "visible" ? 2000 : 4000);
      }
    })();
  });
}

export class TelegramSolflareAdapter extends BaseWalletAdapter {
  name = SolflareAppName;
  url = "https://solflare.com";
  icon: string;
  readyState = WalletReadyState.Installed;
  supportedTransactionVersions = null;

  private _publicKey: PublicKey | null = null;
  private _connecting = false;

  constructor(icon: string) {
    super();
    this.icon = icon;
  }

  get publicKey() {
    return this._publicKey;
  }

  get connecting() {
    return this._connecting;
  }

  private restore(c: SolflareConnection | null) {
    if (!c) return false;
    this._publicKey = new PublicKey(c.wallet);
    this.emit("connect", this._publicKey);
    return true;
  }

  /** On page load: reuse a saved connection, never open Solflare unasked. */
  async autoConnect() {
    this.restore(loadConnection());
  }

  async connect() {
    if (this._publicKey || this._connecting) return;
    if (this.restore(loadConnection())) return;
    this._connecting = true;
    try {
      const { url } = await relay({ op: "connect" });
      savePending({ kind: "connect", path: here(), at: Date.now() });
      const c = await waitFor({ kind: "connect", url }, async () => loadConnection(), CONNECT_TIMEOUT_MS);
      clearPending();
      this.restore(c);
    } catch (e) {
      clearPending();
      const err = new WalletConnectionError((e as Error).message, e);
      this.emit("error", err);
      throw err;
    } finally {
      this._connecting = false;
    }
  }

  async disconnect() {
    clearConnection();
    this._publicKey = null;
    this.emit("disconnect");
  }

  async sendTransaction(
    transaction: Transaction | VersionedTransaction,
    connection: Connection,
    options: SendTransactionOptions = {}
  ): Promise<TransactionSignature> {
    const saved = loadConnection();
    const wallet = this._publicKey;
    if (!wallet || !saved) throw new WalletNotConnectedError();
    try {
      if (!(transaction instanceof Transaction)) throw new Error("Only legacy transactions are supported here");
      if (options.signers?.length) throw new Error("Extra signers are not supported here");
      transaction.feePayer ??= wallet;
      if (!transaction.recentBlockhash) {
        transaction.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
      }
      const blockhash = transaction.recentBlockhash;
      const tx = transaction.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");

      // Signatures already on chain for this wallet: anything new with our blockhash is the one.
      const seen = new Set(
        (await connection.getSignaturesForAddress(wallet, { limit: 10 }, "confirmed")).map((s) => s.signature)
      );
      const { url } = await relay({ op: "sign", rid: saved.rid, spk: saved.spk, session: saved.session, tx });
      savePending({ kind: "sign", path: here(), at: Date.now() });

      const signature = await waitFor(
        { kind: "sign", url },
        async () => {
          const recent = await connection.getSignaturesForAddress(wallet, { limit: 10 }, "confirmed");
          for (const s of recent) {
            if (seen.has(s.signature)) continue;
            seen.add(s.signature);
            const t = await connection.getTransaction(s.signature, {
              commitment: "confirmed",
              maxSupportedTransactionVersion: 0,
            });
            if (t?.transaction.message.recentBlockhash === blockhash) return s.signature;
          }
          return null;
        },
        SIGN_TIMEOUT_MS
      );
      clearPending();
      return signature;
    } catch (e) {
      clearPending();
      const err = new WalletSendTransactionError((e as Error).message, e);
      this.emit("error", err);
      throw err;
    }
  }
}
