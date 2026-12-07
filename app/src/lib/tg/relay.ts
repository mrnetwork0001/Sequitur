// Server-only: the Solflare deeplink relay for the Telegram Mini App.
//
// Inside Telegram there is no wallet extension, so the Mini App talks to the
// Solflare mobile app through Solflare's documented deeplinks
// (https://docs.solflare.com/solflare/technical/deeplinks). Solflare answers by
// opening a redirect link in the phone's browser, outside Telegram, encrypted
// to a key the app chose. This module:
//   - derives that key per request from a server secret and a random request id,
//     so the server can decrypt the answer later without storing anything;
//   - builds the connect and signAndSendTransaction links;
//   - decrypts Solflare's answer at /tg/return and packs the result into a short
//     token that goes back into Telegram as the Mini App's start parameter.
// Encryption follows Solflare's sample app: x25519 (nacl.box.keyPair),
// nacl.box.before for the shared secret, nacl.box.after with a 24-byte nonce,
// everything base58.
import { createHmac, createHash, randomBytes } from "node:crypto";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { CLUSTER } from "../config";
import { loadServerKey } from "../server-keys";

const SOLFLARE_UL = "https://solflare.com/ul/v1";
const RID_BYTES = 12;
const BOT_RE = /^[A-Za-z0-9_]{5,32}$/;

let secretCache: Buffer | null | undefined;
/**
 * Key material for the relay: TG_RELAY_SECRET if set, else derived (one-way)
 * from a server key the deployment already holds.
 */
function relaySecret(): Buffer | null {
  if (secretCache !== undefined) return secretCache;
  const env = process.env.TG_RELAY_SECRET;
  if (env) return (secretCache = createHash("sha256").update(env).digest());
  const key = loadServerKey("resolver") ?? loadServerKey("faucet");
  secretCache = key
    ? createHmac("sha256", Buffer.from(key.secretKey)).update("sequitur-tg-relay-v1").digest()
    : null;
  return secretCache;
}

export function relayAvailable() {
  return relaySecret() !== null;
}

const b64url = (b: Uint8Array) => Buffer.from(b).toString("base64url");
const fromB64url = (s: string) => new Uint8Array(Buffer.from(s, "base64url"));

/** The x25519 keypair this app uses for one request id. */
function dappKeys(rid: string) {
  const secret = relaySecret();
  if (!secret) throw new Error("Telegram signing is not set up on this server");
  const seed = createHmac("sha256", secret).update(`dapp|${rid}`).digest();
  return nacl.box.keyPair.fromSecretKey(new Uint8Array(seed));
}

function shared(rid: string, solflarePublicKey: string) {
  return nacl.box.before(bs58.decode(solflarePublicKey), dappKeys(rid).secretKey);
}

export function cleanBot(bot: unknown): string {
  if (typeof bot !== "string" || !BOT_RE.test(bot)) throw new Error("Unknown bot");
  return bot;
}

function cleanRid(rid: unknown): string {
  if (typeof rid !== "string" || fromB64url(rid).length !== RID_BYTES) throw new Error("Bad request id");
  return rid;
}

function returnLink(origin: string, params: Record<string, string>) {
  return `${origin}/tg/return?${new URLSearchParams(params)}`;
}

/** Link that asks Solflare to connect, on this deployment's cluster. */
export function connectLink(origin: string, bot: string) {
  const rid = b64url(randomBytes(RID_BYTES));
  const params = new URLSearchParams({
    app_url: origin,
    dapp_encryption_public_key: bs58.encode(dappKeys(rid).publicKey),
    redirect_link: returnLink(origin, { op: "connect", rid, bot }),
    cluster: CLUSTER === "mainnet" ? "mainnet-beta" : CLUSTER === "devnet" ? "devnet" : "devnet",
  });
  return { rid, url: `${SOLFLARE_UL}/connect?${params}` };
}

/** Link that asks Solflare to sign and send one transaction (serialized, unsigned). */
export function signLink(
  origin: string,
  bot: string,
  p: { rid: string; solflarePublicKey: string; session: string; transaction: Uint8Array }
) {
  const rid = cleanRid(p.rid);
  const secret = shared(rid, p.solflarePublicKey);
  const nonce = nacl.randomBytes(24);
  const payload = Buffer.from(
    JSON.stringify({ session: p.session, transaction: bs58.encode(p.transaction), sendOptions: { skipPreflight: true } })
  );
  const params = new URLSearchParams({
    dapp_encryption_public_key: bs58.encode(dappKeys(rid).publicKey),
    nonce: bs58.encode(nonce),
    redirect_link: returnLink(origin, { op: "sign", rid, spk: p.solflarePublicKey, bot }),
    payload: bs58.encode(nacl.box.after(payload, nonce, secret)),
  });
  return `${SOLFLARE_UL}/signAndSendTransaction?${params}`;
}

function decrypt(rid: string, solflarePublicKey: string, data: string, nonce: string) {
  const out = nacl.box.open.after(bs58.decode(data), bs58.decode(nonce), shared(rid, solflarePublicKey));
  if (!out) throw new Error("Could not decrypt Solflare's answer");
  return JSON.parse(Buffer.from(out).toString("utf8")) as Record<string, string>;
}

/**
 * Solflare's answer, as a start-parameter token (Telegram allows A-Za-z0-9_-):
 *   c<b64url(rid | solflare pk | wallet pk | session)>   connected
 *   s<b64url(signature)>                                  signed and sent
 *   e<code>                                               rejected or failed
 */
export function returnToken(q: URLSearchParams): string {
  const code = q.get("errorCode");
  if (code) return `e${code.replace(/[^0-9-]/g, "").slice(0, 8) || "0"}`;
  const op = q.get("op");
  const rid = cleanRid(q.get("rid"));
  const nonce = q.get("nonce") ?? "";
  const data = q.get("data") ?? "";
  if (op === "connect") {
    const spk = q.get("solflare_encryption_public_key") ?? "";
    const r = decrypt(rid, spk, data, nonce);
    const parts = [fromB64url(rid), bs58.decode(spk), bs58.decode(r.public_key), bs58.decode(r.session)];
    return `c${b64url(Buffer.concat(parts))}`;
  }
  if (op === "sign") {
    const r = decrypt(rid, q.get("spk") ?? "", data, nonce);
    return `s${b64url(bs58.decode(r.signature))}`;
  }
  throw new Error("Unknown request");
}
