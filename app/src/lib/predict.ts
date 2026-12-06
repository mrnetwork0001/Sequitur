// Client for the official PREDICT pm-AMM program: PDAs, market decoding,
// fee-aware quotes and raw instruction builders. Isomorphic (browser + node).
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import {
  Connection,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
  TransactionInstruction,
} from "@solana/web3.js";
import BN from "bn.js";
import predictIdl from "../idl/pm_amm.json";
import type { PmAmm } from "../idl/pm_amm";
import { METAPLEX_PROGRAM_ID, PREDICT_PROGRAM_ID, PROTOCOL_DAO, SWAP_FEE_BPS } from "./config";
import { capitalPhi, estimateBuy, estimateSell, type Side } from "./pm-math";

export type { Side };

const READ_ONLY_WALLET = {
  publicKey: PublicKey.default,
  signTransaction: async () => {
    throw new Error("read-only");
  },
  signAllTransactions: async () => {
    throw new Error("read-only");
  },
} as unknown as AnchorProvider["wallet"];

const programCache = new WeakMap<Connection, Program<PmAmm>>();

export function predictProgram(connection: Connection): Program<PmAmm> {
  let program = programCache.get(connection);
  if (!program) {
    const provider = new AnchorProvider(connection, READ_ONLY_WALLET, { commitment: "confirmed" });
    program = new Program<PmAmm>(predictIdl as unknown as PmAmm, provider);
    programCache.set(connection, program);
  }
  return program;
}

// ---------------------------------------------------------------- PDAs

const pda = (seeds: (Buffer | Uint8Array)[], programId = PREDICT_PROGRAM_ID) =>
  PublicKey.findProgramAddressSync(seeds, programId)[0];

export const marketPda = (marketId: bigint) =>
  pda([Buffer.from("market"), new BN(marketId.toString()).toArrayLike(Buffer, "le", 8)]);
export const yesMintPda = (market: PublicKey) => pda([Buffer.from("yes_mint"), market.toBuffer()]);
export const noMintPda = (market: PublicKey) => pda([Buffer.from("no_mint"), market.toBuffer()]);
export const marketVaultPda = (market: PublicKey) => pda([Buffer.from("vault"), market.toBuffer()]);
export const lpPositionPda = (market: PublicKey, owner: PublicKey) =>
  pda([Buffer.from("lp"), market.toBuffer(), owner.toBuffer()]);
export const metadataPda = (mint: PublicKey) =>
  pda([Buffer.from("metadata"), METAPLEX_PROGRAM_ID.toBuffer(), mint.toBuffer()], METAPLEX_PROGRAM_ID);

/** A random u64 market id (PREDICT market ids are caller-chosen). */
export function randomMarketId(): bigint {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  bytes[7] &= 0x7f; // keep it positive as an i64 for readability in explorers
  // DataView, not Buffer: the browser Buffer polyfill lacks readBigUInt64LE.
  return new DataView(bytes.buffer).getBigUint64(0, true);
}

// ---------------------------------------------------------------- accounts

export interface MarketState {
  address: PublicKey;
  authority: PublicKey;
  marketId: bigint;
  collateralMint: PublicKey;
  yesMint: PublicKey;
  noMint: PublicKey;
  vault: PublicKey;
  startTs: number;
  endTs: number;
  lZero: number;
  /** Raw token units (float, from I80F48). */
  reserveYes: number;
  reserveNo: number;
  lastAccrualTs: number;
  totalLpShares: bigint;
  resolved: boolean;
  /** 0 unresolved, 1 YES, 2 NO. */
  winningSide: number;
  name: string;
}

const TWO_48 = 2 ** 48;
function fixedToNumber(raw: BN): number {
  const big = BigInt(raw.toString());
  const scale = BigInt(TWO_48);
  return Number(big / scale) + Number(big % scale) / TWO_48;
}

type RawMarket = Awaited<ReturnType<Program<PmAmm>["account"]["market"]["fetch"]>>;

