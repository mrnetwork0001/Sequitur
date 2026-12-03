import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PmAmm } from "../target/types/pm_amm";
import { Sequitur } from "../target/types/sequitur";
import pmAmmIdl from "../target/idl/pm_amm.json";
import sequiturIdl from "../target/idl/sequitur.json";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAccount,
  createAssociatedTokenAccountIdempotent,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import {
  ComputeBudgetProgram,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
} from "@solana/web3.js";
import BN from "bn.js";
import { assert } from "chai";

const PM_AMM_ID = new PublicKey(pmAmmIdl.address);
const SEQUITUR_ID = new PublicKey(sequiturIdl.address);

function pmMarketPda(marketId: number) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("market"), new BN(marketId).toArrayLike(Buffer, "le", 8)],
    PM_AMM_ID
  )[0];
}
function pmPoolPda(market: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("pool"), market.toBuffer()],
    PM_AMM_ID
  )[0];
}
function pmYesMint(market: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("yes_mint"), market.toBuffer()],
    PM_AMM_ID
  )[0];
}
function pmNoMint(market: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("no_mint"), market.toBuffer()],
    PM_AMM_ID
  )[0];
}
function pmLpMint(pool: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("lp_mint"), pool.toBuffer()],
    PM_AMM_ID
  )[0];
}

// Standard normal CDF approximation matching on-chain Abramowitz & Stegun
function phi(z: number): number {
  const a1 = 0.254829592,
    a2 = -0.284496736,
    a3 = 1.421413741,
    a4 = -1.453152027,
    a5 = 1.061405429,
    p = 0.3275911;
  const sign = z < 0 ? -1 : 1;
  const ax = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + p * ax);
  const y =
    1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

function marginalPriceYes(yesRaw: bigint, noRaw: bigint, Lraw: bigint): number {
  const SCALE = 1_000_000_000_000n;
  const diff = (noRaw - yesRaw) * SCALE;
  const z = Number(diff / SCALE) / Number(Lraw / SCALE);
  return phi(z);
}

async function createAndInitMarket(
  pmAmm: Program<PmAmm>,
  authority: Keypair,
  marketId: number,
  collateralMint: PublicKey,
  payerCollateral: PublicKey,
  collateralAmount: number,
  initialPriceBps: number,
  resolutionTimeUnix: number,
  title: string
) {
  const [registry] = PublicKey.findProgramAddressSync(
    [Buffer.from("registry")],
    PM_AMM_ID
  );
  const market = pmMarketPda(marketId);
  const yesMint = pmYesMint(market);
  const noMint = pmNoMint(market);
  const pool = pmPoolPda(market);
  const lpMint = pmLpMint(pool);

  await pmAmm.methods
    .createMarket(new BN(resolutionTimeUnix), title)
    .accountsStrict({
      authority: authority.publicKey,
      registry,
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
    pmAmm.provider.connection,
    authority,
    collateralMint,
    pool,
    Keypair.generate()
  );
  const payerLp = getAssociatedTokenAddressSync(lpMint, authority.publicKey);

  await pmAmm.methods
    .initializePool(new BN(collateralAmount), false, 0, initialPriceBps)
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
    lpMint,
  };
}

async function getChainTime(connection: anchor.web3.Connection): Promise<number> {
  const slot = await connection.getSlot("confirmed");
  const bt = await connection.getBlockTime(slot);
  return bt ?? Math.floor(Date.now() / 1000);
}

