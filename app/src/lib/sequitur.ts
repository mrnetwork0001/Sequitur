// Client for the Sequitur escrow program: PDAs, pair decoding and
// instruction builders. Isomorphic (browser + node).
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Connection, PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";
import BN from "bn.js";
import sequiturIdl from "../idl/sequitur.json";
import type { Sequitur } from "../idl/sequitur";
import { SEQUITUR_PROGRAM_ID } from "./config";
import type { MarketState } from "./predict";

const READ_ONLY_WALLET = {
  publicKey: PublicKey.default,
  signTransaction: async () => {
    throw new Error("read-only");
  },
  signAllTransactions: async () => {
    throw new Error("read-only");
  },
} as unknown as AnchorProvider["wallet"];

const programCache = new WeakMap<Connection, Program<Sequitur>>();

export function sequiturProgram(connection: Connection): Program<Sequitur> {
  let program = programCache.get(connection);
  if (!program) {
    const provider = new AnchorProvider(connection, READ_ONLY_WALLET, { commitment: "confirmed" });
    program = new Program<Sequitur>(sequiturIdl as unknown as Sequitur, provider);
    programCache.set(connection, program);
  }
  return program;
}

const pda = (...seeds: (Buffer | Uint8Array)[]) =>
  PublicKey.findProgramAddressSync(seeds, SEQUITUR_PROGRAM_ID)[0];

export const registryPda = () => pda(Buffer.from("sequitur_registry"));
export const pairPda = (pairId: number | bigint) =>
  pda(Buffer.from("pair"), new BN(pairId.toString()).toArrayLike(Buffer, "le", 8));
export const cYesMintPda = (pair: PublicKey) => pda(Buffer.from("c_yes"), pair.toBuffer());
export const cNoMintPda = (pair: PublicKey) => pda(Buffer.from("c_no"), pair.toBuffer());
export const pairVaultPda = (pair: PublicKey) => pda(Buffer.from("vault"), pair.toBuffer());

export interface PairState {
  address: PublicKey;
  pairId: number;
  creator: PublicKey;
  collateralMint: PublicKey;
  marketA: PublicKey;
  cYesMint: PublicKey;
  cNoMint: PublicKey;
  vault: PublicKey;
  marketBGivenA: PublicKey;
  marketBGivenNotA: PublicKey;
  /** null when no standalone B market is linked. */
  marketB: PublicKey | null;
  linked: boolean;
  featured: boolean;
  totalSplit: bigint;
  eventATitle: string;
  eventBTitle: string;
  category: string;
}

type RawPair = Awaited<ReturnType<Program<Sequitur>["account"]["conditionalPair"]["fetch"]>>;

function toPairState(address: PublicKey, p: RawPair): PairState {
  return {
    address,
    pairId: p.pairId.toNumber(),
    creator: p.creator,
    collateralMint: p.collateralMint,
    marketA: p.marketA,
    cYesMint: p.cYesMint,
    cNoMint: p.cNoMint,
    vault: p.vault,
    marketBGivenA: p.marketBGivenA,
    marketBGivenNotA: p.marketBGivenNotA,
    marketB: p.marketB.equals(PublicKey.default) ? null : p.marketB,
    linked: p.linked,
    featured: p.featured,
    totalSplit: BigInt(p.totalSplit.toString()),
    eventATitle: p.eventATitle,
    eventBTitle: p.eventBTitle,
    category: p.category,
  };
}

export async function fetchAllPairs(connection: Connection): Promise<PairState[]> {
  const rows = await sequiturProgram(connection).account.conditionalPair.all();
  return rows.map((r) => toPairState(r.publicKey, r.account)).sort((a, b) => b.pairId - a.pairId);
}

/** The newest `count` pairs by id (one registry read plus one batched fetch), newest first. */
export async function fetchRecentPairs(connection: Connection, count: number): Promise<PairState[]> {
  const registry = await fetchRegistry(connection);
  if (!registry || registry.pairCount === 0) return [];
  const ids: number[] = [];
  for (let id = registry.pairCount; id >= 1 && ids.length < count; id--) ids.push(id);
  const addresses = ids.map(pairPda);
  const raws = await sequiturProgram(connection).account.conditionalPair.fetchMultiple(addresses);
  return raws.flatMap((raw, i) => (raw ? [toPairState(addresses[i], raw)] : []));
}

export async function fetchPair(connection: Connection, pairId: number): Promise<PairState | null> {
  const address = pairPda(pairId);
  const raw = await sequiturProgram(connection).account.conditionalPair.fetchNullable(address);
  return raw ? toPairState(address, raw) : null;
}

export async function fetchRegistry(connection: Connection) {
  const raw = await sequiturProgram(connection).account.sequiturRegistry.fetchNullable(registryPda());
  return raw ? { admin: raw.admin, pairCount: raw.pairCount.toNumber() } : null;
}