export function toMarketState(address: PublicKey, m: RawMarket): MarketState {
  const nameBytes = Uint8Array.from(m.name as number[]);
  const end = nameBytes.indexOf(0);
  return {
    address,
    authority: m.authority,
    marketId: BigInt(m.marketId.toString()),
    collateralMint: m.collateralMint,
    yesMint: m.yesMint,
    noMint: m.noMint,
    vault: m.vault,
    startTs: m.startTs.toNumber(),
    endTs: m.endTs.toNumber(),
    lZero: fixedToNumber(m.lZero),
    reserveYes: fixedToNumber(m.reserveYes),
    reserveNo: fixedToNumber(m.reserveNo),
    lastAccrualTs: m.lastAccrualTs.toNumber(),
    totalLpShares: BigInt(m.totalLpShares.toString()),
    resolved: m.resolved,
    winningSide: m.winningSide,
    name: new TextDecoder().decode(end === -1 ? nameBytes : nameBytes.subarray(0, end)),
  };
}

export async function fetchMarkets(
  connection: Connection,
  addresses: PublicKey[]
): Promise<(MarketState | null)[]> {
  if (addresses.length === 0) return [];
  const program = predictProgram(connection);
  const out: (MarketState | null)[] = [];
  for (let i = 0; i < addresses.length; i += 100) {
    const chunk = addresses.slice(i, i + 100);
    const infos = await connection.getMultipleAccountsInfo(chunk, "confirmed");
    infos.forEach((info, j) => {
      if (!info || !info.owner.equals(PREDICT_PROGRAM_ID)) return out.push(null);
      try {
        const raw = program.coder.accounts.decode("market", info.data) as RawMarket;
        out.push(toMarketState(chunk[j], raw));
      } catch {
        out.push(null);
      }
    });
  }
  return out;
}

// ---------------------------------------------------------------- pricing

/** Effective liquidity at `ts` (L0 * sqrt(T - t)); 0 once expired. */
/** Every market a wallet is the authority (resolver) of. */
export async function fetchMarketsByAuthority(connection: Connection, authority: PublicKey): Promise<MarketState[]> {
  const program = predictProgram(connection);
  // Anchor adds the discriminator filter; account size varies with the name, so no dataSize filter.
  const rows = await program.account.market.all([{ memcmp: { offset: 8, bytes: authority.toBase58() } }]);
  return rows.map((r) => toMarketState(r.publicKey, r.account));
}

export function lEffAt(m: MarketState, ts: number) {
  const remaining = m.endTs - ts;
  return remaining > 0 ? m.lZero * Math.sqrt(remaining) : 0;
}

/** Spot YES price. Reserves are stored at `last_accrual_ts` liquidity. */
export function yesPrice(m: MarketState): number {
  if (m.resolved) return m.winningSide === 1 ? 1 : 0;
  const lOld = lEffAt(m, m.lastAccrualTs);
  if (lOld <= 0) return 0.5;
  return capitalPhi((m.reserveNo - m.reserveYes) / lOld);
}

/** Reserves as the program will see them after its pre-swap accrual at `ts`. */
function accruedReserves(m: MarketState, ts: number) {
  const lOld = lEffAt(m, m.lastAccrualTs);
  const lNow = lEffAt(m, ts);
  const scale = lOld > 0 ? lNow / lOld : 0;
  return { x: m.reserveYes * scale, y: m.reserveNo * scale, lEff: lNow };
}

export const isTradable = (m: MarketState, ts = nowTs()) => !m.resolved && m.endTs - ts > 5;

export function nowTs() {
  return Math.floor(Date.now() / 1000);
}

export interface BuyQuote {
  amountIn: number;
  fee: number;
  sharesOut: number;
  /** Collateral paid per share, fee included. */
  avgPrice: number;
  priceBefore: number;
  priceAfter: number;
}

/** Collateral -> YES/NO. `amountIn` raw units, fee taken off the input. */
export function quoteBuy(m: MarketState, amountIn: number, side: Side, ts = nowTs()): BuyQuote {
  const fee = Math.floor((amountIn * SWAP_FEE_BPS) / 10_000);
  const { x, y, lEff } = accruedReserves(m, ts);
  const est = estimateBuy(x, y, lEff, amountIn - fee, side);
  const toSide = (p: number) => (side === "yes" ? p : 1 - p);
  return {
    amountIn,
    fee,
    sharesOut: Math.floor(est.output),
    avgPrice: est.output > 0 ? amountIn / est.output : 0,
    priceBefore: toSide(est.priceBefore),
    priceAfter: toSide(est.priceAfter),
  };
}

