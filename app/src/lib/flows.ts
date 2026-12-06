// User flows composed from Sequitur escrow + PREDICT pm-AMM instructions.
//
// A protected trade "B = YES, if A = YES" for N USDC is one transaction:
//   split(N)  -> N cA_YES + N cA_NO
//   swap B|A  -> N cA_YES buys B|A YES (2% fee on the cA_YES leg)
// The user keeps N cA_NO, which redeems for N USDC if A resolves NO: the
// full stake comes back when the condition fails.
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { PROTOCOL_DAO } from "./config";
import type { Holdings, PairView } from "./pairs";
import {
  isTradable,
  ixClaimLpResiduals,
  ixClaimWinnings,
  ixDepositLiquidity,
  ixInitializeMarket,
  ixRedeemPair,
  ixResolveMarket,
  ixSwap,
  ixWithdrawLiquidity,
  fetchLpShares,
  marketPda,
  quoteBuy,
  quoteSell,
  swapAccountOwners,
  swapDirection,
  truncateUtf8,
  withSlippage,
  type BuyQuote,
  type MarketState,
  type Side,
} from "./predict";
import {
  cNoMintPda,
  cYesMintPda,
  fetchPair,
  fetchRegistry,
  ixCreatePair,
  ixLinkMarkets,
  ixMerge,
  ixRedeem,
  ixSplit,
  pairPda,
  winningConditionalMint,
} from "./sequitur";
import type { TxStep } from "./tx";

const ata = (mint: PublicKey, owner: PublicKey) => getAssociatedTokenAddressSync(mint, owner, true);

async function simulates(connection: Connection, payer: PublicKey, instructions: TransactionInstruction[]) {
  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: payer, recentBlockhash: blockhash }).add(...instructions);
  const sim = await connection.simulateTransaction(tx);
  return !sim.value.err;
}

/** Idempotent ATA creation for every (mint, owner) whose account is missing. */
export async function ensureAtas(
  connection: Connection,
  payer: PublicKey,
  pairs: [PublicKey, PublicKey][]
): Promise<TransactionInstruction[]> {
  const unique = new Map<string, [PublicKey, PublicKey, PublicKey]>();
  for (const [mint, owner] of pairs) {
    const address = ata(mint, owner);
    unique.set(address.toBase58(), [address, mint, owner]);
  }
  const entries = [...unique.values()];
  const infos = await connection.getMultipleAccountsInfo(entries.map((e) => e[0]), "confirmed");
  return entries
    .filter((_, i) => !infos[i])
    .map(([address, mint, owner]) =>
      createAssociatedTokenAccountIdempotentInstruction(payer, address, owner, mint)
    );
}

// ---------------------------------------------------------------- trade

export interface TradeInput {
  /** The world the trade lives in: "yes" = IF A happens, "no" = IF A does not. */
  branch: Side;
  /** The outcome of B being bought. */
  side: Side;
  /** Raw collateral units (USDC micro). */
  amount: number;
  slippageBps: number;
}

export interface TradeQuote extends BuyQuote {
  branch: Side;
  side: Side;
  /** Shares paid out (1 USDC each) if A matches the branch and B matches the side. */
  payoutIfRight: number;
  /** Paid back in full if A resolves against the branch. */
  refundIfConditionFails: number;
  minSharesOut: number;
}

export function branchMarket(view: PairView, branch: Side): MarketState | null {
  return branch === "yes" ? view.bGivenA : view.bGivenNotA;
}

export function quoteTrade(view: PairView, input: TradeInput): TradeQuote | null {
  const market = branchMarket(view, input.branch);
  if (!market || input.amount <= 0) return null;
  const q = quoteBuy(market, input.amount, input.side);
  return {
    ...q,
    branch: input.branch,
    side: input.side,
    payoutIfRight: q.sharesOut,
    refundIfConditionFails: input.amount,
    minSharesOut: withSlippage(q.sharesOut, input.slippageBps),
  };
}

