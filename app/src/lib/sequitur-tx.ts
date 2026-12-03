// Isomorphic (browser + server) transaction builders for Sequitur.
// No Node-only imports here: this module is bundled into the client so a
// connected wallet (Phantom / Solflare) can sign trades and claims itself.
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import {
  AccountLayout,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import BN from "bn.js";
import pmAmmIdl from "../idl/pm_amm.json";
import sequiturIdl from "../idl/sequitur.json";
import type { PmAmm } from "../idl/pm_amm";
import type { Sequitur } from "../idl/sequitur";

export const PM_AMM_PROGRAM_ID = new PublicKey(pmAmmIdl.address);
export const SEQUITUR_PROGRAM_ID = new PublicKey(sequiturIdl.address);

export type TradeMode = "if_then" | "parlay";

export interface TradeParams {
  pairId: number;
  mode: TradeMode;
  amountUsdc: number;
  conditionYes: boolean;
  targetBYes: boolean;
  /** Minimum conditional B shares to accept (UI units). Defaults to no slippage guard. */
  minSharesOut?: number;
}

export type ClaimKind = "refund" | "conditional_win" | "redeem_a";

export interface ClaimAction {
  kind: ClaimKind;
  label: string;
  detail: string;
  /** Winning-token amount that will be redeemed (UI units). */
  tokens: number;
  instructions: TransactionInstruction[];
}

/** A read-only provider: enough for account fetches and `.instruction()` builds. */
function readOnlyPrograms(connection: Connection) {
  const provider = new AnchorProvider(
    connection,
    {
      publicKey: PublicKey.default,
      signTransaction: async () => {
        throw new Error("read-only provider");
      },
      signAllTransactions: async () => {
        throw new Error("read-only provider");
      },
    } as unknown as AnchorProvider["wallet"],
    { commitment: "confirmed" }
  );
  return {
    pmAmm: new Program<PmAmm>(pmAmmIdl as unknown as PmAmm, provider),
    sequitur: new Program<Sequitur>(sequiturIdl as unknown as Sequitur, provider),
  };
}

export function pmPoolPda(market: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("pool"), market.toBuffer()],
    PM_AMM_PROGRAM_ID
  )[0];
}

export function seqPairPda(pairId: number) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("conditional_pair"), new BN(pairId).toArrayLike(Buffer, "le", 8)],
    SEQUITUR_PROGRAM_ID
  )[0];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Decoded = any;

interface MarketCtx {
  key: PublicKey;
  pool: PublicKey;
  m: Decoded;
  p: Decoded;
}

async function loadPairContext(connection: Connection, pairId: number) {
  const { pmAmm, sequitur } = readOnlyPrograms(connection);
  const pairPda = seqPairPda(pairId);
  const pair: Decoded = await (sequitur.account as Decoded).conditionalPair.fetch(pairPda);
  const keys: PublicKey[] = [pair.marketA, pair.marketBGivenA, pair.marketBGivenNotA];
  const pools = keys.map(pmPoolPda);
  const [markets, poolAccs] = await Promise.all([
    (pmAmm.account as Decoded).market.fetchMultiple(keys),
    (pmAmm.account as Decoded).pool.fetchMultiple(pools),
  ]);
  const ctx = (i: number): MarketCtx => {
    if (!markets[i] || !poolAccs[i]) {
      throw new Error(`Pair #${pairId}: market ${keys[i].toBase58()} not found`);
    }
    return { key: keys[i], pool: pools[i], m: markets[i], p: poolAccs[i] };
  };
  return {
    pairPda,
    pair,
    a: ctx(0),
    bGivenA: ctx(1),
    bGivenNotA: ctx(2),
    programs: { pmAmm, sequitur },
  };
}

function ataIx(payer: PublicKey, owner: PublicKey, mint: PublicKey) {
  const ata = getAssociatedTokenAddressSync(mint, owner);
  return {
    ata,
    ix: createAssociatedTokenAccountIdempotentInstruction(payer, ata, owner, mint),
  };
}

function toRaw(ui: number) {
  return new BN(Math.max(0, Math.floor(ui * 1_000_000)));
}