export interface SellQuote {
  sharesIn: number;
  fee: number;
  amountOut: number;
  priceBefore: number;
  priceAfter: number;
}

/** YES/NO -> collateral, fee taken off the curve output. */
export function quoteSell(m: MarketState, sharesIn: number, side: Side, ts = nowTs()): SellQuote {
  const { x, y, lEff } = accruedReserves(m, ts);
  const est = estimateSell(x, y, lEff, sharesIn, side);
  const fee = Math.floor((est.output * SWAP_FEE_BPS) / 10_000);
  const toSide = (p: number) => (side === "yes" ? p : 1 - p);
  return {
    sharesIn,
    fee,
    amountOut: Math.max(0, Math.floor(est.output) - fee),
    priceBefore: toSide(est.priceBefore),
    priceAfter: toSide(est.priceAfter),
  };
}

/** Apply a slippage tolerance (bps) to a quoted output. */
export const withSlippage = (out: number, bps: number) =>
  Math.max(0, Math.floor((out * (10_000 - bps)) / 10_000));

// ---------------------------------------------------------------- instructions

const ata = (mint: PublicKey, owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);
const bn = (v: number | bigint) => new BN(v.toString());

type SwapDirection = "usdcToYes" | "usdcToNo" | "yesToUsdc" | "noToUsdc" | "yesToNo" | "noToYes";

export function swapDirection(kind: "buy" | "sell", side: Side): SwapDirection {
  if (kind === "buy") return side === "yes" ? "usdcToYes" : "usdcToNo";
  return side === "yes" ? "yesToUsdc" : "noToUsdc";
}

