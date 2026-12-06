// A test wallet for localnet and devnet: a keypair saved in this browser's
// localStorage, so it survives refreshes and disconnects (the stock burner
// adapter makes a new key on every connect and loses it on reload).
// Never offered on mainnet: anything that can read this origin's storage can
// read the key.
import {
  BaseSignerWalletAdapter,
  WalletNotConnectedError,
  WalletReadyState,
  isVersionedTransaction,
  type SupportedTransactionVersions,
  type TransactionOrVersionedTransaction,
  type WalletName,
} from "@solana/wallet-adapter-base";
import { Keypair, type PublicKey } from "@solana/web3.js";
import { CLUSTER } from "./config";

export const TestWalletName = "Test wallet" as WalletName<"Test wallet">;
const STORAGE_KEY = `sequitur:test-wallet:${CLUSTER}`;

const ICON =
  "data:image/svg+xml;base64," +
  (typeof btoa === "function"
    ? btoa(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#111"/><path d="M6 16h8l4-6h8M14 16l4 6h8" stroke="#e8e4da" stroke-width="2" fill="none"/></svg>'
      )
    : "");

function loadOrCreate(): Keypair {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved)));
  } catch {
    /* fall through to a new key */
  }
  const kp = Keypair.generate();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(kp.secretKey)));
  } catch {
    /* private mode: the key lives for this page only */
  }
  return kp;
}

/** True when this browser already holds a test wallet key. */
export function hasSavedTestWallet() {
  try {
    return !!localStorage.getItem(STORAGE_KEY);
  } catch {
    return false;
  }
}

export class TestWalletAdapter extends BaseSignerWalletAdapter<"Test wallet"> {
  name = TestWalletName;
  url = "https://solana.com/docs/intro/wallets";
  icon = ICON;
  supportedTransactionVersions: SupportedTransactionVersions = new Set(["legacy", 0] as const);
  private keypair: Keypair | null = null;

  get connecting() {
    return false;
  }
  get publicKey(): PublicKey | null {
    return this.keypair?.publicKey ?? null;
  }
  get readyState() {
    return typeof window === "undefined" ? WalletReadyState.Unsupported : WalletReadyState.Loadable;
  }

  async connect() {
    this.keypair = loadOrCreate();
    this.emit("connect", this.keypair.publicKey);
  }

  async disconnect() {
    // The key stays saved: reconnecting brings the same wallet and funds back.
    this.keypair = null;
    this.emit("disconnect");
  }

  async signTransaction<T extends TransactionOrVersionedTransaction<this["supportedTransactionVersions"]>>(tx: T): Promise<T> {
    if (!this.keypair) throw new WalletNotConnectedError();
    if (isVersionedTransaction(tx)) tx.sign([this.keypair]);
    else tx.partialSign(this.keypair);
    return tx;
  }
}
