import fs from "node:fs";
import path from "node:path";
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  AccountLayout,
  TOKEN_PROGRAM_ID,
  createAccount,
  createAssociatedTokenAccountIdempotentInstruction,
  createMint,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import BN from "bn.js";
import pmAmmIdl from "../idl/pm_amm.json";
import sequiturIdl from "../idl/sequitur.json";
import type { PmAmm } from "../idl/pm_amm";
import type { Sequitur } from "../idl/sequitur";
import { computeCausalityMetrics, pmAmmPriceYes } from "./pm-amm-math";
import { buildTradeInstructions } from "./sequitur-tx";
import type { ClusterOverview, ConditionalPairView, PoolSnapshot } from "./types";

const RPC_URL = process.env.SOLANA_RPC_URL || "http://127.0.0.1:8899";
const ROOT_DIR = fs.existsSync(path.join(process.cwd(), "Anchor.toml"))
  ? process.cwd()
  : path.resolve(process.cwd(), "..");
// Server keypairs + the cluster's test-USDC mint live in a per-cluster folder so
// localnet and devnet never overwrite each other's config.
const KEYS_DIR = process.env.SEQUITUR_KEYS_DIR
  ? path.resolve(process.env.SEQUITUR_KEYS_DIR)
  : path.join(ROOT_DIR, `.${clusterLabel()}-keys`);
const AUTHORITY_PATH = path.join(KEYS_DIR, "authority.json");
const TRADER_PATH = path.join(KEYS_DIR, "trader.json");
const CONFIG_PATH = path.join(KEYS_DIR, "localnet-config.json");

export const PM_AMM_PROGRAM_ID = new PublicKey(pmAmmIdl.address);
export const SEQUITUR_PROGRAM_ID = new PublicKey(sequiturIdl.address);

let seedPromise: Promise<void> | null = null;

function ensureDir() {
  if (!fs.existsSync(KEYS_DIR)) {
    fs.mkdirSync(KEYS_DIR, { recursive: true });
  }
}

function loadOrCreateKeypair(filePath: string): Keypair {
  ensureDir();
  if (fs.existsSync(filePath)) {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as number[];
    return Keypair.fromSecretKey(Uint8Array.from(raw));
  }
  const kp = Keypair.generate();
  fs.writeFileSync(filePath, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}

export function getServerKeypairs() {
  return {
    authority: loadOrCreateKeypair(AUTHORITY_PATH),
    trader: loadOrCreateKeypair(TRADER_PATH),
  };
}

function readConfig(): { usdcMint: string } | null {
  if (!fs.existsSync(CONFIG_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")) as {
      usdcMint: string;
    };
  } catch {
    return null;
  }
}

function writeConfig(usdcMint: string) {
  ensureDir();
  fs.writeFileSync(CONFIG_PATH, JSON.stringify({ usdcMint }, null, 2));
}

export function clusterLabel(): "localnet" | "devnet" | "custom" {
  if (/127\.0\.0\.1|localhost/.test(RPC_URL)) return "localnet";
  if (/devnet/.test(RPC_URL)) return "devnet";
  return "custom";
}

export function getConnection(): Connection {
  return new Connection(RPC_URL, "confirmed");
}

function getPrograms(payer: Keypair) {
  const connection = getConnection();
  const wallet = new anchor.Wallet(payer);
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  const pmAmm = new Program<PmAmm>(pmAmmIdl as unknown as PmAmm, provider);
  const sequitur = new Program<Sequitur>(
    sequiturIdl as unknown as Sequitur,
    provider
  );
  return { connection, provider, pmAmm, sequitur };
}

export function pmRegistryPda() {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("registry")],
    PM_AMM_PROGRAM_ID
  )[0];
}
export function pmMarketPda(marketId: number) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("market"), new BN(marketId).toArrayLike(Buffer, "le", 8)],
    PM_AMM_PROGRAM_ID
  )[0];
}
export function pmPoolPda(market: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("pool"), market.toBuffer()],
    PM_AMM_PROGRAM_ID
  )[0];
}
export function pmYesMintPda(market: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("yes_mint"), market.toBuffer()],
    PM_AMM_PROGRAM_ID
  )[0];
}
export function pmNoMintPda(market: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("no_mint"), market.toBuffer()],
    PM_AMM_PROGRAM_ID
  )[0];
}
export function pmLpMintPda(pool: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("lp_mint"), pool.toBuffer()],
    PM_AMM_PROGRAM_ID
  )[0];
}
export function seqRegistryPda() {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("sequitur_registry")],
    SEQUITUR_PROGRAM_ID
  )[0];
}
export function seqPairPda(pairId: number) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("conditional_pair"), new BN(pairId).toArrayLike(Buffer, "le", 8)],
    SEQUITUR_PROGRAM_ID
  )[0];
}

async function getChainTime(connection: Connection): Promise<number> {
  const slot = await connection.getSlot("confirmed");
  const bt = await connection.getBlockTime(slot);
  return bt ?? Math.floor(Date.now() / 1000);
}

async function waitForChainTime(connection: Connection, targetUnix: number) {
  for (let i = 0; i < 200; i++) {
    const now = await getChainTime(connection);
    if (now >= targetUnix) return;
    await new Promise((r) => setTimeout(r, 800));
  }
}