/** Build every instruction for a protected IF→THEN or correlated parlay trade. */
export async function buildTradeInstructions(
  connection: Connection,
  user: PublicKey,
  params: TradeParams
): Promise<TransactionInstruction[]> {
  const { pairPda, a, bGivenA, bGivenNotA, programs } = await loadPairContext(
    connection,
    params.pairId
  );
  const b = params.conditionYes ? bGivenA : bGivenNotA;

  const usdc = ataIx(user, user, a.m.collateralMint);
  const aYes = ataIx(user, user, a.m.yesMint);
  const aNo = ataIx(user, user, a.m.noMint);
  const bYes = ataIx(user, user, b.m.yesMint);
  const bNo = ataIx(user, user, b.m.noMint);

  const amountRaw = toRaw(params.amountUsdc);
  const minB = BN.max(new BN(1), toRaw(params.minSharesOut ?? 0));

  const common = {
    user,
    pair: pairPda,
    marketA: a.key,
    poolA: a.pool,
    aCollateralReserve: a.p.collateralReserve,
    aYesMint: a.m.yesMint,
    aNoMint: a.m.noMint,
    userUsdc: usdc.ata,
    userAYes: aYes.ata,
    userANo: aNo.ata,
    collateralMint: a.m.collateralMint,
    marketB: b.key,
    poolB: b.pool,
    bCollateralReserve: b.p.collateralReserve,
    bYesReserve: b.p.yesReserve,
    bNoReserve: b.p.noReserve,
    bYesMint: b.m.yesMint,
    bNoMint: b.m.noMint,
    userBYes: bYes.ata,
    userBNo: bNo.ata,
    pmAmmProgram: PM_AMM_PROGRAM_ID,
    tokenProgram: TOKEN_PROGRAM_ID,
    collateralTokenProgram: TOKEN_PROGRAM_ID,
  };

  const main =
    params.mode === "if_then"
      ? await programs.sequitur.methods
          .tradeIfThen(amountRaw, params.conditionYes, params.targetBYes, minB)
          .accountsStrict(common)
          .instruction()
      : await programs.sequitur.methods
          .tradeParlay(amountRaw, params.conditionYes, params.targetBYes, new BN(1), minB)
          .accountsStrict({
            ...common,
            aYesReserve: a.p.yesReserve,
            aNoReserve: a.p.noReserve,
          })
          .instruction();

  return [
    ComputeBudgetProgram.setComputeUnitLimit({
      units: params.mode === "if_then" ? 600_000 : 800_000,
    }),
    aYes.ix,
    aNo.ix,
    bYes.ix,
    bNo.ix,
    main,
  ];
}

async function tokenBalances(connection: Connection, accounts: PublicKey[]) {
  const infos = await connection.getMultipleAccountsInfo(accounts);
  return infos.map((info) =>
    info && info.data.length >= AccountLayout.span
      ? Number(AccountLayout.decode(info.data).amount) / 1e6
      : 0
  );
}

/**
 * Work out what `user` can claim on a pair right now, with the instructions to do it.
 * - A resolved, user holds the winning A token (e.g. A_NO after A=NO) → refund / redeem A.
 * - A resolved and the matching branch B|outcome resolved, user holds winning B shares
 *   → one-click conditional win (B shares → A tokens → USDC).
 */
