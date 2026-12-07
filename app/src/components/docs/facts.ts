// Facts the docs quote. Wherever the app exports a value it is imported here, so
// the docs move when the code does. Values that only exist inside scripts or
// route handlers are written out with the file they come from.
import appPkg from "../../../package.json";
import { impactLevel } from "../../lib/flows";

/** Solana Explorer on devnet, the cluster this deployment runs on. */
export function explorer(value: string, kind: "address" | "tx" = "address") {
  return `https://explorer.solana.com/${kind}/${value}?cluster=devnet`;
}

/** Live devnet accounts of this deployment (checked on chain, 6 Dec 2026). */
export const DEVNET = {
  keeper: "DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ",
  resolver: "CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz",
  deployer: "EaVMsvjjKQs7qT1uqv4K2vimnpA625XGRxtZg33BgNXd",
  faucet: "FDMrRo7wzefbWL9mTW8aB37HR7kUttMUF5ynerf4kHP6",
  /** PREDICT's devnet mock USDC (app/src/lib/config.ts, devnet default). */
  usdc: "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
} as const;

const deps = { ...appPkg.dependencies, ...appPkg.devDependencies } as Record<string, string>;
/** A package version as written in app/package.json. */
export const version = (name: string) => (deps[name] ?? "?").replace(/^[\^~]/, "");

/**
 * The share of the remaining room to 100% at which the ticket escalates. These
 * thresholds are private to lib/flows.ts, so read them back from impactLevel():
 * starting at 99.9% leaves 0.1 pp of room, so only the room rule can fire.
 */
function roomThreshold(target: "caution" | "confirm") {
  const before = 0.999;
  const reached = (room: number) => {
    const level = impactLevel({ priceBefore: before, priceAfter: before + room * (1 - before), sharesOut: 2, amountIn: 1 });
    return target === "caution" ? level !== "ok" : level === "confirm";
  };
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (reached(mid)) hi = mid;
    else lo = mid;
  }
  return Math.round(hi * 100);
}

export const ROOM_CAUTION_PCT = roomThreshold("caution");
export const ROOM_CONFIRM_PCT = roomThreshold("confirm");

/** Values defined inside scripts and route handlers (not exported), with their source. */
export const SCRIPT = {
  keeperSeconds: 20, // app/scripts/bots.mts KEEPER_SECONDS
  obsSecondsLocal: 60, // OBS_SECONDS on localnet
  obsSecondsElse: 120, // OBS_SECONDS elsewhere
  resolverSeconds: 15, // RESOLVER_SECONDS
  maxFixLocal: 500, // KEEPER_MAX_USDC on localnet
  maxFixElse: 60, // KEEPER_MAX_USDC elsewhere
  pythGraceSeconds: 1200, // PYTH_GRACE_SECONDS
  keeperSlippageBps: 100, // withSlippage(..., 100) in fixPair
  obsMaxPairs: 20, // postObservation .slice(0, 20)
  botLogKeeper: 300, // hooks/useBotLog.ts fetchBotEvents(keeper, 300)
  botLogResolver: 100, // fetchBotEvents(resolver, 100)
  botLogPollSeconds: 20, // useBotLog POLL_MS
  walletHistory: 400, // lib/pnl.ts loadWalletEvents limit
  cardCacheSeconds: 30, // lib/card.ts TTL_MS
  pythCacheSeconds: 10, // api/pyth TTL_MS
  localFaucetUsdc: 5_000, // api/faucet LOCAL_USDC
  gasSol: 0.02, // api/faucet GAS_SOL
  oracleSeedDevnet: 50, // api/oracle/condition SEED (devnet)
  oracleSeedLocal: 500, // SEED (localnet)
  launchMinSeconds: 300, // components/LaunchView.tsx MIN_DURATION
} as const;
