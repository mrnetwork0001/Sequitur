// Browser-only helpers for running Sequitur as a Telegram Mini App: the
// Telegram SDK, whether this tab is inside Telegram, the saved Solflare
// connection, and the start-parameter tokens Telegram hands the Mini App.
import bs58 from "bs58";

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { start_param?: string };
  platform: string;
  ready(): void;
  expand(): void;
  openLink(url: string, options?: { try_instant_view?: boolean }): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  isVersionAtLeast?(version: string): boolean;
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const SDK_URL = "https://telegram.org/js/telegram-web-app.js";
/** sessionStorage: the bot's username, set when this tab was opened as a Mini App. */
const TG_FLAG = "sequitur:tg";
const BOT_KEY = "sequitur:tg-bot";
const CONN_KEY = "sequitur:solflare";
const PENDING_KEY = "sequitur:solflare-pending";
const RESULT_KEY = "sequitur:tg-result";

/** The wallet-adapter name of the Solflare mobile-app adapter. */
export const SOLFLARE_APP = "Solflare app";

const browser = () => typeof window !== "undefined";

export function telegramBot(): string | null {
  return browser() ? sessionStorage.getItem(TG_FLAG) : null;
}

/** True in a tab opened as the Telegram Mini App (set by /tg). */
export function inTelegram(): boolean {
  return telegramBot() !== null;
}

export function markTelegram(bot: string) {
  sessionStorage.setItem(TG_FLAG, bot);
  localStorage.setItem(BOT_KEY, bot);
}

export function rememberedBot(): string | null {
  return browser() ? localStorage.getItem(BOT_KEY) : null;
}

let sdk: Promise<TelegramWebApp | null> | null = null;
/** Loads telegram-web-app.js once; resolves null outside Telegram or if it fails to load. */
export function loadTelegramSdk(): Promise<TelegramWebApp | null> {
  if (!browser()) return Promise.resolve(null);
  if (window.Telegram?.WebApp) return Promise.resolve(window.Telegram.WebApp);
  sdk ??= new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = SDK_URL;
    s.async = true;
    const done = () => resolve(window.Telegram?.WebApp ?? null);
    s.onload = done;
    s.onerror = () => resolve(null);
    setTimeout(done, 4000);
    document.head.appendChild(s);
  });
  return sdk;
}

/** Opens a link outside Telegram (Solflare's universal links). Call from a tap. */
export function openExternal(url: string) {
  const w = window.Telegram?.WebApp;
  if (w?.openLink && w.initData) w.openLink(url);
  else window.location.href = url;
}

/** Solflare's browse deeplink: opens `url` inside the Solflare app's own browser. */
export function solflareBrowseLink(url: string) {
  return `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(window.location.origin)}`;
}

// ---------------------------------------------------------------- saved state

export interface SolflareConnection {
  /** Request id the connection was made under: the server derives this app's key from it. */
  rid: string;
  /** Solflare's x25519 public key for this connection (base58). */
  spk: string;
  /** The wallet address (base58). */
  wallet: string;
  /** Solflare's session token (base58). Sessions do not expire. */
  session: string;
}

export interface PendingRequest {
  kind: "connect" | "sign";
  /** Page to return to when Telegram reopens the Mini App. */
  path: string;
  at: number;
}

export type TgResult = { kind: "sent"; signature: string } | { kind: "error"; code: string };

function read<T>(storage: Storage, key: string): T | null {
  try {
    const v = storage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

export const loadConnection = () => (browser() ? read<SolflareConnection>(localStorage, CONN_KEY) : null);
export const saveConnection = (c: SolflareConnection) => localStorage.setItem(CONN_KEY, JSON.stringify(c));
export const clearConnection = () => localStorage.removeItem(CONN_KEY);

export const loadPending = () => (browser() ? read<PendingRequest>(localStorage, PENDING_KEY) : null);
export const savePending = (p: PendingRequest) => localStorage.setItem(PENDING_KEY, JSON.stringify(p));
export const clearPending = () => localStorage.removeItem(PENDING_KEY);

export const setResult = (r: TgResult) => sessionStorage.setItem(RESULT_KEY, JSON.stringify(r));
export function takeResult(): TgResult | null {
  if (!browser()) return null;
  const r = read<TgResult>(sessionStorage, RESULT_KEY);
  sessionStorage.removeItem(RESULT_KEY);
  return r;
}

// ---------------------------------------------------------------- start tokens

export type StartAction =
  | { kind: "connected"; connection: SolflareConnection }
  | { kind: "sent"; signature: string }
  | { kind: "error"; code: string }
  | { kind: "open"; path: string };

function fromB64url(s: string) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
const toB64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/**
 * What a start parameter asks for. Tokens from /tg/return carry Solflare's
 * answer (c, s, e); the bot's buttons open a page (m<pair>[-world-side-cents], r, p).
 */
export function decodeStart(token: string): StartAction | null {
  try {
    if (token.startsWith("c")) {
      const b = fromB64url(token.slice(1));
      if (b.length < 77) return null;
      return {
        kind: "connected",
        connection: {
          rid: toB64url(b.subarray(0, 12)),
          spk: bs58.encode(b.subarray(12, 44)),
          wallet: bs58.encode(b.subarray(44, 76)),
          session: bs58.encode(b.subarray(76)),
        },
      };
    }
    if (token.startsWith("s")) return { kind: "sent", signature: bs58.encode(fromB64url(token.slice(1))) };
    if (token.startsWith("e")) return { kind: "error", code: token.slice(1) };
  } catch {
    return null;
  }
  const m = /^m(\d{1,9})(?:-(y|n)-(y|n)-(\d{1,9}))?$/.exec(token);
  if (m) {
    const [, id, world, side, cents] = m;
    const q = world
      ? `?${new URLSearchParams({ world: world === "y" ? "yes" : "no", side: side === "y" ? "yes" : "no", amount: String(Number(cents) / 100) })}`
      : "";
    return { kind: "open", path: `/markets/${id}${q}` };
  }
  if (token === "p") return { kind: "open", path: "/portfolio" };
  if (token === "r" || token === "m") return { kind: "open", path: "/markets" };
  return null;
}