async function ensureAirdropped(
  connection: Connection,
  pubkey: PublicKey,
  minSol = 5
) {
  const bal = await connection.getBalance(pubkey);
  if (bal >= minSol * LAMPORTS_PER_SOL) return;
  const local = clusterLabel() === "localnet";
  try {
    // Public devnet caps airdrops (and rate-limits them); localnet does not.
    const sig = await connection.requestAirdrop(
      pubkey,
      (local ? 25 : 1) * LAMPORTS_PER_SOL
    );
    await connection.confirmTransaction(sig, "confirmed");
    return;
  } catch (err) {
    if (local) throw err;
  }
  // Devnet fallback: top up from the funded server authority.
  const { authority } = getServerKeypairs();
  if (authority.publicKey.equals(pubkey)) {
    throw new Error(
      `Authority ${pubkey.toBase58()} needs devnet SOL: fund it at https://faucet.solana.com`
    );
  }
  const topUp = Math.min(0.2 * LAMPORTS_PER_SOL, minSol * LAMPORTS_PER_SOL - bal);
  await sendAndConfirmTransaction(
    connection,
    new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: authority.publicKey,
        toPubkey: pubkey,
        lamports: Math.ceil(topUp),
      })
    ),
    [authority]
  );
}

async function mintUsdcToUser(
  connection: Connection,
  authority: Keypair,
  usdcMint: PublicKey,
  owner: PublicKey,
  amountUsdc: number
) {
  const ata = getAssociatedTokenAddressSync(usdcMint, owner);
  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(
      authority.publicKey,
      ata,
      owner,
      usdcMint
    )
  );
  await sendAndConfirmTransaction(connection, tx, [authority]);
  await mintTo(
    connection,
    authority,
    usdcMint,
    ata,
    authority,
    Math.round(amountUsdc * 1_000_000)
  );
  return ata;
}