export async function ixInitializeMarket(
  connection: Connection,
  p: {
    authority: PublicKey;
    marketId: bigint;
    collateralMint: PublicKey;
    endTs: number;
    name: string;
    initialPriceBps: number;
  }
): Promise<TransactionInstruction> {
  const market = marketPda(p.marketId);
  const yesMint = yesMintPda(market);
  const noMint = noMintPda(market);
  return predictProgram(connection)
    .methods.initializeMarket(bn(p.marketId), bn(p.endTs), truncateUtf8(p.name, 64), p.initialPriceBps)
    .accountsStrict({
      authority: p.authority,
      market,
      collateralMint: p.collateralMint,
      yesMint,
      noMint,
      vault: marketVaultPda(market),
      yesMetadata: metadataPda(yesMint),
      noMetadata: metadataPda(noMint),
      tokenMetadataProgram: METAPLEX_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
      tokenProgram: TOKEN_PROGRAM_ID,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .instruction();
}

export async function ixDepositLiquidity(
  connection: Connection,
  p: { signer: PublicKey; market: PublicKey; collateralMint: PublicKey; amount: number | bigint }
) {
  return predictProgram(connection)
    .methods.depositLiquidity(bn(p.amount))
    .accountsStrict({
      signer: p.signer,
      market: p.market,
      collateralMint: p.collateralMint,
      vault: marketVaultPda(p.market),
      userCollateral: ata(p.collateralMint, p.signer),
      lpPosition: lpPositionPda(p.market, p.signer),
      systemProgram: SystemProgram.programId,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

/**
 * Swap on a PREDICT market. The 2% fee pays 50% to the DAO's collateral ATA
 * and 50% to the market authority's collateral ATA (omitted when the signer
 * is the authority). Both ATAs must exist: see `feeAccounts`.
 */
export async function ixSwap(
  connection: Connection,
  p: {
    signer: PublicKey;
    market: MarketState;
    direction: SwapDirection;
    amountIn: number | bigint;
    minOutput: number | bigint;
  }
) {
  const m = p.market;
  const isCreator = m.authority.equals(p.signer);
  return predictProgram(connection)
    .methods.swap({ [p.direction]: {} } as never, bn(p.amountIn), bn(p.minOutput))
    .accountsStrict({
      signer: p.signer,
      market: m.address,
      collateralMint: m.collateralMint,
      yesMint: m.yesMint,
      noMint: m.noMint,
      vault: m.vault,
      userCollateral: ata(m.collateralMint, p.signer),
      userYes: ata(m.yesMint, p.signer),
      userNo: ata(m.noMint, p.signer),
      daoUsdc: ata(m.collateralMint, PROTOCOL_DAO),
      creatorUsdc: isCreator ? null : ata(m.collateralMint, m.authority),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

/** Token accounts a swap needs to exist: [mint, owner] pairs. */
export function swapAccountOwners(m: MarketState, signer: PublicKey): [PublicKey, PublicKey][] {
  const list: [PublicKey, PublicKey][] = [
    [m.collateralMint, signer],
    [m.yesMint, signer],
    [m.noMint, signer],
    [m.collateralMint, PROTOCOL_DAO],
  ];
  if (!m.authority.equals(signer)) list.push([m.collateralMint, m.authority]);
  return list;
}

export async function ixResolveMarket(
  connection: Connection,
  p: { signer: PublicKey; market: PublicKey; side: Side }
) {
  return predictProgram(connection)
    .methods.resolveMarket((p.side === "yes" ? { yes: {} } : { no: {} }) as never)
    .accountsStrict({ signer: p.signer, market: p.market })
    .instruction();
}

/** Burns all of the signer's YES and NO and pays the winning side 1:1. */
export async function ixClaimWinnings(connection: Connection, p: { signer: PublicKey; market: MarketState }) {
  const m = p.market;
  return predictProgram(connection)
    .methods.claimWinnings(bn(0))
    .accountsStrict({
      signer: p.signer,
      market: m.address,
      collateralMint: m.collateralMint,
      yesMint: m.yesMint,
      noMint: m.noMint,
      vault: m.vault,
      userYes: ata(m.yesMint, p.signer),
      userNo: ata(m.noMint, p.signer),
      userCollateral: ata(m.collateralMint, p.signer),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

/** Burn 1 YES + 1 NO for 1 collateral. */
export async function ixRedeemPair(
  connection: Connection,
  p: { signer: PublicKey; market: MarketState; amount: number | bigint }
) {
  const m = p.market;
  return predictProgram(connection)
    .methods.redeemPair(bn(p.amount))
    .accountsStrict({
      signer: p.signer,
      market: m.address,
      collateralMint: m.collateralMint,
      yesMint: m.yesMint,
      noMint: m.noMint,
      vault: m.vault,
      userYes: ata(m.yesMint, p.signer),
      userNo: ata(m.noMint, p.signer),
      userCollateral: ata(m.collateralMint, p.signer),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

export async function ixWithdrawLiquidity(
  connection: Connection,
  p: { signer: PublicKey; market: MarketState; shares: bigint }
) {
  const m = p.market;
  return predictProgram(connection)
    .methods.withdrawLiquidity(bn(p.shares))
    .accountsStrict({
      signer: p.signer,
      market: m.address,
      collateralMint: m.collateralMint,
      yesMint: m.yesMint,
      noMint: m.noMint,
      lpPosition: lpPositionPda(m.address, p.signer),
      userYes: ata(m.yesMint, p.signer),
      userNo: ata(m.noMint, p.signer),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

/** After resolution: pay an LP its share of the pool's remaining YES / NO. */
export async function ixClaimLpResiduals(
  connection: Connection,
  p: { signer: PublicKey; market: MarketState }
) {
  const m = p.market;
  return predictProgram(connection)
    .methods.claimLpResiduals()
    .accountsStrict({
      signer: p.signer,
      market: m.address,
      yesMint: m.yesMint,
      noMint: m.noMint,
      lpPosition: lpPositionPda(m.address, p.signer),
      userYes: ata(m.yesMint, p.signer),
      userNo: ata(m.noMint, p.signer),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

export async function fetchLpShares(connection: Connection, market: PublicKey, owner: PublicKey) {
  const info = await connection.getAccountInfo(lpPositionPda(market, owner), "confirmed");
  if (!info) return 0n;
  const lp = predictProgram(connection).coder.accounts.decode("lpPosition", info.data) as { shares: BN };
  return BigInt(lp.shares.toString());
}

/** Cut a string to at most `max` UTF-8 bytes without splitting a character. */
export function truncateUtf8(s: string, max: number) {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= max) return s;
  let out = "";
  for (const ch of s) {
    if (enc.encode(out + ch + "…").length > max) break;
    out += ch;
  }
  return out + "…";
}

export const PREDICT_ERRORS: Record<number, string> = Object.fromEntries(
  (predictIdl.errors as { code: number; msg?: string; name: string }[]).map((e) => [
    e.code,
    e.msg ?? e.name,
  ])
);