// ---------------------------------------------------------------- price impact
//
// Slippage tolerance only guards against the price moving between quote and
// execution. It does nothing about an order that moves the price itself, which
// in a thin pool can turn a fair bet into one that risks everything to win a few
// percent. The ticket warns past CAUTION and asks for an explicit confirm past CONFIRM.

export const IMPACT_CAUTION_PP = 5;
export const IMPACT_CONFIRM_PP = 15;
/** Share of the distance to 100% the order uses up. Points alone miss a 91% → 100% move. */
const ROOM_CAUTION = 0.2;
const ROOM_CONFIRM = 0.5;
/** "blocked": even if right, the order pays back no more than it costs. */
export type ImpactLevel = "ok" | "caution" | "confirm" | "blocked";

/** How far the order moves the price of the side bought, in percentage points. */
export function priceImpactPp(q: Pick<BuyQuote, "priceBefore" | "priceAfter">) {
  return Math.abs(q.priceAfter - q.priceBefore) * 100;
}

/** Fraction of the remaining room to 100% that the order consumes (0–1). */
export function roomUsed(q: Pick<BuyQuote, "priceBefore" | "priceAfter">) {
  const room = 1 - q.priceBefore;
  return room <= 0 ? 1 : Math.min(1, Math.max(0, (q.priceAfter - q.priceBefore) / room));
}

export function impactLevel(q: Pick<BuyQuote, "priceBefore" | "priceAfter" | "sharesOut" | "amountIn">): ImpactLevel {
  if (q.sharesOut <= q.amountIn) return "blocked";
  const pp = priceImpactPp(q);
  const room = roomUsed(q);
  if (pp >= IMPACT_CONFIRM_PP || room >= ROOM_CONFIRM) return "confirm";
  if (pp >= IMPACT_CAUTION_PP || room >= ROOM_CAUTION) return "caution";
  return "ok";
}

/**
 * Largest stake (raw units, whole cents) up to `cap` that needs no warning.
 * Impact grows with size, so a binary search over the quote is enough.
 */
export function maxCalmStake(view: PairView, input: Omit<TradeInput, "amount">, cap: number): number {
  const ok = (amount: number) => {
    const q = quoteTrade(view, { ...input, amount });
    return !!q && q.sharesOut > 0 && impactLevel(q) === "ok";
  };
  const CENT = 10_000;
  let lo = 0;
  let hi = Math.floor(cap / CENT);
  if (hi > 0 && ok(hi * CENT)) return hi * CENT;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid * CENT)) lo = mid;
    else hi = mid;
  }
  return lo * CENT;
}

export async function buildTrade(
  connection: Connection,
  view: PairView,
  user: PublicKey,
  input: TradeInput
): Promise<{ step: TxStep; quote: TradeQuote }> {
  const market = branchMarket(view, input.branch);
  if (!market || view.status !== "open" || !isTradable(market)) {
    throw new Error("This market is not open for trading");
  }
  const quote = quoteTrade(view, input);
  if (!quote || quote.sharesOut <= 0) throw new Error("Amount too small to trade");

  const { pair } = view;
  const atas = await ensureAtas(connection, user, [
    [pair.cYesMint, user],
    [pair.cNoMint, user],
    ...swapAccountOwners(market, user),
  ]);
  const split = await ixSplit(connection, { pair, user, amount: input.amount });
  const swap = await ixSwap(connection, {
    signer: user,
    market,
    direction: swapDirection("buy", input.side),
    amountIn: input.amount,
    minOutput: quote.minSharesOut,
  });
  const label = `Buy ${input.side.toUpperCase()} on B if A = ${input.branch.toUpperCase()}`;
  return { step: { label, instructions: [...atas, split, swap] }, quote };
}

// ---------------------------------------------------------------- close / claim

export interface ClaimAction {
  key: string;
  title: string;
  detail: string;
  /** Raw collateral paid to the wallet by this action (estimate). */
  payout: number;
  step: TxStep;
}

/**
 * Sell every open branch share back to its pool, then merge the cA_YES /
 * cA_NO pairs into USDC. Only before A resolves.
 */