export async function buildClaimActions(
  connection: Connection,
  user: PublicKey,
  pairId: number
): Promise<ClaimAction[]> {
  const { pairPda, a, bGivenA, bGivenNotA, programs } = await loadPairContext(
    connection,
    pairId
  );
  if (!a.m.resolved) return [];

  const aOutcome: boolean = Boolean(a.m.winningOutcome);
  const branch = aOutcome ? bGivenA : bGivenNotA;

  const usdc = ataIx(user, user, a.m.collateralMint);
  const aYes = ataIx(user, user, a.m.yesMint);
  const aNo = ataIx(user, user, a.m.noMint);
  const bYes = ataIx(user, user, branch.m.yesMint);
  const bNo = ataIx(user, user, branch.m.noMint);

  const [aYesBal, aNoBal, bYesBal, bNoBal] = await tokenBalances(connection, [
    aYes.ata,
    aNo.ata,
    bYes.ata,
    bNo.ata,
  ]);

  const actions: ClaimAction[] = [];
  const winningABal = aOutcome ? aYesBal : aNoBal;

  // Conditional win: branch resolved and user holds its winning side.
  if (branch.m.resolved) {
    const bOutcome: boolean = Boolean(branch.m.winningOutcome);
    const winningBBal = bOutcome ? bYesBal : bNoBal;
    if (winningBBal > 0) {
      const ix = await programs.sequitur.methods
        .redeemConditionalWin(aOutcome)
        .accountsStrict({
          user,
          pair: pairPda,
          marketA: a.key,
          poolA: a.pool,
          aCollateralReserve: a.p.collateralReserve,
          aYesReserve: a.p.yesReserve,
          aNoReserve: a.p.noReserve,
          aYesMint: a.m.yesMint,
          aNoMint: a.m.noMint,
          userUsdc: usdc.ata,
          userAYes: aYes.ata,
          userANo: aNo.ata,
          collateralMint: a.m.collateralMint,
          marketB: branch.key,
          poolB: branch.pool,
          bCollateralReserve: branch.p.collateralReserve,
          bYesReserve: branch.p.yesReserve,
          bNoReserve: branch.p.noReserve,
          bYesMint: branch.m.yesMint,
          bNoMint: branch.m.noMint,
          userBYes: bYes.ata,
          userBNo: bNo.ata,
          pmAmmProgram: PM_AMM_PROGRAM_ID,
          tokenProgram: TOKEN_PROGRAM_ID,
          collateralTokenProgram: TOKEN_PROGRAM_ID,
        })
        .instruction();
      actions.push({
        kind: "conditional_win",
        label: "Claim conditional win",
        detail: `A=${aOutcome ? "YES" : "NO"} and B=${bOutcome ? "YES" : "NO"}: redeem ${winningBBal.toFixed(2)} winning shares (plus any winning A tokens) straight to USDC.`,
        tokens: winningBBal,
        instructions: [
          ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 }),
          usdc.ix,
          aYes.ix,
          aNo.ix,
          bYes.ix,
          bNo.ix,
          ix,
        ],
      });
      // The conditional win already redeems winning A tokens; no separate action needed.
      return actions;
    }
  }

  if (winningABal > 0) {
    const ix = await programs.pmAmm.methods
      .redeem()
      .accountsStrict({
        user,
        market: a.key,
        pool: a.pool,
        collateralReserve: a.p.collateralReserve,
        yesReserve: a.p.yesReserve,
        noReserve: a.p.noReserve,
        yesMint: a.m.yesMint,
        noMint: a.m.noMint,
        userYes: aYes.ata,
        userNo: aNo.ata,
        userCollateral: usdc.ata,
        collateralMint: a.m.collateralMint,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();
    // Holding A_NO after A=NO is exactly the IF A=YES protection leg.
    const isRefund = !aOutcome;
    actions.push({
      kind: isRefund ? "refund" : "redeem_a",
      label: isRefund ? "Claim 100% refund" : "Redeem winning A tokens",
      detail: isRefund
        ? `Condition A resolved NO: your ${winningABal.toFixed(2)} A_NO protection tokens redeem 1:1 for USDC.`
        : `Condition A resolved YES: redeem ${winningABal.toFixed(2)} A_YES tokens for USDC.`,
      tokens: winningABal,
      instructions: [usdc.ix, aYes.ix, aNo.ix, ix],
    });
  }

  return actions;
}

/** Assemble instructions into an unsigned legacy transaction ready for a wallet. */
export async function toTransaction(
  connection: Connection,
  feePayer: PublicKey,
  instructions: TransactionInstruction[]
) {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer, blockhash, lastValidBlockHeight });
  tx.add(...instructions);
  return { tx, blockhash, lastValidBlockHeight };
}

/** The user's collateral (USDC) balance for a pair, in UI units. */
export async function getPairUsdcBalance(
  connection: Connection,
  user: PublicKey,
  pairId: number
): Promise<number> {
  const { sequitur } = readOnlyPrograms(connection);
  const pair: Decoded = await (sequitur.account as Decoded).conditionalPair.fetch(
    seqPairPda(pairId)
  );
  const [bal] = await tokenBalances(connection, [
    getAssociatedTokenAddressSync(pair.collateralMint, user),
  ]);
  return bal;
}
