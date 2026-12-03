import type { PoolSnapshot, QuadrantPayoff, TradeQuote } from "./types";

const SCALE_BIG = BigInt("1000000000000");
const INV_SQRT_2PI = 1 / Math.sqrt(2 * Math.PI);

/** Standard normal CDF via Abramowitz & Stegun (error < 7.5e-8, mirrors on-chain gaussian.rs). */
export function phi(z: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const sign = z < 0 ? -1 : 1;
  const ax = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + p * ax);
  const y =
    1 -
    ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

/** Standard normal PDF. */
export function pdf(z: number): number {
  return Math.exp(-0.5 * z * z) * INV_SQRT_2PI;
}

/** Beasley-Springer-Moro rational inverse normal CDF. */
export function phiInv(p: number): number {
  const clamped = Math.min(0.9999, Math.max(0.0001, p));
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687,
    138.357751867269, -30.66479806614716, 2.506628277459239,
  ];
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866,
    66.80131188771972, -13.28068155288572,
  ];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    0.007784695709041462, 0.3224671290700398, 2.445134137142996,
    3.754408661907416,
  ];
  const pl = 0.02425;
  const ph = 1 - pl;

  if (clamped < pl) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped > ph) {
    const q = Math.sqrt(-2 * Math.log(1 - clamped));
    return -(
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  const q = clamped - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) *
      q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

/** Marginal YES probability P = Phi((y - x) / L) from raw micro-token reserves and scaled L. */
export function pmAmmPriceYes(
  yesReserveMicro: number,
  noReserveMicro: number,
  liquidityRawStr: string
): number {
  try {
    const Lbig = BigInt(liquidityRawStr);
    if (Lbig === BigInt(0)) return 0.5;
    const xScaled = BigInt(Math.round(yesReserveMicro)) * SCALE_BIG;
    const yScaled = BigInt(Math.round(noReserveMicro)) * SCALE_BIG;
    const diff = Number((yScaled - xScaled) / SCALE_BIG);
    const Lnum = Number(Lbig / SCALE_BIG);
    if (!Number.isFinite(diff) || !Number.isFinite(Lnum) || Lnum <= 0) {
      return 0.5;
    }
    return Math.min(0.9999, Math.max(0.0001, phi(diff / Lnum)));
  } catch {
    return 0.5;
  }
}

/** Newton-Raphson solver on Paradigm pm-AMM Gaussian invariant (matches programs/pm_amm/src/math/invariant.rs). */
export function simSwapOut(
  yesReserveUsdc: number,
  noReserveUsdc: number,
  liquidityUsdc: number,
  amountInUsdc: number,
  isYesToNo: boolean
): { outUsdc: number; nextYes: number; nextNo: number; nextPriceYes: number } {
  if (amountInUsdc <= 0 || liquidityUsdc <= 0) {
    return {
      outUsdc: 0,
      nextYes: yesReserveUsdc,
      nextNo: noReserveUsdc,
      nextPriceYes: phi((noReserveUsdc - yesReserveUsdc) / Math.max(liquidityUsdc, 1e-6)),
    };
  }

  const x = yesReserveUsdc;
  const y = noReserveUsdc;
  const L = liquidityUsdc;

  if (isYesToNo) {
    const xFix = x + amountInUsdc;
    let yGuess = Math.max(1e-6, y - amountInUsdc * 0.5);
    for (let i = 0; i < 50; i++) {
      const d = yGuess - xFix;
      const z = d / L;
      const F = d * phi(z) + L * pdf(z) - yGuess;
      const dF = phi(z) - 1;
      if (Math.abs(F) < 1e-10 || Math.abs(dF) < 1e-12) break;
      yGuess = Math.max(1e-7, yGuess - F / dF);
    }
    const outUsdc = Math.max(0, y - yGuess);
    return {
      outUsdc,
      nextYes: xFix,
      nextNo: yGuess,
      nextPriceYes: phi((yGuess - xFix) / L),
    };
  } else {
    const yFix = y + amountInUsdc;
    let xGuess = Math.max(1e-6, x - amountInUsdc * 0.5);
    for (let i = 0; i < 50; i++) {
      const d = yFix - xGuess;
      const z = d / L;
      const F = d * phi(z) + L * pdf(z) - yFix;
      const dF = -phi(z);
      if (Math.abs(F) < 1e-10 || Math.abs(dF) < 1e-12) break;
      xGuess = Math.max(1e-7, xGuess - F / dF);
    }
    const outUsdc = Math.max(0, x - xGuess);
    return {
      outUsdc,
      nextYes: xGuess,
      nextNo: yFix,
      nextPriceYes: phi((yFix - xGuess) / L),
    };
  }
}

export function liquidityUsdcFromPool(pool: PoolSnapshot): number {
  try {
    return Number(BigInt(pool.liquidityParamRaw) / SCALE_BIG) / 1e6;
  } catch {
    return Math.max(pool.collateralAmount, 1);
  }
}

export function computeCausalityMetrics(
  pA: number,
  pBGivenA: number,
  pBGivenNotA: number,
  directPB: number | null
) {
  const causalLift = pBGivenA - pBGivenNotA;
  const impliedPB = pA * pBGivenA + (1 - pA) * pBGivenNotA;
  const bayesArbSpread = directPB !== null ? directPB - impliedPB : null;
  return {
    pA,
    pBGivenA,
    pBGivenNotA,
    causalLift,
    impliedPB,
    directPB,
    bayesArbSpread,
    lpCapitalEfficiency: 2.0,
  };
}

/** Exact client-side quote matching Sequitur's on-chain `trade_if_then` & `trade_parlay` CPIs. */
export function quoteConditionalTrade(params: {
  mode: "if_then" | "parlay";
  stakeUsdc: number;
  conditionYes: boolean;
  targetBYes: boolean;
  marketA: PoolSnapshot;
  marketBCond: PoolSnapshot;
  eventAShort?: string;
  eventBShort?: string;
}): TradeQuote {
  const {
    mode,
    stakeUsdc,
    conditionYes,
    targetBYes,
    marketA,
    marketBCond,
  } = params;
  const feeA = marketA.feeBps / 10_000;
  const feeB = marketBCond.feeBps / 10_000;
  const LA = liquidityUsdcFromPool(marketA);
  const LB = liquidityUsdcFromPool(marketBCond);

  const condMinted = Math.max(0, stakeUsdc * (1 - feeA));
  let condStakeDeployed = condMinted;
  let refundTokensKept = condMinted;

  if (mode === "parlay") {
    refundTokensKept = 0;
    const swapA = simSwapOut(
      marketA.yesReserveAmount,
      marketA.noReserveAmount,
      LA,
      condMinted,
      !conditionYes
    );
    condStakeDeployed = condMinted + swapA.outUsdc;
  }

  const bMinted = Math.max(0, condStakeDeployed * (1 - feeB));
  const swapB = simSwapOut(
    marketBCond.yesReserveAmount,
    marketBCond.noReserveAmount,
    LB,
    bMinted,
    !targetBYes
  );
  const sharesOut = bMinted + swapB.outUsdc;

  const pBranchA = conditionYes ? marketA.priceYes : marketA.priceNo;
  const pBranchB = targetBYes ? marketBCond.priceYes : marketBCond.priceNo;
  const postTradeProbB = targetBYes
    ? swapB.nextPriceYes
    : 1 - swapB.nextPriceYes;
  const jointProbability = pBranchA * pBranchB;
  const effectiveEntryPrice = sharesOut > 0 ? stakeUsdc / sharesOut : 1;
  const impliedMultiplier = stakeUsdc > 0 ? sharesOut / stakeUsdc : 0;
  const spotRef = mode === "if_then" ? pBranchB : jointProbability;
  const priceImpactBps = Math.max(
    0,
    Math.round((effectiveEntryPrice - spotRef) * 10_000)
  );

  const condLabel = conditionYes ? "A = YES" : "A = NO";
  const notCondLabel = conditionYes ? "A = NO" : "A = YES";
  const targetLabel = targetBYes ? "B = YES" : "B = NO";
  const notTargetLabel = targetBYes ? "B = NO" : "B = YES";

  const makeRow = (
    label: string,
    conditionMet: boolean,
    targetMet: boolean,
    payoutUsdc: number,
    status: "WIN" | "REFUND" | "LOSS"
  ): QuadrantPayoff => {
    const netPnlUsdc = payoutUsdc - stakeUsdc;
    const roiPct = stakeUsdc > 0 ? (netPnlUsdc / stakeUsdc) * 100 : 0;
    return {
      label,
      conditionMet,
      targetMet,
      payoutUsdc,
      netPnlUsdc,
      roiPct,
      status,
    };
  };

  const refundPay = mode === "if_then" ? refundTokensKept : 0;
  const refundStatus = mode === "if_then" ? "REFUND" : "LOSS";

  const quadrants: QuadrantPayoff[] = [
    makeRow(`${condLabel}  &  ${targetLabel}`, true, true, sharesOut, "WIN"),
    makeRow(`${condLabel}  &  ${notTargetLabel}`, true, false, 0, "LOSS"),
    makeRow(
      `${notCondLabel}  &  ${targetLabel}`,
      false,
      true,
      refundPay,
      refundStatus
    ),
    makeRow(
      `${notCondLabel}  &  ${notTargetLabel}`,
      false,
      false,
      refundPay,
      refundStatus
    ),
  ];

  return {
    mode,
    stakeUsdc,
    conditionYes,
    targetBYes,
    condStakeDeployed,
    refundTokensKept,
    sharesOut,
    effectiveEntryPrice,
    impliedMultiplier,
    jointProbability,
    priceImpactBps,
    postTradeProbB,
    quadrants,
  };
}