/** How a sale moves the price down: "confirm" / "caution" use the same thresholds as buying. */
function sellLevel(before: number, after: number): Exclude<ImpactLevel, "blocked"> {
  const pp = Math.max(0, before - after) * 100;
  const room = before > 0 ? Math.max(0, before - after) / before : 1;
  if (pp >= IMPACT_CONFIRM_PP || room >= ROOM_CONFIRM) return "confirm";
  if (pp >= IMPACT_CAUTION_PP || room >= ROOM_CAUTION) return "caution";
  return "ok";
}

export interface CloseQuote {
  /** USDC paid out now by the merge (raw units). */
  payout: number;
  /** Value of the escrow tokens left over after the merge, at P(A) (raw units). */
  leftoverValue: number;
  /** Largest price move of any sale in the close, in percentage points. */
  impactPp: number;
  level: Exclude<ImpactLevel, "blocked">;
}

/** What closing returns at current pool prices, before slippage: mirrors buildClosePosition. */
export function quoteClose(view: PairView, h: Holdings): CloseQuote | null {
  if (view.a.resolved) return null;
  let cYes = Number(h.cYes);
  let cNo = Number(h.cNo);
  let impactPp = 0;
  let level: CloseQuote["level"] = "ok";
  const rank = { ok: 0, caution: 1, confirm: 2 } as const;
  const branches: [MarketState | null, bigint, bigint, "yes" | "no"][] = [
    [view.bGivenA, h.bAYes, h.bANo, "yes"],
    [view.bGivenNotA, h.bNAYes, h.bNANo, "no"],
  ];
  for (const [market, yes, no, branch] of branches) {
    if (!market || (yes === 0n && no === 0n)) continue;
    const both = Number(yes < no ? yes : no);
    let proceeds = both;
    for (const [side, amount] of [["yes", Number(yes) - both], ["no", Number(no) - both]] as const) {
      if (amount <= 0) continue;
      const q = quoteSell(market, amount, side);
      proceeds += q.amountOut;
      impactPp = Math.max(impactPp, Math.max(0, q.priceBefore - q.priceAfter) * 100);
      const l = sellLevel(q.priceBefore, q.priceAfter);
      if (rank[l] > rank[level]) level = l;
    }
    if (branch === "yes") cYes += proceeds;
    else cNo += proceeds;
  }
  const merge = Math.min(cYes, cNo);
  const pA = view.prices.pA;
  return { payout: merge, leftoverValue: (cYes - merge) * pA + (cNo - merge) * (1 - pA), impactPp, level };
}

export async function buildClosePosition(
  connection: Connection,
  view: PairView,
  user: PublicKey,
  h: Holdings,
  slippageBps: number
): Promise<{ step: TxStep; payout: number } | null> {
  if (view.a.resolved) return null;
  const ixs: TransactionInstruction[] = [];
  let cYes = h.cYes;
  let cNo = h.cNo;
  const branches: [MarketState | null, bigint, bigint, "yes" | "no"][] = [
    [view.bGivenA, h.bAYes, h.bANo, "yes"],
    [view.bGivenNotA, h.bNAYes, h.bNANo, "no"],
  ];
  for (const [market, yes, no, branch] of branches) {
    if (!market || (yes === 0n && no === 0n)) continue;
    if (!isTradable(market)) return null;
    const both = yes < no ? yes : no;
    let proceeds = 0n;
    if (both > 0n) {
      ixs.push(await ixRedeemPair(connection, { signer: user, market, amount: both }));
      proceeds += both;
    }
    for (const [side, amount] of [
      ["yes", yes - both],
      ["no", no - both],
    ] as const) {
      if (amount <= 0n) continue;
      const q = quoteSell(market, Number(amount), side);
      const minOut = withSlippage(q.amountOut, slippageBps);
      if (minOut <= 0) continue;
      ixs.unshift(...(await ensureAtas(connection, user, swapAccountOwners(market, user))));
      ixs.push(
        await ixSwap(connection, {
          signer: user,
          market,
          direction: swapDirection("sell", side),
          amountIn: amount,
          minOutput: minOut,
        })
      );
      proceeds += BigInt(minOut);
    }
    if (branch === "yes") cYes += proceeds;
    else cNo += proceeds;
  }
  const mergeAmount = cYes < cNo ? cYes : cNo;
  if (mergeAmount > 0n) {
    ixs.push(await ixMerge(connection, { pair: view.pair, user, amount: mergeAmount }));
  }
  if (ixs.length === 0) return null;
  return { step: { label: "Close position", instructions: ixs }, payout: Number(mergeAmount) };
}

