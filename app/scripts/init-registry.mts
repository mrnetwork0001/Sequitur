// Initialize the Sequitur registry (idempotent). The signer becomes admin.
//   NEXT_PUBLIC_CLUSTER=devnet NEXT_PUBLIC_SOLANA_RPC=... ADMIN_KEYPAIR=~/.config/solana/id.json npx tsx scripts/init-registry.mts
import os from "node:os";
import { Connection } from "@solana/web3.js";
import { CLUSTER, RPC_URL } from "../src/lib/config.ts";
import { fetchRegistry, ixInitializeRegistry, registryPda } from "../src/lib/sequitur.ts";
import { loadKeypair, sendStep } from "./node-utils.mts";

const file = (process.env.ADMIN_KEYPAIR ?? "~/.config/solana/id.json").replace(/^~/, os.homedir());
const admin = loadKeypair(file);
const conn = new Connection(RPC_URL, "confirmed");
const existing = await fetchRegistry(conn);
if (existing) {
  console.log(`Registry ${registryPda().toBase58()} already exists on ${CLUSTER} (admin ${existing.admin.toBase58()}, ${existing.pairCount} pairs).`);
} else {
  await sendStep(conn, admin, { label: "Initialize registry", instructions: [await ixInitializeRegistry(conn, admin.publicKey)] });
  console.log(`Registry ${registryPda().toBase58()} created on ${CLUSTER}; admin ${admin.publicKey.toBase58()}.`);
}