// ---------------------------------------------------------------- instructions

const ata = (mint: PublicKey, owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);
const bn = (v: number | bigint) => new BN(v.toString());

export async function ixInitializeRegistry(connection: Connection, admin: PublicKey) {
  return sequiturProgram(connection)
    .methods.initializeRegistry()
    .accountsStrict({ admin, registry: registryPda(), systemProgram: SystemProgram.programId })
    .instruction();
}

export async function ixSetFeatured(
  connection: Connection,
  p: { admin: PublicKey; pair: PublicKey; featured: boolean }
) {
  return sequiturProgram(connection)
    .methods.setFeatured(p.featured)
    .accountsStrict({ admin: p.admin, registry: registryPda(), pair: p.pair })
    .instruction();
}

/** Creates pair `pairId` (must be registry.pair_count + 1) on top of Market A. */
export async function ixCreatePair(
  connection: Connection,
  p: {
    creator: PublicKey;
    pairId: number;
    marketA: PublicKey;
    collateralMint: PublicKey;
    eventATitle: string;
    eventBTitle: string;
    category: string;
  }
) {
  const pair = pairPda(p.pairId);
  return sequiturProgram(connection)
    .methods.createPair(p.eventATitle, p.eventBTitle, p.category)
    .accountsStrict({
      creator: p.creator,
      registry: registryPda(),
      pair,
      marketA: p.marketA,
      collateralMint: p.collateralMint,
      cYesMint: cYesMintPda(pair),
      cNoMint: cNoMintPda(pair),
      vault: pairVaultPda(pair),
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .instruction();
}

export async function ixLinkMarkets(
  connection: Connection,
  p: {
    creator: PublicKey;
    pair: PublicKey;
    marketBGivenA: PublicKey;
    marketBGivenNotA: PublicKey;
    marketB: PublicKey | null;
  }
) {
  return sequiturProgram(connection)
    .methods.linkMarkets()
    .accountsStrict({
      creator: p.creator,
      pair: p.pair,
      marketBGivenA: p.marketBGivenA,
      marketBGivenNotA: p.marketBGivenNotA,
      marketB: p.marketB,
    })
    .instruction();
}

function escrowAccounts(pair: PairState, user: PublicKey) {
  return {
    user,
    pair: pair.address,
    marketA: pair.marketA,
    collateralMint: pair.collateralMint,
    vault: pair.vault,
    cYesMint: pair.cYesMint,
    cNoMint: pair.cNoMint,
    userCollateral: ata(pair.collateralMint, user),
    userCYes: ata(pair.cYesMint, user),
    userCNo: ata(pair.cNoMint, user),
    tokenProgram: TOKEN_PROGRAM_ID,
  };
}

/** Lock collateral, mint the same amount of cA_YES and cA_NO. */
export async function ixSplit(
  connection: Connection,
  p: { pair: PairState; user: PublicKey; amount: number | bigint }
) {
  return sequiturProgram(connection)
    .methods.split(bn(p.amount))
    .accountsStrict(escrowAccounts(p.pair, p.user))
    .instruction();
}

/** Burn equal cA_YES and cA_NO, release that much collateral. */
export async function ixMerge(
  connection: Connection,
  p: { pair: PairState; user: PublicKey; amount: number | bigint }
) {
  return sequiturProgram(connection)
    .methods.merge(bn(p.amount))
    .accountsStrict(escrowAccounts(p.pair, p.user))
    .instruction();
}

/** After A resolves: burn the winning conditional token for collateral 1:1. */
export async function ixRedeem(
  connection: Connection,
  p: { pair: PairState; user: PublicKey; winningMint: PublicKey; amount: number | bigint }
) {
  return sequiturProgram(connection)
    .methods.redeem(bn(p.amount))
    .accountsStrict({
      user: p.user,
      pair: p.pair.address,
      marketA: p.pair.marketA,
      collateralMint: p.pair.collateralMint,
      vault: p.pair.vault,
      winningMint: p.winningMint,
      userWinning: ata(p.winningMint, p.user),
      userCollateral: ata(p.pair.collateralMint, p.user),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

/** The conditional mint that pays out once A has resolved, or null. */
export function winningConditionalMint(pair: PairState, marketA: MarketState): PublicKey | null {
  if (!marketA.resolved) return null;
  if (marketA.winningSide === 1) return pair.cYesMint;
  if (marketA.winningSide === 2) return pair.cNoMint;
  return null;
}

export const SEQUITUR_ERRORS: Record<number, string> = Object.fromEntries(
  (sequiturIdl.errors as { code: number; msg?: string; name: string }[]).map((e) => [
    e.code,
    e.msg ?? e.name,
  ])
);