/** Every settlement action currently available for a wallet's holdings. */
export async function buildClaims(
  connection: Connection,
  view: PairView,
  user: PublicKey,
  h: Holdings
): Promise<ClaimAction[]> {
  const { pair, a } = view;
  const actions: ClaimAction[] = [];
  const winMint = winningConditionalMint(pair, a);

  if (winMint) {
    const aYes = a.winningSide === 1;
    const market = aYes ? view.bGivenA : view.bGivenNotA;
    const cWin = aYes ? h.cYes : h.cNo;
    const shareYes = aYes ? h.bAYes : h.bNAYes;
    const shareNo = aYes ? h.bANo : h.bNANo;
    const ixs: TransactionInstruction[] = [];
    let total = cWin;
    let detail: string;
    if (market?.resolved && shareYes + shareNo > 0n) {
      const won = market.winningSide === 1 ? shareYes : shareNo;
      ixs.push(await ixClaimWinnings(connection, { signer: user, market }));
      total += won;
      detail = `B resolved ${market.winningSide === 1 ? "YES" : "NO"}: winning shares pay out through the escrow`;
    } else if (shareYes + shareNo > 0n) {
      detail = "Your B position stays open until B resolves";
    } else {
      detail = aYes ? "A resolved YES" : "A resolved NO: stakes on the other branch are returned 1:1";
    }
    if (total > 0n) {
      ixs.push(await ixRedeem(connection, { pair, user, winningMint: winMint, amount: total }));
      actions.push({
        key: "settle",
        title: market?.resolved ? "Settle position" : "Redeem refund",
        detail,
        payout: Number(total),
        step: { label: "Settle", instructions: ixs },
      });
    }
    return actions;
  }

  // A unresolved: return matched cA_YES + cA_NO to USDC.
  const pairs = h.cYes < h.cNo ? h.cYes : h.cNo;
  if (pairs > 0n) {
    actions.push({
      key: "merge",
      title: "Unlock matched escrow",
      detail: "Equal cA_YES + cA_NO are worth exactly $1 per pair in any outcome; unlock them to USDC",
      payout: Number(pairs),
      step: {
        label: "Merge",
        instructions: [await ixMerge(connection, { pair, user, amount: pairs })],
      },
    });
  }
  return actions;
}

// ---------------------------------------------------------------- launch

export interface LaunchParams {
  eventATitle: string;
  eventBTitle: string;
  category: string;
  /** Use an existing PREDICT market (USDC collateral) for A instead of creating one. */
  existingMarketA?: string;
  endA: number;
  endB: number;
  priceABps: number;
  priceBGivenABps: number;
  priceBGivenNotABps: number;
  /** Raw USDC seeded into a new Market A. */
  seedA: number;
  /** Raw USDC split to seed each branch market (both receive this much). */
  seedBranch: number;
  /** Raw USDC for an optional standalone B market (0 = skip). */
  seedB: number;
  priceBBps: number;
}

/** Persisted so an interrupted launch can resume where it stopped. */
export interface LaunchState {
  params: LaunchParams;
  creator: string;
  collateralMint: string;
  marketIdA: string;
  marketIdBA: string;
  marketIdBNA: string;
  marketIdB: string;
  pairId: number | null;
  done: string[];
}

export interface LaunchStepDef {
  key: string;
  label: string;
  build: (connection: Connection, state: LaunchState) => Promise<TxStep>;
}