async function waitForChainTime(
  connection: anchor.web3.Connection,
  targetUnix: number
) {
  while (true) {
    const current = await getChainTime(connection);
    if (current >= targetUnix) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

describe("Sequitur Conditional Prediction Markets", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const pmAmm = new Program<PmAmm>(pmAmmIdl as any, provider);
  const sequitur = new Program<Sequitur>(sequiturIdl as any, provider);
  const authority = (provider.wallet as anchor.Wallet).payer;

  let usdcMint: PublicKey;
  let authUsdc: PublicKey;
  let alice: Keypair;
  let aliceUsdc: PublicKey;
  let bob: Keypair;
  let bobUsdc: PublicKey;

  let marketCounter = 0;

  before(async () => {
    alice = Keypair.generate();
    bob = Keypair.generate();
    for (const kp of [alice, bob]) {
      const sig = await provider.connection.requestAirdrop(
        kp.publicKey,
        5 * LAMPORTS_PER_SOL
      );
      await provider.connection.confirmTransaction(sig, "confirmed");
    }

    usdcMint = await createMint(
      provider.connection,
      authority,
      authority.publicKey,
      null,
      6
    );
    authUsdc = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      usdcMint,
      authority.publicKey
    );
    aliceUsdc = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      usdcMint,
      alice.publicKey
    );
    bobUsdc = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      usdcMint,
      bob.publicKey
    );

    await mintTo(
      provider.connection,
      authority,
      usdcMint,
      authUsdc,
      authority,
      50_000 * 1_000_000
    );
    await mintTo(
      provider.connection,
      authority,
      usdcMint,
      aliceUsdc,
      authority,
      1_000 * 1_000_000
    );
    await mintTo(
      provider.connection,
      authority,
      usdcMint,
      bobUsdc,
      authority,
      1_000 * 1_000_000
    );

    const [pmRegistry] = PublicKey.findProgramAddressSync(
      [Buffer.from("registry")],
      PM_AMM_ID
    );
    await pmAmm.methods
      .initializeRegistry(new BN(0))
      .accountsStrict({
        authority: authority.publicKey,
        registry: pmRegistry,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    const [seqRegistry] = PublicKey.findProgramAddressSync(
      [Buffer.from("sequitur_registry")],
      SEQUITUR_ID
    );
    await sequitur.methods
      .initializeRegistry()
      .accountsStrict({
        authority: authority.publicKey,
        registry: seqRegistry,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  });

  it("Links 4 pm-AMM markets, executes IF->THEN (100% auto-refund) & Correlated Parlay, and resolves auto-refund 1:1", async () => {
    const now = await getChainTime(provider.connection);
    const expiry = now + 20;

    // 1. Create Market A: "Fed cuts 25bps in Dec" at P(A) = 60%
    const mA = await createAndInitMarket(
      pmAmm,
      authority,
      ++marketCounter,
      usdcMint,
      authUsdc,
      5_000 * 1_000_000,
      6000,
      expiry,
      "Fed cuts rates >= 25bps"
    );

    // 2. Authority splits 1,500 USDC once on Market A to seed BOTH B|A and B|!A with 1,500 tokens each!
    const authAYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.yesMint,
      authority.publicKey
    );
    const authANo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.noMint,
      authority.publicKey
    );
    await pmAmm.methods
      .buyOutcomeTokens(new BN(1_500 * 1_000_000))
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
      .rpc();

    // 3. Create Market B | A=YES at P(B|A) = 72% and Market B | A=NO at P(B|!A) = 32%
    const mBGivenA = await createAndInitMarket(
      pmAmm,
      authority,
      ++marketCounter,
      mA.yesMint,
      authAYes,
      1_500 * 1_000_000,
      7200,
      expiry + 60,
      "SOL > $250 | Fed cuts"
    );
    const mBGivenNotA = await createAndInitMarket(
      pmAmm,
      authority,
      ++marketCounter,
      mA.noMint,
      authANo,
      1_500 * 1_000_000,
      3200,
      expiry + 60,
      "SOL > $250 | Fed holds"
    );
    const mBUncond = await createAndInitMarket(
      pmAmm,
      authority,
      ++marketCounter,
      usdcMint,
      authUsdc,
      2_000 * 1_000_000,
      5400,
      expiry + 60,
      "SOL > $250 (Standalone)"
    );

    // 4. Register ConditionalPair on Sequitur
    const [seqRegistry] = PublicKey.findProgramAddressSync(
      [Buffer.from("sequitur_registry")],
      SEQUITUR_ID
    );
    const [pairPda] = PublicKey.findProgramAddressSync(
      [
        Buffer.from("conditional_pair"),
        new BN(1).toArrayLike(Buffer, "le", 8),
      ],
      SEQUITUR_ID
    );

    await sequitur.methods
      .createConditionalPair(
        "Fed cuts rates >= 25bps",
        "SOL breaks $250 by Dec 31",
        "Macro"
      )
      .accountsStrict({
        authority: authority.publicKey,
        registry: seqRegistry,
        pair: pairPda,
        marketA: mA.market,
        marketBGivenA: mBGivenA.market,
        marketBGivenNotA: mBGivenNotA.market,
        marketBUnconditional: mBUncond.market,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    // Verify causal lift on-chain pool state
    const poolAData = await pmAmm.account.pool.fetch(mA.pool);
    const poolBAData = await pmAmm.account.pool.fetch(mBGivenA.pool);
    const poolBNotAData = await pmAmm.account.pool.fetch(mBGivenNotA.pool);
    const pA = marginalPriceYes(
      (await getAccount(provider.connection, mA.yesReserve)).amount,
      (await getAccount(provider.connection, mA.noReserve)).amount,
      BigInt(poolAData.liquidityParam.toString())
    );
    const pBGivenA = marginalPriceYes(
      (await getAccount(provider.connection, mBGivenA.yesReserve)).amount,
      (await getAccount(provider.connection, mBGivenA.noReserve)).amount,
      BigInt(poolBAData.liquidityParam.toString())
    );
    const pBGivenNotA = marginalPriceYes(
      (await getAccount(provider.connection, mBGivenNotA.yesReserve)).amount,
      (await getAccount(provider.connection, mBGivenNotA.noReserve)).amount,
      BigInt(poolBNotAData.liquidityParam.toString())
    );
    const causalLift = pBGivenA - pBGivenNotA;
    console.log(
      `  Live On-Chain Odds: P(A)=${(pA * 100).toFixed(2)}%, P(B|A)=${(pBGivenA * 100).toFixed(2)}%, P(B|!A)=${(pBGivenNotA * 100).toFixed(2)}%, Causal Lift=+${(causalLift * 100).toFixed(2)}pp`
    );
    assert.isAbove(causalLift, 0.35);

    // 5. Alice executes Protected IF A=YES -> THEN B=YES with 100 USDC (Auto-Refund if A=NO)
    const aliceAYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.yesMint,
      alice.publicKey
    );
    const aliceANo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.noMint,
      alice.publicKey
    );
    const aliceBYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mBGivenA.yesMint,
      alice.publicKey
    );
    const aliceBNo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mBGivenA.noMint,
      alice.publicKey
    );

    const tradeAmount = 100 * 1_000_000;
    const ifThenSig = await sequitur.methods
      .tradeIfThen(new BN(tradeAmount), true, true, new BN(1))
      .accountsStrict({
        user: alice.publicKey,
        pair: pairPda,
        marketA: mA.market,
        poolA: mA.pool,
        aCollateralReserve: mA.collateralReserve,
        aYesMint: mA.yesMint,
        aNoMint: mA.noMint,
        userUsdc: aliceUsdc,
        userAYes: aliceAYes,
        userANo: aliceANo,
        collateralMint: usdcMint,
        marketB: mBGivenA.market,
        poolB: mBGivenA.pool,
        bCollateralReserve: mBGivenA.collateralReserve,
        bYesReserve: mBGivenA.yesReserve,
        bNoReserve: mBGivenA.noReserve,
        bYesMint: mBGivenA.yesMint,
        bNoMint: mBGivenA.noMint,
        userBYes: aliceBYes,
        userBNo: aliceBNo,
        pmAmmProgram: PM_AMM_ID,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .preInstructions([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1_200_000 }),
      ])
      .signers([alice])
      .rpc({ commitment: "confirmed" });

    const ifThenTx = await provider.connection.getTransaction(ifThenSig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    console.log(
      `  tradeIfThen CUs consumed: ${ifThenTx?.meta?.computeUnitsConsumed}`
    );

    const aliceRefundHeld = Number(
      (await getAccount(provider.connection, aliceANo)).amount
    );
    const aliceBYesHeld = Number(
      (await getAccount(provider.connection, aliceBYes)).amount
    );
    console.log(
      `  Alice Protected IF->THEN ($100): kept ${aliceRefundHeld / 1e6} A_NO refund tokens + received ${(aliceBYesHeld / 1e6).toFixed(2)} (B_YES|A) shares`
    );
    assert.equal(
      aliceRefundHeld,
      tradeAmount,
      "Alice must keep 100% A_NO auto-refund protection"
    );
    assert.isAbove(aliceBYesHeld, tradeAmount * 1.25);

    // 5b. Slippage guard applies to the TOTAL B shares received, not just the
    // inner swap leg. Uses the authority wallet so Alice's balances are untouched.
    // authAYes / authANo were created during market setup above.
    const authBYes = await createAssociatedTokenAccountIdempotent(
      provider.connection, authority, mBGivenA.yesMint, authority.publicKey
    );
    const authBNo = await createAssociatedTokenAccountIdempotent(
      provider.connection, authority, mBGivenA.noMint, authority.publicKey
    );
    const slipTrade = (minBOut: number) =>
      sequitur.methods
        .tradeIfThen(new BN(10 * 1_000_000), true, true, new BN(minBOut))
        .accountsStrict({
          user: authority.publicKey,
          pair: pairPda,
          marketA: mA.market,
          poolA: mA.pool,
          aCollateralReserve: mA.collateralReserve,
          aYesMint: mA.yesMint,
          aNoMint: mA.noMint,
          userUsdc: authUsdc,
          userAYes: authAYes,
          userANo: authANo,
          collateralMint: usdcMint,
          marketB: mBGivenA.market,
          poolB: mBGivenA.pool,
          bCollateralReserve: mBGivenA.collateralReserve,
          bYesReserve: mBGivenA.yesReserve,
          bNoReserve: mBGivenA.noReserve,
          bYesMint: mBGivenA.yesMint,
          bNoMint: mBGivenA.noMint,
          userBYes: authBYes,
          userBNo: authBNo,
          pmAmmProgram: PM_AMM_ID,
          tokenProgram: TOKEN_PROGRAM_ID,
          collateralTokenProgram: TOKEN_PROGRAM_ID,
        })
        .preInstructions([
          ComputeBudgetProgram.setComputeUnitLimit({ units: 1_200_000 }),
        ])
        .rpc({ commitment: "confirmed" });

    let slippageReverted = false;
    try {
      await slipTrade(10_000 * 1_000_000); // impossible: 10k shares for $10
    } catch (err) {
      slippageReverted = String(err).includes("SlippageExceeded");
    }
    assert.isTrue(slippageReverted, "unreachable min_b_out must revert with SlippageExceeded");

    // $10 buys ~13.4 shares in total, but the inner swap leg alone is only ~3.4.
    // A floor of 12 shares must pass (it failed when the floor applied to the swap leg).
    const authBYesBefore = Number((await getAccount(provider.connection, authBYes)).amount);
    await slipTrade(12 * 1_000_000);
    const authSharesOut =
      Number((await getAccount(provider.connection, authBYes)).amount) - authBYesBefore;
    console.log(`  Slippage guard: $10 trade with 12-share floor filled ${(authSharesOut / 1e6).toFixed(2)} shares`);
    assert.isAtLeast(authSharesOut, 12 * 1_000_000);

    // 6. Bob executes Correlated Parlay (A=YES AND B=YES) with 100 USDC
    const bobAYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.yesMint,
      bob.publicKey
    );
    const bobANo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.noMint,
      bob.publicKey
    );
    const bobBYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mBGivenA.yesMint,
      bob.publicKey
    );
    const bobBNo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mBGivenA.noMint,
      bob.publicKey
    );

    const parlaySig = await sequitur.methods
      .tradeParlay(new BN(tradeAmount), true, true, new BN(1), new BN(1))
      .accountsStrict({
        user: bob.publicKey,
        pair: pairPda,
        marketA: mA.market,
        poolA: mA.pool,
        aCollateralReserve: mA.collateralReserve,
        aYesReserve: mA.yesReserve,
        aNoReserve: mA.noReserve,
        aYesMint: mA.yesMint,
        aNoMint: mA.noMint,
        userUsdc: bobUsdc,
        userAYes: bobAYes,
        userANo: bobANo,
        collateralMint: usdcMint,
        marketB: mBGivenA.market,
        poolB: mBGivenA.pool,
        bCollateralReserve: mBGivenA.collateralReserve,
        bYesReserve: mBGivenA.yesReserve,
        bNoReserve: mBGivenA.noReserve,
        bYesMint: mBGivenA.yesMint,
        bNoMint: mBGivenA.noMint,
        userBYes: bobBYes,
        userBNo: bobBNo,
        pmAmmProgram: PM_AMM_ID,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .preInstructions([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
      ])
      .signers([bob])
      .rpc({ commitment: "confirmed" });

    const parlayTx = await provider.connection.getTransaction(parlaySig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    console.log(
      `  tradeParlay CUs consumed: ${parlayTx?.meta?.computeUnitsConsumed}`
    );

    const bobRefundHeld = Number(
      (await getAccount(provider.connection, bobANo)).amount
    );
    const bobBYesHeld = Number(
      (await getAccount(provider.connection, bobBYes)).amount
    );
    console.log(
      `  Bob Correlated Parlay ($100): A_NO=${bobRefundHeld}, received ${(bobBYesHeld / 1e6).toFixed(2)} (B_YES|A) shares`
    );
    assert.equal(bobRefundHeld, 0);
    assert.isAbove(
      bobBYesHeld,
      aliceBYesHeld * 1.4,
      "Parlay must yield significantly more joint shares than protected mode"
    );

    // 7. Wait for Market A expiry on validator clock, resolve Market A = NO, and verify Alice claims EXACT 100.000000 USDC Auto-Refund!
    await waitForChainTime(provider.connection, expiry + 1);

    await pmAmm.methods
      .resolveMarket(false)
      .accountsStrict({
        authority: authority.publicKey,
        market: mA.market,
      })
      .rpc();

    const aliceUsdcBeforeRefund = Number(
      (await getAccount(provider.connection, aliceUsdc)).amount
    );
    await pmAmm.methods
      .redeem()
      .accountsStrict({
        user: alice.publicKey,
        market: mA.market,
        pool: mA.pool,
        collateralReserve: mA.collateralReserve,
        yesReserve: mA.yesReserve,
        noReserve: mA.noReserve,
        yesMint: mA.yesMint,
        noMint: mA.noMint,
        userYes: aliceAYes,
        userNo: aliceANo,
        userCollateral: aliceUsdc,
        collateralMint: usdcMint,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([alice])
      .rpc();

    const aliceUsdcAfterRefund = Number(
      (await getAccount(provider.connection, aliceUsdc)).amount
    );
    const refundedUsdc = aliceUsdcAfterRefund - aliceUsdcBeforeRefund;
    console.log(
      `  Condition A=NO Auto-Refund claimed by Alice: ${(refundedUsdc / 1e6).toFixed(6)} USDC`
    );
    assert.equal(
      refundedUsdc,
      tradeAmount,
      "Alice must recover 100.000000% of principal when A=NO!"
    );
  });

  it("Executes 1-click redeemConditionalWin directly into USDC when both A=YES and B=YES resolve true", async () => {
    const now = await getChainTime(provider.connection);
    const expiry = now + 18;

    const mA = await createAndInitMarket(
      pmAmm,
      authority,
      ++marketCounter,
      usdcMint,
      authUsdc,
      2_000 * 1_000_000,
      5000,
      expiry,
      "Firedancer Ships Mainnet"
    );

    const authAYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.yesMint,
      authority.publicKey
    );
    const authANo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.noMint,
      authority.publicKey
    );
    await pmAmm.methods
      .buyOutcomeTokens(new BN(1_000 * 1_000_000))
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
      .rpc();

    const mBGivenA = await createAndInitMarket(
      pmAmm,
      authority,
      ++marketCounter,
      mA.yesMint,
      authAYes,
      1_000 * 1_000_000,
      5000,
      expiry,
      "SOL TPS > 10k | Firedancer"
    );
    const mBGivenNotA = await createAndInitMarket(
      pmAmm,
      authority,
      ++marketCounter,
      mA.noMint,
      authANo,
      1_000 * 1_000_000,
      2000,
      expiry,
      "SOL TPS > 10k | No Firedancer"
    );

    const [seqRegistry] = PublicKey.findProgramAddressSync(
      [Buffer.from("sequitur_registry")],
      SEQUITUR_ID
    );
    const [pairPda] = PublicKey.findProgramAddressSync(
      [
        Buffer.from("conditional_pair"),
        new BN(2).toArrayLike(Buffer, "le", 8),
      ],
      SEQUITUR_ID
    );

    await sequitur.methods
      .createConditionalPair(
        "Firedancer Ships Mainnet",
        "SOL TPS > 10k",
        "Solana"
      )
      .accountsStrict({
        authority: authority.publicKey,
        registry: seqRegistry,
        pair: pairPda,
        marketA: mA.market,
        marketBGivenA: mBGivenA.market,
        marketBGivenNotA: mBGivenNotA.market,
        marketBUnconditional: null,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    // Alice bets $100 IF Firedancer -> THEN TPS > 10k
    const aliceAYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.yesMint,
      alice.publicKey
    );
    const aliceANo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mA.noMint,
      alice.publicKey
    );
    const aliceBYes = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mBGivenA.yesMint,
      alice.publicKey
    );
    const aliceBNo = await createAssociatedTokenAccountIdempotent(
      provider.connection,
      authority,
      mBGivenA.noMint,
      alice.publicKey
    );

    const stake = 100 * 1_000_000;
    await sequitur.methods
      .tradeIfThen(new BN(stake), true, true, new BN(1))
      .accountsStrict({
        user: alice.publicKey,
        pair: pairPda,
        marketA: mA.market,
        poolA: mA.pool,
        aCollateralReserve: mA.collateralReserve,
        aYesMint: mA.yesMint,
        aNoMint: mA.noMint,
        userUsdc: aliceUsdc,
        userAYes: aliceAYes,
        userANo: aliceANo,
        collateralMint: usdcMint,
        marketB: mBGivenA.market,
        poolB: mBGivenA.pool,
        bCollateralReserve: mBGivenA.collateralReserve,
        bYesReserve: mBGivenA.yesReserve,
        bNoReserve: mBGivenA.noReserve,
        bYesMint: mBGivenA.yesMint,
        bNoMint: mBGivenA.noMint,
        userBYes: aliceBYes,
        userBNo: aliceBNo,
        pmAmmProgram: PM_AMM_ID,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .preInstructions([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1_200_000 }),
      ])
      .signers([alice])
      .rpc();

    // Wait for expiry on validator clock, resolve BOTH A = YES and (B | A) = YES
    await waitForChainTime(provider.connection, expiry + 1);

    await pmAmm.methods
      .resolveMarket(true)
      .accountsStrict({ authority: authority.publicKey, market: mA.market })
      .rpc();
    await pmAmm.methods
      .resolveMarket(true)
      .accountsStrict({
        authority: authority.publicKey,
        market: mBGivenA.market,
      })
      .rpc();

    const usdcBefore = Number(
      (await getAccount(provider.connection, aliceUsdc)).amount
    );
    await sequitur.methods
      .redeemConditionalWin(true)
      .accountsStrict({
        user: alice.publicKey,
        pair: pairPda,
        marketA: mA.market,
        poolA: mA.pool,
        aCollateralReserve: mA.collateralReserve,
        aYesReserve: mA.yesReserve,
        aNoReserve: mA.noReserve,
        aYesMint: mA.yesMint,
        aNoMint: mA.noMint,
        userUsdc: aliceUsdc,
        userAYes: aliceAYes,
        userANo: aliceANo,
        collateralMint: usdcMint,
        marketB: mBGivenA.market,
        poolB: mBGivenA.pool,
        bCollateralReserve: mBGivenA.collateralReserve,
        bYesReserve: mBGivenA.yesReserve,
        bNoReserve: mBGivenA.noReserve,
        bYesMint: mBGivenA.yesMint,
        bNoMint: mBGivenA.noMint,
        userBYes: aliceBYes,
        userBNo: aliceBNo,
        pmAmmProgram: PM_AMM_ID,
        tokenProgram: TOKEN_PROGRAM_ID,
        collateralTokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([alice])
      .rpc();

    const usdcAfter = Number(
      (await getAccount(provider.connection, aliceUsdc)).amount
    );
    const winPayout = usdcAfter - usdcBefore;
    console.log(
      `  1-Click Conditional Win Payout ($100 stake -> A=YES & B=YES): ${(winPayout / 1e6).toFixed(2)} USDC`
    );
    assert.isAbove(
      winPayout,
      stake * 1.8,
      "Winning both A=YES and B|A=YES at ~50% should pay ~1.9x!"
    );
  });
});
