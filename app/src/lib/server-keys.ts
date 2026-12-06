// Server-only: keypairs for the faucet and the bots, one folder per cluster.
// Never imported by browser code.
import fs from "node:fs";
import path from "node:path";
import { Keypair } from "@solana/web3.js";
import { CLUSTER } from "./config";

export function keysDir() {
  if (process.env.SEQUITUR_KEYS_DIR) return path.resolve(/*turbopackIgnore: true*/ process.env.SEQUITUR_KEYS_DIR);
  const folder = CLUSTER === "devnet" ? ".devnet-keys" : CLUSTER === "mainnet" ? ".mainnet-keys" : ".localnet-keys";
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), "..", folder);
}

/**
 * A server keypair by name. Hosted deployments (e.g. Vercel) have no keys folder:
 * set SEQUITUR_KEY_<NAME> (e.g. SEQUITUR_KEY_RESOLVER) to the key's JSON byte array instead.
 */
export function loadServerKey(name: string, create = false): Keypair | null {
  const env = process.env[`SEQUITUR_KEY_${name.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`];
  if (env) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(env)));
  const file = path.join(keysDir(), `${name}.json`);
  if (fs.existsSync(file)) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, "utf8"))));
  }
  if (!create) return null;
  const kp = Keypair.generate();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return kp;
}