export function launchMarketA(state: LaunchState) {
  return state.params.existingMarketA
    ? new PublicKey(state.params.existingMarketA)
    : marketPda(BigInt(state.marketIdA));
}

export function launchSteps(state: LaunchState): LaunchStepDef[] {
  const p = state.params;
  const creator = new PublicKey(state.creator);
  const usdc = new PublicKey(state.collateralMint);
  const pairKey = () => {
    if (state.pairId === null) throw new Error("Pair not created yet");
    return pairPda(state.pairId);
  };
  const steps: LaunchStepDef[] = [];

  if (!p.existingMarketA) {
    steps.push({
      key: "market_a",
      label: "Create Market A on PREDICT",
      build: async (c) => {
        const id = BigInt(state.marketIdA);
        return {
          label: "Create Market A",
          instructions: [
            await ixInitializeMarket(c, {
              authority: creator,
              marketId: id,
              collateralMint: usdc,
              endTs: p.endA,
              name: p.eventATitle,
              initialPriceBps: p.priceABps,
            }),
            await ixDepositLiquidity(c, {
              signer: creator,
              market: marketPda(id),
              collateralMint: usdc,
              amount: p.seedA,
            }),
          ],
        };
      },
    });
  }

  steps.push({
    key: "pair",
    label: "Register the pair with the Sequitur escrow",
    build: async (c, s) => {
      const registry = await fetchRegistry(c);
      if (!registry) throw new Error("Sequitur registry is not initialized on this cluster");
      s.pairId = registry.pairCount + 1;
      return {
        label: "Create pair",
        instructions: [
          await ixCreatePair(c, {
            creator,
            pairId: s.pairId,
            marketA: launchMarketA(s),
            collateralMint: usdc,
            eventATitle: p.eventATitle,
            eventBTitle: p.eventBTitle,
            category: p.category,
          }),
        ],
      };
    },
  });

  steps.push({
    key: "split",
    label: "Escrow seed USDC into cA_YES + cA_NO",
    build: async (c, s) => {
      const pair = pairKey();
      const cYes = cYesMintPda(pair);
      const cNo = cNoMintPda(pair);
      const pairState = await fetchPair(c, s.pairId!);
      if (!pairState) throw new Error("Pair account not found");
      return {
        label: "Escrow seed",
        instructions: [
          ...(await ensureAtas(c, creator, [
            [cYes, creator],
            [cNo, creator],
            [cYes, PROTOCOL_DAO],
            [cNo, PROTOCOL_DAO],
          ])),
          await ixSplit(c, { pair: pairState, user: creator, amount: p.seedBranch }),
        ],
      };
    },
  });

  const branch = (key: "market_ba" | "market_bna", yes: boolean): LaunchStepDef => ({
    key,
    label: `Create B market for the world where A = ${yes ? "YES" : "NO"}`,
    build: async (c) => {
      const pair = pairKey();
      const mint = yes ? cYesMintPda(pair) : cNoMintPda(pair);
      const id = BigInt(yes ? state.marketIdBA : state.marketIdBNA);
      return {
        label: `Create B | A=${yes ? "YES" : "NO"}`,
        instructions: [
          await ixInitializeMarket(c, {
            authority: creator,
            marketId: id,
            collateralMint: mint,
            endTs: p.endB,
            name: `${yes ? "IF YES" : "IF NO"} · ${p.eventBTitle}`,
            initialPriceBps: yes ? p.priceBGivenABps : p.priceBGivenNotABps,
          }),
          await ixDepositLiquidity(c, {
            signer: creator,
            market: marketPda(id),
            collateralMint: mint,
            amount: p.seedBranch,
          }),
        ],
      };
    },
  });
  steps.push(branch("market_ba", true), branch("market_bna", false));

  if (p.seedB > 0) {
    steps.push({
      key: "market_b",
      label: "Create standalone B market (USDC) for the arbitrage read",
      build: async (c) => {
        const id = BigInt(state.marketIdB);
        return {
          label: "Create Market B",
          instructions: [
            await ixInitializeMarket(c, {
              authority: creator,
              marketId: id,
              collateralMint: usdc,
              endTs: p.endB,
              name: p.eventBTitle,
              initialPriceBps: p.priceBBps,
            }),
            await ixDepositLiquidity(c, {
              signer: creator,
              market: marketPda(id),
              collateralMint: usdc,
              amount: p.seedB,
            }),
          ],
        };
      },
    });
  }

  steps.push({
    key: "link",
    label: "Link the markets and open trading",
    build: async (c) => ({
      label: "Link markets",
      instructions: [
        await ixLinkMarkets(c, {
          creator,
          pair: pairKey(),
          marketBGivenA: marketPda(BigInt(state.marketIdBA)),
          marketBGivenNotA: marketPda(BigInt(state.marketIdBNA)),
          marketB: p.seedB > 0 ? marketPda(BigInt(state.marketIdB)) : null,
        }),
      ],
    }),
  });
  return steps;
}

