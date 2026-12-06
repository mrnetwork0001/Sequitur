// Cluster configuration shared by the browser and the server.
import { PublicKey } from "@solana/web3.js";
import sequiturIdl from "../idl/sequitur.json";

export type ClusterName = "localnet" | "devnet" | "mainnet";

const DEFAULTS: Record<ClusterName, { rpc: string; usdc: string }> = {
  // Localnet loads the real PREDICT program and a local stand-in for USDC at the
  // mainnet USDC address (see scripts/localnet.sh), so config matches mainnet.
  localnet: {
    rpc: "http://127.0.0.1:8899",
    usdc: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  },
  // PREDICT's devnet mock USDC (faucet: pm-amm-devnet.vercel.app).
  devnet: {
    rpc: "https://api.devnet.solana.com",
    usdc: "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
  },
  mainnet: {
    rpc: "https://api.mainnet-beta.solana.com",
    usdc: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  },
};

function parseCluster(value: string | undefined): ClusterName {
  if (value === "devnet" || value === "mainnet" || value === "localnet") return value;
  if (value === "mainnet-beta") return "mainnet";
  return "localnet";
}

export const CLUSTER: ClusterName = parseCluster(process.env.NEXT_PUBLIC_CLUSTER);
export const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC || DEFAULTS[CLUSTER].rpc;
export const USDC_MINT = new PublicKey(
  process.env.NEXT_PUBLIC_USDC_MINT || DEFAULTS[CLUSTER].usdc
);

/**
 * Addresses of the devnet and mainnet deployments of this app, for the header's network switch.
 * A network without an address is listed as "Not live yet".
 */
export const NETWORK_URLS: { devnet?: string; mainnet?: string } = {
  devnet: process.env.NEXT_PUBLIC_DEVNET_URL || undefined,
  mainnet: process.env.NEXT_PUBLIC_MAINNET_URL || undefined,
};

/** Faucet, test wallet and settlement sandbox. Never on mainnet. */
export const DEMO_FEATURES = CLUSTER !== "mainnet";

/** Official PREDICT pm-AMM (same ID on devnet and mainnet). */
export const PREDICT_PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const SEQUITUR_PROGRAM_ID = new PublicKey(sequiturIdl.address);
/** Receives 50% of PREDICT's 2% swap fee. */
export const PROTOCOL_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");
export const METAPLEX_PROGRAM_ID = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
export const SWAP_FEE_BPS = 200;
export const USDC_DECIMALS = 6;

/** Pair creators whose pairs are listed without a warning (comma-separated). */
export const TRUSTED_CREATORS = (process.env.NEXT_PUBLIC_TRUSTED_CREATORS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

/** Optional micro-lamports per CU priority fee for trades (mainnet congestion). */
export const PRIORITY_FEE_MICROLAMPORTS = Number(
  process.env.NEXT_PUBLIC_PRIORITY_FEE_MICROLAMPORTS || (CLUSTER === "mainnet" ? 50_000 : 0)
);

export function explorerTx(signature: string) {
  return explorerUrl(`tx/${signature}`);
}

export function explorerAddress(address: string) {
  return explorerUrl(`account/${address}`);
}

function explorerUrl(path: string) {
  if (CLUSTER === "mainnet") return `https://solscan.io/${path}`;
  if (CLUSTER === "devnet") return `https://solscan.io/${path}?cluster=devnet`;
  return `https://explorer.solana.com/${path.replace("account/", "address/")}?cluster=custom&customUrl=${encodeURIComponent(RPC_URL)}`;
}