async function createAndInitPmMarket(params: {
  connection: Connection;
  pmAmm: Program<PmAmm>;
  authority: Keypair;
  collateralMint: PublicKey;
  payerCollateral: PublicKey;
  collateralAmountUsdc: number;
  initialPriceBps: number;
  resolutionTime: number;
  title: string;
  isDynamic?: boolean;
  feeBps?: number;
}) {
  const {
    connection,
    pmAmm,
    authority,
    collateralMint,
    payerCollateral,
    collateralAmountUsdc,
    initialPriceBps,
    resolutionTime,
    title,
    isDynamic = false,
    feeBps = 0,
  } = params;

  const regPda = pmRegistryPda();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const regAcc = await (pmAmm.account as any).registry.fetch(regPda);
  const nextId = Number(regAcc.marketCount.toString()) + 1;

  const market = pmMarketPda(nextId);
  const yesMint = pmYesMintPda(market);
  const noMint = pmNoMintPda(market);
  const pool = pmPoolPda(market);
  const lpMint = pmLpMintPda(pool);

  await pmAmm.methods
    .createMarket(new BN(resolutionTime), title)
    .accountsStrict({
      authority: authority.publicKey,
      registry: regPda,
      market,
      collateralMint,
      yesMint,
      noMint,
      systemProgram: SystemProgram.programId,
      tokenProgram: TOKEN_PROGRAM_ID,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([authority])
    .rpc();

  const yesReserve = Keypair.generate();
  const noReserve = Keypair.generate();
  const collateralReserve = await createAccount(
    connection,
    authority,
    collateralMint,
    pool,
    Keypair.generate()
  );
  const payerLp = getAssociatedTokenAddressSync(lpMint, authority.publicKey);

  await pmAmm.methods
    .initializePool(
      new BN(Math.round(collateralAmountUsdc * 1_000_000)),
      isDynamic,
      feeBps,
      initialPriceBps
    )
    .accountsStrict({
      payer: authority.publicKey,
      market,
      pool,
      lpMint,
      yesReserve: yesReserve.publicKey,
      noReserve: noReserve.publicKey,
      collateralReserve,
      yesMint,
      noMint,
      collateralMint,
      payerCollateral,
      payerLp,
      systemProgram: SystemProgram.programId,
      tokenProgram: TOKEN_PROGRAM_ID,
      collateralTokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .signers([authority, yesReserve, noReserve])
    .rpc();

  return {
    market,
    pool,
    yesMint,
    noMint,
    yesReserve: yesReserve.publicKey,
    noReserve: noReserve.publicKey,
    collateralReserve,
  };
}

export async function createFullConditionalPair(input: {
  eventATitle: string;
  eventBTitle: string;
  category: string;
  pABps: number;
  pBGivenABps: number;
  pBGivenNotABps: number;
  pBBps?: number | null;
  liquidityUsdc: number;
  expirySeconds: number;
  isDynamic?: boolean;
}) {
  const { authority } = getServerKeypairs();
  const { connection, pmAmm, sequitur } = getPrograms(authority);
  const cfg = readConfig();
  if (!cfg) throw new Error("Localnet not initialized yet");
  const usdcMint = new PublicKey(cfg.usdcMint);
  const authUsdc = getAssociatedTokenAddressSync(usdcMint, authority.publicKey);

  const now = await getChainTime(connection);
  const expiryA = now + Math.max(4, input.expirySeconds);
  const expiryB = expiryA + Math.max(4, Math.floor(input.expirySeconds * 0.5));

  const mA = await createAndInitPmMarket({
    connection,
    pmAmm,
    authority,
    collateralMint: usdcMint,
    payerCollateral: authUsdc,
    collateralAmountUsdc: Math.max(200, input.liquidityUsdc * 1.5),
    initialPriceBps: input.pABps,
    resolutionTime: expiryA,
    title: input.eventATitle.slice(0, 90),
    isDynamic: Boolean(input.isDynamic),
    feeBps: 0,
  });

  // 2x LP capital efficiency: 1 USDC split mints 1 A_YES + 1 A_NO to seed BOTH conditional pools!
  const authAYes = getAssociatedTokenAddressSync(mA.yesMint, authority.publicKey);
  const authANo = getAssociatedTokenAddressSync(mA.noMint, authority.publicKey);
  const initAtas = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(
      authority.publicKey,
      authAYes,
      authority.publicKey,
      mA.yesMint
    ),
    createAssociatedTokenAccountIdempotentInstruction(
      authority.publicKey,
      authANo,
      authority.publicKey,
      mA.noMint
    )
  );
  await sendAndConfirmTransaction(connection, initAtas, [authority]);

  await pmAmm.methods
    .buyOutcomeTokens(new BN(Math.round(input.liquidityUsdc * 1_000_000)))
    .accountsStrict({
      user: authority.publicKey,
      market: mA.market,
      pool: mA.pool,
      collateralReserve: mA.collateralReserve,
      yesMint: mA.yesMint,
      noMint: mA.noMint,
      userCollateral: authUsdc,
      userYes: authAYes,
      userNo: authANo,
      collateralMint: usdcMint,
      tokenProgram: TOKEN_PROGRAM_ID,
      collateralTokenProgram: TOKEN_PROGRAM_ID,
    })
    .signers([authority])
    .rpc();

  const mBGivenA = await createAndInitPmMarket({
    connection,
    pmAmm,
    authority,
    collateralMint: mA.yesMint,
    payerCollateral: authAYes,
    collateralAmountUsdc: input.liquidityUsdc,
    initialPriceBps: input.pBGivenABps,
    resolutionTime: expiryB,
    title: `${input.eventBTitle.slice(0, 60)} | A=YES`,
    isDynamic: Boolean(input.isDynamic),
    feeBps: 0,
  });

  const mBGivenNotA = await createAndInitPmMarket({
    connection,
    pmAmm,
    authority,
    collateralMint: mA.noMint,
    payerCollateral: authANo,
    collateralAmountUsdc: input.liquidityUsdc,
    initialPriceBps: input.pBGivenNotABps,
    resolutionTime: expiryB,
    title: `${input.eventBTitle.slice(0, 60)} | A=NO`,
    isDynamic: Boolean(input.isDynamic),
    feeBps: 0,
  });

  let mBUncondMarket: PublicKey | null = null;
  if (input.pBBps && input.pBBps > 0 && input.pBBps < 10_000) {
    const uncond = await createAndInitPmMarket({
      connection,
      pmAmm,
      authority,
      collateralMint: usdcMint,
      payerCollateral: authUsdc,
      collateralAmountUsdc: input.liquidityUsdc,
      initialPriceBps: input.pBBps,
      resolutionTime: expiryB,
      title: `${input.eventBTitle.slice(0, 68)} (Spot)`,
      isDynamic: Boolean(input.isDynamic),
      feeBps: 0,
    });
    mBUncondMarket = uncond.market;
  }

  const seqRegPda = seqRegistryPda();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const seqReg = await (sequitur.account as any).sequiturRegistry.fetch(seqRegPda);
  const nextPairId = Number(seqReg.pairCount.toString()) + 1;
  const pair = seqPairPda(nextPairId);

  const sig = await sequitur.methods
    .createConditionalPair(
      input.eventATitle.slice(0, 95),
      input.eventBTitle.slice(0, 95),
      input.category.slice(0, 23)
    )
    .accountsStrict({
      authority: authority.publicKey,
      registry: seqRegPda,
      pair,
      marketA: mA.market,
      marketBGivenA: mBGivenA.market,
      marketBGivenNotA: mBGivenNotA.market,
      marketBUnconditional: mBUncondMarket,
      systemProgram: SystemProgram.programId,
    })
    .signers([authority])
    .rpc();

  return { pairId: nextPairId, pairAddress: pair.toBase58(), signature: sig };
}

const DEFAULT_SEED_PAIRS = [
  {
    eventATitle: "Fed cuts >= 25bps at Dec FOMC",
    eventBTitle: "SOL closes above $250 by Dec 31",
    category: "Macro",
    pABps: 6000,
    pBGivenABps: 7400,
    pBGivenNotABps: 3100,
    pBBps: 5400, // Implied = 0.6*0.74 + 0.4*0.31 = 56.8%, creating a +2.8pp Bayes arb!
    liquidityUsdc: 3500,
    expirySeconds: 14 * 86400,
  },
  {
    eventATitle: "Firedancer ships full mainnet validator",
    eventBTitle: "Solana 24h peak TPS exceeds 15,000",
    category: "Solana",
    pABps: 6800,
    pBGivenABps: 8600,
    pBGivenNotABps: 2200,
    pBBps: 6600,
    liquidityUsdc: 4000,
    expirySeconds: 21 * 86400,
  },
  {
    eventATitle: "BTC breaks $120,000 before expiry",
    eventBTitle: "Drift SOL perp funding > 40% APR",
    category: "Perps",
    pABps: 4800,
    pBGivenABps: 7900,
    pBGivenNotABps: 2900,
    pBBps: 5100,
    liquidityUsdc: 3000,
    expirySeconds: 10 * 86400,
  },
  {
    eventATitle: "ETH Spot ETF staking receives SEC greenlight",
    eventBTitle: "SOL / ETH ratio exceeds 0.085",
    category: "DeFi",
    pABps: 5500,
    pBGivenABps: 2400,
    pBGivenNotABps: 6700,
    pBBps: 4600,
    liquidityUsdc: 2800,
    expirySeconds: 30 * 86400,
  },
  {
    eventATitle: "Jito MEV daily tips exceed $10M",
    eventBTitle: "JTO outperforms SOL by +20% (7d)",
    category: "DeFi",
    pABps: 4200,
    pBGivenABps: 7100,
    pBGivenNotABps: 3400,
    pBBps: 5000,
    liquidityUsdc: 2500,
    expirySeconds: 7 * 86400,
  },
];

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const { authority, trader } = getServerKeypairs();
    const { connection, pmAmm, sequitur } = getPrograms(authority);

    const local = clusterLabel() === "localnet";
    await ensureAirdropped(connection, authority.publicKey, local ? 15 : 1);
    await ensureAirdropped(connection, trader.publicKey, local ? 5 : 0.2);

    const seqRegInfo = await connection.getAccountInfo(seqRegistryPda());
    const cfg = readConfig();
    const mintExists = cfg
      ? (await connection.getAccountInfo(new PublicKey(cfg.usdcMint))) !== null
      : false;

    if (seqRegInfo && mintExists) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const seqReg = await (sequitur.account as any).sequiturRegistry.fetch(
        seqRegistryPda()
      );
      if (Number(seqReg.pairCount.toString()) > 0) return;
    }

    // Fresh localnet state: create USDC mint, initialize registries, seed 5 causal pairs
    const usdcMint = await createMint(
      connection,
      authority,
      authority.publicKey,
      null,
      6
    );
    writeConfig(usdcMint.toBase58());

    await mintUsdcToUser(connection, authority, usdcMint, authority.publicKey, 500_000);
    await mintUsdcToUser(connection, authority, usdcMint, trader.publicKey, 25_000);

    const pmRegInfo = await connection.getAccountInfo(pmRegistryPda());
    if (!pmRegInfo) {
      await pmAmm.methods
        .initializeRegistry(new BN(0))
        .accountsStrict({
          authority: authority.publicKey,
          registry: pmRegistryPda(),
          systemProgram: SystemProgram.programId,
        })
        .signers([authority])
        .rpc();
    }

    if (!seqRegInfo) {
      await sequitur.methods
        .initializeRegistry()
        .accountsStrict({
          authority: authority.publicKey,
          registry: seqRegistryPda(),
          systemProgram: SystemProgram.programId,
        })
        .signers([authority])
        .rpc();
    }

    for (const pair of DEFAULT_SEED_PAIRS) {
      await createFullConditionalPair(pair);
    }
  })().finally(() => {
    seedPromise = null;
  });
  return seedPromise;
}