export function newLaunchState(
  params: LaunchParams,
  creator: PublicKey,
  collateralMint: PublicKey,
  randomId: () => bigint
): LaunchState {
  return {
    params,
    creator: creator.toBase58(),
    collateralMint: collateralMint.toBase58(),
    marketIdA: randomId().toString(),
    marketIdBA: randomId().toString(),
    marketIdBNA: randomId().toString(),
    marketIdB: randomId().toString(),
    pairId: null,
    done: [],
  };
}

// ---------------------------------------------------------------- creator tools

/** Markets in a pair the wallet may resolve now (authority + past end). */
export function resolvable(view: PairView, wallet: PublicKey, now: number) {
  const can = (m: MarketState | null) =>
    !!m && !m.resolved && m.authority.equals(wallet) && now >= m.endTs;
  return {
    a: can(view.a) ? view.a : null,
    b: [view.bGivenA, view.bGivenNotA, view.b].filter((m): m is MarketState => can(m)),
  };
}

export async function buildResolveA(connection: Connection, view: PairView, wallet: PublicKey, side: Side) {
  return {
    label: `Resolve A ${side.toUpperCase()}`,
    instructions: [await ixResolveMarket(connection, { signer: wallet, market: view.a.address, side })],
  };
}

export async function buildResolveB(
  connection: Connection,
  markets: MarketState[],
  wallet: PublicKey,
  side: Side
): Promise<TxStep> {
  return {
    label: `Resolve B ${side.toUpperCase()}`,
    instructions: await Promise.all(
      markets.map((m) => ixResolveMarket(connection, { signer: wallet, market: m.address, side }))
    ),
  };
}

/**
 * Recover the wallet's liquidity from every market in the pair. Before
 * resolution: withdraw_liquidity. After: claim_lp_residuals then
 * claim_winnings (PREDICT blocks withdrawals once a market resolves).
 * Collateral paid in cA tokens is redeemed afterwards via buildClaims.
 */
export async function buildWithdrawLiquidity(
  connection: Connection,
  view: PairView,
  wallet: PublicKey
): Promise<TxStep[]> {
  const steps: TxStep[] = [];
  for (const m of [view.a, view.bGivenA, view.bGivenNotA, view.b]) {
    if (!m) continue;
    const shares = await fetchLpShares(connection, m.address, wallet);
    if (shares === 0n) continue;
    const ixs = await ensureAtas(connection, wallet, [
      [m.yesMint, wallet],
      [m.noMint, wallet],
      [m.collateralMint, wallet],
    ]);
    if (m.resolved) {
      const claim = await ixClaimLpResiduals(connection, { signer: wallet, market: m });
      // Shares stay on the position after a claim; simulate to see if anything is left.
      if (!(await simulates(connection, wallet, [...ixs, claim]))) continue;
      ixs.push(claim);
      ixs.push(await ixClaimWinnings(connection, { signer: wallet, market: m }));
    } else {
      ixs.push(await ixWithdrawLiquidity(connection, { signer: wallet, market: m, shares }));
    }
    steps.push({ label: `Liquidity · ${truncateUtf8(m.name, 32)}`, instructions: ixs });
  }
  return steps;
}