export async function getClusterOverview(
  autoSeed = true,
  walletAddress?: string
): Promise<ClusterOverview> {
  const { trader } = getServerKeypairs();
  const { connection, pmAmm, sequitur } = getPrograms(trader);
  let owner: PublicKey = trader.publicKey;
  let walletMode: "connected" | "demo" = "demo";
  if (walletAddress) {
    try {
      owner = new PublicKey(walletAddress);
      walletMode = "connected";
    } catch {
      // ignore malformed address; fall back to demo wallet
    }
  }

  try {
    const slot = await connection.getSlot("confirmed");
    const blockTime = (await connection.getBlockTime(slot)) ?? Math.floor(Date.now() / 1000);

    if (autoSeed) {
      await ensureSeeded();
    }

    const cfg = readConfig();
    const usdcMintStr = cfg?.usdcMint || "";
    const traderSol = (await connection.getBalance(owner)) / LAMPORTS_PER_SOL;
    let traderUsdc = 0;
    if (usdcMintStr) {
      const traderUsdcAta = getAssociatedTokenAddressSync(
        new PublicKey(usdcMintStr),
        owner
      );
      const info = await connection.getAccountInfo(traderUsdcAta);
      if (info) {
        const dec = AccountLayout.decode(info.data);
        traderUsdc = Number(dec.amount) / 1e6;
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawPairs = await (sequitur.account as any).conditionalPair.all();
    rawPairs.sort(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (a: any, b: any) => Number(a.account.pairId) - Number(b.account.pairId)
    );

    // Collect all market PDAs & pool PDAs
    const marketKeys: PublicKey[] = [];
    const poolKeys: PublicKey[] = [];
    for (const row of rawPairs) {
      const a = row.account;
      const keys = [a.marketA, a.marketBGivenA, a.marketBGivenNotA];
      if (a.marketBUnconditional.toBase58() !== PublicKey.default.toBase58()) {
        keys.push(a.marketBUnconditional);
      }
      for (const mk of keys) {
        marketKeys.push(mk);
        poolKeys.push(pmPoolPda(mk));
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const marketDecodedMap = new Map<string, any>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const poolDecodedMap = new Map<string, any>();

    if (marketKeys.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mInfos = await (pmAmm.account as any).market.fetchMultiple(marketKeys);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pInfos = await (pmAmm.account as any).pool.fetchMultiple(poolKeys);
      marketKeys.forEach((mk, i) => {
        if (mInfos[i]) marketDecodedMap.set(mk.toBase58(), mInfos[i]);
      });
      poolKeys.forEach((pk, i) => {
        if (pInfos[i]) poolDecodedMap.set(pk.toBase58(), pInfos[i]);
      });
    }

    // Collect all reserve token accounts + trader conditional token ATAs
    const tokenAccKeys: PublicKey[] = [];
    const tokenAccSet = new Set<string>();
    const addTokenKey = (pk: PublicKey) => {
      const s = pk.toBase58();
      if (!tokenAccSet.has(s)) {
        tokenAccSet.add(s);
        tokenAccKeys.push(pk);
      }
    };

    for (const mk of marketKeys) {
      const m = marketDecodedMap.get(mk.toBase58());
      const p = poolDecodedMap.get(pmPoolPda(mk).toBase58());
      if (m && p) {
        addTokenKey(p.yesReserve);
        addTokenKey(p.noReserve);
        addTokenKey(p.collateralReserve);
        addTokenKey(getAssociatedTokenAddressSync(m.yesMint, owner));
        addTokenKey(getAssociatedTokenAddressSync(m.noMint, owner));
      }
    }

    const tokenAmounts = new Map<string, number>();
    for (let i = 0; i < tokenAccKeys.length; i += 100) {
      const chunk = tokenAccKeys.slice(i, i + 100);
      const infos = await connection.getMultipleAccountsInfo(chunk);
      chunk.forEach((pk, idx) => {
        const info = infos[idx];
        if (info && info.data.length >= AccountLayout.span) {
          const decoded = AccountLayout.decode(info.data);
          tokenAmounts.set(pk.toBase58(), Number(decoded.amount));
        }
      });
    }

    const buildPoolSnapshot = (mk: PublicKey): PoolSnapshot | null => {
      const m = marketDecodedMap.get(mk.toBase58());
      const poolPk = pmPoolPda(mk);
      const p = poolDecodedMap.get(poolPk.toBase58());
      if (!m || !p) return null;
      const yesRaw = tokenAmounts.get(p.yesReserve.toBase58()) ?? 0;
      const noRaw = tokenAmounts.get(p.noReserve.toBase58()) ?? 0;
      const colRaw = tokenAmounts.get(p.collateralReserve.toBase58()) ?? 0;
      const lStr = p.liquidityParam.toString();
      const priceYes = pmAmmPriceYes(yesRaw, noRaw, lStr);
      return {
        marketAddress: mk.toBase58(),
        poolAddress: poolPk.toBase58(),
        yesMint: m.yesMint.toBase58(),
        noMint: m.noMint.toBase58(),
        yesReserve: p.yesReserve.toBase58(),
        noReserve: p.noReserve.toBase58(),
        collateralReserve: p.collateralReserve.toBase58(),
        collateralMint: m.collateralMint.toBase58(),
        yesReserveAmount: yesRaw / 1e6,
        noReserveAmount: noRaw / 1e6,
        collateralAmount: colRaw / 1e6,
        liquidityParamRaw: lStr,
        priceYes,
        priceNo: 1 - priceYes,
        resolved: Boolean(m.resolved),
        winningOutcome: Boolean(m.winningOutcome),
        resolutionTime: Number(m.resolutionTime.toString()),
        feeBps: Number(p.feeBps),
        isDynamic: Boolean(p.isDynamic),
        title: m.title,
      };
    };

    const getTraderBal = (mintStr: string) => {
      const ata = getAssociatedTokenAddressSync(
        new PublicKey(mintStr),
        owner
      );
      return (tokenAmounts.get(ata.toBase58()) ?? 0) / 1e6;
    };

    const pairs: ConditionalPairView[] = [];
    for (const row of rawPairs) {
      const a = row.account;
      const mA = buildPoolSnapshot(a.marketA);
      const mBA = buildPoolSnapshot(a.marketBGivenA);
      const mBNotA = buildPoolSnapshot(a.marketBGivenNotA);
      if (!mA || !mBA || !mBNotA) continue;
      const hasUncond =
        a.marketBUnconditional.toBase58() !== PublicKey.default.toBase58();
      const mBUncond = hasUncond
        ? buildPoolSnapshot(a.marketBUnconditional)
        : null;

      pairs.push({
        pairId: Number(a.pairId.toString()),
        pairAddress: row.publicKey.toBase58(),
        category: a.category,
        eventATitle: a.eventATitle,
        eventBTitle: a.eventBTitle,
        collateralMint: a.collateralMint.toBase58(),
        totalProtectedVolume: Number(a.totalProtectedVolume.toString()) / 1e6,
        totalParlayVolume: Number(a.totalParlayVolume.toString()) / 1e6,
        tradeCount: Number(a.tradeCount.toString()),
        marketA: mA,
        marketBGivenA: mBA,
        marketBGivenNotA: mBNotA,
        marketBUnconditional: mBUncond,
        causality: computeCausalityMetrics(
          mA.priceYes,
          mBA.priceYes,
          mBNotA.priceYes,
          mBUncond ? mBUncond.priceYes : null
        ),
        userBalances: {
          aYes: getTraderBal(mA.yesMint),
          aNo: getTraderBal(mA.noMint),
          bGivenAYes: getTraderBal(mBA.yesMint),
          bGivenANo: getTraderBal(mBA.noMint),
          bGivenNotAYes: getTraderBal(mBNotA.yesMint),
          bGivenNotANo: getTraderBal(mBNotA.noMint),
        },
      });
    }

    return {
      online: true,
      rpcUrl: RPC_URL,
      slot,
      blockTime,
      sequiturProgramId: SEQUITUR_PROGRAM_ID.toBase58(),
      pmAmmProgramId: PM_AMM_PROGRAM_ID.toBase58(),
      traderAddress: owner.toBase58(),
      walletMode,
      cluster: clusterLabel(),
      traderSol,
      traderUsdc,
      usdcMint: usdcMintStr,
      pairs,
    };
  } catch (err) {
    console.error("Localnet RPC unavailable:", err);
    return {
      online: false,
      rpcUrl: RPC_URL,
      slot: 0,
      blockTime: Math.floor(Date.now() / 1000),
      sequiturProgramId: SEQUITUR_PROGRAM_ID.toBase58(),
      pmAmmProgramId: PM_AMM_PROGRAM_ID.toBase58(),
      traderAddress: owner.toBase58(),
      walletMode,
      cluster: clusterLabel(),
      traderSol: 0,
      traderUsdc: 0,
      usdcMint: "",
      pairs: [],
    };
  }
}

export async function executeConditionalTrade(params: {
  pairId: number;
  mode: "if_then" | "parlay";
  amountUsdc: number;
  conditionYes: boolean;
  targetBYes: boolean;
  minSharesOut?: number;
}) {
  // Server "demo wallet" path. Uses the exact same instruction builder as the
  // browser wallet path, just signed by the server-held trader keypair.
  const { trader } = getServerKeypairs();
  const connection = getConnection();
  const ixs = await buildTradeInstructions(connection, trader.publicKey, params);
  const signature = await sendAndConfirmTransaction(
    connection,
    new Transaction().add(...ixs),
    [trader],
    { commitment: "confirmed" }
  );

  const txInfo = await connection.getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });

  return {
    signature,
    computeUnits: txInfo?.meta?.computeUnitsConsumed ?? 0,
    slot: txInfo?.slot ?? 0,
  };
}

async function createSandboxPair(windowSeconds: number) {
  const { authority } = getServerKeypairs();
  const { connection, pmAmm, sequitur } = getPrograms(authority);
  const cfg = readConfig();
  if (!cfg) throw new Error("Cluster not seeded");
  const usdcMint = new PublicKey(cfg.usdcMint);
  const authUsdcAta = getAssociatedTokenAddressSync(usdcMint, authority.publicKey);

  // Create a fresh 15-second-expiry Causal Pair so all setup + trade txs land well before expiry
  const now = await getChainTime(connection);
  const expiry = now + windowSeconds;

  const mA = await createAndInitPmMarket({
    connection,
    pmAmm,
    authority,
    collateralMint: usdcMint,
    payerCollateral: authUsdcAta,
    collateralAmountUsdc: 1500,
    initialPriceBps: 5500,
    resolutionTime: expiry,
    title: "Sandbox Catalyst A (5s)",
  });

  const authAYes = getAssociatedTokenAddressSync(mA.yesMint, authority.publicKey);
  const authANo = getAssociatedTokenAddressSync(mA.noMint, authority.publicKey);
  await sendAndConfirmTransaction(
    connection,
    new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(
        authority.publicKey,
        authAYes,
        authority.publicKey,
        mA.yesMint
      ),
      createAssociatedTokenAccountIdempotentInstruction(
        authority.publicKey,
        authANo,
        authority.publicKey,
        mA.noMint
      )
    ),
    [authority]
  );
  await pmAmm.methods
    .buyOutcomeTokens(new BN(1000 * 1_000_000))
    .accountsStrict({
      user: authority.publicKey,
      market: mA.market,
      pool: mA.pool,
      collateralReserve: mA.collateralReserve,
      yesMint: mA.yesMint,
      noMint: mA.noMint,
      userCollateral: authUsdcAta,
      userYes: authAYes,
      userNo: authANo,
      collateralMint: usdcMint,
      tokenProgram: TOKEN_PROGRAM_ID,
      collateralTokenProgram: TOKEN_PROGRAM_ID,
    })
    .signers([authority])
    .rpc();

  const mBA = await createAndInitPmMarket({
    connection,
    pmAmm,
    authority,
    collateralMint: mA.yesMint,
    payerCollateral: authAYes,
    collateralAmountUsdc: 1000,
    initialPriceBps: 7000,
    resolutionTime: expiry,
    title: "Sandbox Target B | A=YES (5s)",
  });
  const mBNotA = await createAndInitPmMarket({
    connection,
    pmAmm,
    authority,
    collateralMint: mA.noMint,
    payerCollateral: authANo,
    collateralAmountUsdc: 1000,
    initialPriceBps: 3000,
    resolutionTime: expiry,
    title: "Sandbox Target B | A=NO (5s)",
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const seqReg = await (sequitur.account as any).sequiturRegistry.fetch(
    seqRegistryPda()
  );
  const pairId = Number(seqReg.pairCount.toString()) + 1;
  const pairPda = seqPairPda(pairId);

  const createPairSig = await sequitur.methods
    .createConditionalPair(
      `Judge Sandbox: Catalyst A (${windowSeconds}s)`,
      `Judge Sandbox: Target B (${windowSeconds}s)`,
      "Sandbox"
    )
    .accountsStrict({
      authority: authority.publicKey,
      registry: seqRegistryPda(),
      pair: pairPda,
      marketA: mA.market,
      marketBGivenA: mBA.market,
      marketBGivenNotA: mBNotA.market,
      marketBUnconditional: null,
      systemProgram: SystemProgram.programId,
    })
    .signers([authority])
    .rpc();



  return { pairId, pairPda, createPairSig, expiry, mA, mBA, mBNotA, usdcMint };
}

export async function runLiveSettlementDemo(scenario: "auto_refund" | "win_both") {
  const { authority, trader } = getServerKeypairs();
  const { connection, pmAmm } = getPrograms(authority);
  const cfg = readConfig();
  if (!cfg) throw new Error("Localnet not seeded");
  const usdcMint = new PublicKey(cfg.usdcMint);
  const traderUsdcAta = getAssociatedTokenAddressSync(usdcMint, trader.publicKey);

  const steps: { title: string; detail: string; signature?: string }[] = [];

  // Fresh short-expiry pair so all setup + trade txs land well before expiry.
  const { pairId, pairPda, createPairSig, expiry, mA, mBA } = await createSandboxPair(15);
  steps.push({
    title: "1. Spawned 15s Sandbox Pair",
    detail: `Pair #${pairId} linked 3 pm-AMM pools (P(B|A)=70%, P(B|!A)=30%).`,
    signature: createPairSig,
  });

  // Step 2: Execute $100 IF A=YES -> THEN B=YES using trader wallet
  const usdcBeforeTrade =
    Number(AccountLayout.decode((await connection.getAccountInfo(traderUsdcAta))!.data).amount) /
    1e6;

  const { trader: traderKp } = getServerKeypairs();
  const { sequitur: traderSeq, pmAmm: traderPm } = getPrograms(traderKp);
  const tAYes = getAssociatedTokenAddressSync(mA.yesMint, traderKp.publicKey);
  const tANo = getAssociatedTokenAddressSync(mA.noMint, traderKp.publicKey);
  const tBYes = getAssociatedTokenAddressSync(mBA.yesMint, traderKp.publicKey);
  const tBNo = getAssociatedTokenAddressSync(mBA.noMint, traderKp.publicKey);

  const tradeSig = await traderSeq.methods
    .tradeIfThen(new BN(100 * 1_000_000), true, true, new BN(1))
    .accountsStrict({
      user: traderKp.publicKey,
      pair: pairPda,
      marketA: mA.market,
      poolA: mA.pool,
      aCollateralReserve: mA.collateralReserve,
      aYesMint: mA.yesMint,
      aNoMint: mA.noMint,
      userUsdc: traderUsdcAta,
      userAYes: tAYes,
      userANo: tANo,
      collateralMint: usdcMint,
      marketB: mBA.market,
      poolB: mBA.pool,
      bCollateralReserve: mBA.collateralReserve,
      bYesReserve: mBA.yesReserve,
      bNoReserve: mBA.noReserve,
      bYesMint: mBA.yesMint,
      bNoMint: mBA.noMint,
      userBYes: tBYes,
      userBNo: tBNo,
      pmAmmProgram: PM_AMM_PROGRAM_ID,
      tokenProgram: TOKEN_PROGRAM_ID,
      collateralTokenProgram: TOKEN_PROGRAM_ID,
    })
    .preInstructions([
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1_200_000 }),
      createAssociatedTokenAccountIdempotentInstruction(
        traderKp.publicKey,
        tAYes,
        traderKp.publicKey,
        mA.yesMint
      ),
      createAssociatedTokenAccountIdempotentInstruction(
        traderKp.publicKey,
        tANo,
        traderKp.publicKey,
        mA.noMint
      ),
      createAssociatedTokenAccountIdempotentInstruction(
        traderKp.publicKey,
        tBYes,
        traderKp.publicKey,
        mBA.yesMint
      ),
      createAssociatedTokenAccountIdempotentInstruction(
        traderKp.publicKey,
        tBNo,
        traderKp.publicKey,
        mBA.noMint
      ),
    ])
    .signers([traderKp])
    .rpc({ commitment: "confirmed" });

  const bSharesHeld =
    Number(AccountLayout.decode((await connection.getAccountInfo(tBYes))!.data).amount) / 1e6;
  const refundHeld =
    Number(AccountLayout.decode((await connection.getAccountInfo(tANo))!.data).amount) / 1e6;

  steps.push({
    title: "2. Executed Protected $100 IF->THEN",
    detail: `Wallet received ${bSharesHeld.toFixed(2)} (B_YES|A) shares + kept ${refundHeld.toFixed(2)} A_NO refund tokens.`,
    signature: tradeSig,
  });

  // Step 3: Wait for validator clock expiry & resolve on-chain
  await waitForChainTime(connection, expiry + 1);

  if (scenario === "auto_refund") {
    const resSig = await pmAmm.methods
      .resolveMarket(false)
      .accountsStrict({ authority: authority.publicKey, market: mA.market })
      .signers([authority])
      .rpc();

    steps.push({
      title: "3. Resolved Condition A = NO",
      detail: "Condition failed on-chain; A_NO protection token unlocks 1:1 USDC.",
      signature: resSig,
    });

    const redeemSig = await traderPm.methods
      .redeem()
      .accountsStrict({
        user: traderKp.publicKey,
        market: mA.market,
        pool: mA.pool,
        collateralReserve: mA.collateralReserve,
        yesReserve: mA.yesReserve,
        noReserve: mA.noReserve,
        yesMint: mA.yesMint,
        noMint: mA.noMint,
        userYes: tAYes,
        userNo: tANo,
        userCollateral: traderUsdcAta,
        collateralMint: usdcMint,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([traderKp])
      .rpc();

    const usdcAfter =
      Number(AccountLayout.decode((await connection.getAccountInfo(traderUsdcAta))!.data).amount) /
      1e6;
    const netDelta = usdcAfter - usdcBeforeTrade;

    steps.push({
      title: "4. Redeemed Exact 100.00% Auto-Refund",
      detail: `Before: $${usdcBeforeTrade.toFixed(2)} -> After: $${usdcAfter.toFixed(2)} USDC (Net: ${netDelta >= 0 ? "+" : ""}$${netDelta.toFixed(2)}).`,
      signature: redeemSig,
    });

    return {
      scenario,
      pairId,
      stakeUsdc: 100,
      returnedUsdc: 100,
      usdcBefore: usdcBeforeTrade,
      usdcAfter,
      steps,
    };
  } else {
    const resASig = await pmAmm.methods
      .resolveMarket(true)
      .accountsStrict({ authority: authority.publicKey, market: mA.market })
      .signers([authority])
      .rpc();
    const resBSig = await pmAmm.methods
      .resolveMarket(true)
      .accountsStrict({ authority: authority.publicKey, market: mBA.market })
      .signers([authority])
      .rpc();

    steps.push({
      title: "3. Resolved A = YES & (B | A) = YES",
      detail: "Both causal legs settled TRUE on-chain.",
      signature: `${resASig.slice(0, 14)}... / ${resBSig.slice(0, 14)}...`,
    });

    const winSig = await traderSeq.methods
      .redeemConditionalWin(true)
      .accountsStrict({
        user: traderKp.publicKey,
        pair: pairPda,
        marketA: mA.market,
        poolA: mA.pool,
        aCollateralReserve: mA.collateralReserve,
        aYesReserve: mA.yesReserve,
        aNoReserve: mA.noReserve,
        aYesMint: mA.yesMint,
        aNoMint: mA.noMint,
        userUsdc: traderUsdcAta,
        userAYes: tAYes,
        userANo: tANo,
        collateralMint: usdcMint,
        marketB: mBA.market,
        poolB: mBA.pool,
        bCollateralReserve: mBA.collateralReserve,
        bYesReserve: mBA.yesReserve,
        bNoReserve: mBA.noReserve,
        bYesMint: mBA.yesMint,
        bNoMint: mBA.noMint,
        userBYes: tBYes,
        userBNo: tBNo,
        pmAmmProgram: PM_AMM_PROGRAM_ID,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([traderKp])
      .rpc();

    const usdcAfter =
      Number(AccountLayout.decode((await connection.getAccountInfo(traderUsdcAta))!.data).amount) /
      1e6;
    const payout = usdcAfter - (usdcBeforeTrade - 100);

    steps.push({
      title: "4. 1-Click Redeem Win -> USDC",
      detail: `Redeemed ${bSharesHeld.toFixed(2)} winning conditional shares for $${payout.toFixed(2)} USDC.`,
      signature: winSig,
    });

    return {
      scenario,
      pairId,
      stakeUsdc: 100,
      returnedUsdc: payout,
      usdcBefore: usdcBeforeTrade,
      usdcAfter,
      steps,
    };
  }
}

export function formatSolanaError(err: unknown): string {
  if (!err || typeof err !== "object") return String(err);
  const e = err as {
    message?: string;
    transactionMessage?: string;
    logs?: string[];
    error?: { errorMessage?: string };
  };
  if (e.error?.errorMessage) return e.error.errorMessage;
  if (e.transactionMessage) {
    const logsHint = Array.isArray(e.logs)
      ? e.logs.find((l) => l.includes("Error Message:") || l.includes("failed:"))
      : undefined;
    return logsHint ? `${e.transactionMessage} (${logsHint})` : e.transactionMessage;
  }
  return e.message || "Solana transaction failed";
}

export async function mintFaucetUsdc(amountUsdc = 5000, targetAddress?: string) {
  const { authority, trader } = getServerKeypairs();
  const connection = getConnection();
  const cfg = readConfig();
  if (!cfg) throw new Error("Localnet not initialized");
  const usdcMint = new PublicKey(cfg.usdcMint);
  const dest = targetAddress ? new PublicKey(targetAddress) : trader.publicKey;
  await ensureAirdropped(connection, dest, clusterLabel() === "localnet" ? 2 : 0.05);
  await mintUsdcToUser(connection, authority, usdcMint, dest, amountUsdc);
  return { address: dest.toBase58(), amountUsdc };
}

/**
 * Wallet-driven sandbox, step 1: spawn a short-expiry pair and fund the
 * connected wallet so a judge can sign the trade and the claim themselves.
 */
export async function setupWalletSandbox(walletAddress: string) {
  const wallet = new PublicKey(walletAddress);
  const connection = getConnection();
  const local = clusterLabel() === "localnet";
  const windowSeconds = local ? 60 : 90;

  const funded = await mintFaucetUsdc(500, wallet.toBase58());
  const { pairId, createPairSig, expiry } = await createSandboxPair(windowSeconds);
  const chainNow = await getChainTime(connection);
  return {
    pairId,
    expiry,
    chainNow,
    windowSeconds,
    fundedUsdc: funded.amountUsdc,
    signature: createPairSig,
  };
}

/**
 * Wallet-driven sandbox, step 2: once the trading window closes, resolve the
 * sandbox pair. Only pairs created by the sandbox (category "Sandbox", owned by
 * the server authority) can be resolved here; seeded markets are never touched.
 */
export async function resolveSandboxPair(
  pairId: number,
  scenario: "auto_refund" | "win_both"
) {
  const { authority } = getServerKeypairs();
  const { connection, pmAmm, sequitur } = getPrograms(authority);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pair = await (sequitur.account as any).conditionalPair.fetch(seqPairPda(pairId));
  if (pair.category !== "Sandbox" || !pair.authority.equals(authority.publicKey)) {
    throw new Error(`Pair #${pairId} is not a sandbox pair and cannot be force-resolved`);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const marketA = await (pmAmm.account as any).market.fetch(pair.marketA);
  await waitForChainTime(connection, Number(marketA.resolutionTime.toString()) + 1);

  const signatures: string[] = [];
  const resolve = async (market: PublicKey, outcome: boolean) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const m = await (pmAmm.account as any).market.fetch(market);
    if (m.resolved) return;
    signatures.push(
      await pmAmm.methods
        .resolveMarket(outcome)
        .accountsStrict({ authority: authority.publicKey, market })
        .signers([authority])
        .rpc({ commitment: "confirmed" })
    );
  };

  if (scenario === "auto_refund") {
    await resolve(pair.marketA, false);
  } else {
    await resolve(pair.marketA, true);
    await resolve(pair.marketBGivenA, true);
  }
  return { pairId, scenario, signatures };
}
