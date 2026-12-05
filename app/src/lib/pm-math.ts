// Port of the PREDICT pm-AMM pricing (Moallemi & Robinson 2024) for quotes.
// Mirrors programs/pm_amm/src/pm_math.rs in sparkfun-labs/pm-amm:
//   L_eff = L0 * sqrt(T - t),   P = Phi((y - x) / L_eff)
// All token quantities are raw base units (micro-USDC for 6 decimals).

export function phi(z: number) {
  return Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
}

export function capitalPhi(z: number) {
  if (z < -8) return 0;
  if (z > 8) return 1;
  const a1 = 0.254829592,
    a2 = -0.284496736,
    a3 = 1.421413741;
  const a4 = -1.453152027,
    a5 = 1.061405429,
    p = 0.3275911;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + p * x);
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

export function priceFromReserves(x: number, y: number, lEff: number) {
  return capitalPhi((y - x) / lEff);
}

function xyFromU(u: number, lEff: number): [number, number] {
  const base = u * capitalPhi(u) + phi(u);
  return [lEff * (base - u), lEff * base];
}

function findXFromY(yTarget: number, lEff: number) {
  let lo = -6,
    hi = 6;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (xyFromU(mid, lEff)[1] < yTarget) lo = mid;
    else hi = mid;
  }
  return xyFromU((lo + hi) / 2, lEff)[0];
}

function findYFromX(xTarget: number, lEff: number) {
  let lo = -6,
    hi = 6;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (xyFromU(mid, lEff)[0] > xTarget) lo = mid;
    else hi = mid;
  }
  return xyFromU((lo + hi) / 2, lEff)[1];
}

export type Side = "yes" | "no";

export interface SwapEstimate {
  output: number;
  priceBefore: number;
  priceAfter: number;
}

/** Collateral in -> outcome token out, before fees. */
export function estimateBuy(x: number, y: number, lEff: number, amountIn: number, side: Side): SwapEstimate {
  const priceBefore = priceFromReserves(x, y, lEff);
  if (lEff <= 0 || amountIn <= 0) return { output: 0, priceBefore, priceAfter: priceBefore };
  if (side === "yes") {
    const yn = y + amountIn;
    const xn = findXFromY(yn, lEff);
    return { output: Math.max(0, amountIn + (x - xn)), priceBefore, priceAfter: priceFromReserves(xn, yn, lEff) };
  }
  const xn = x + amountIn;
  const yn = findYFromX(xn, lEff);
  return { output: Math.max(0, amountIn + (y - yn)), priceBefore, priceAfter: priceFromReserves(xn, yn, lEff) };
}

/** Outcome token in -> collateral out, before fees. */
export function estimateSell(x: number, y: number, lEff: number, amountIn: number, side: Side): SwapEstimate {
  const priceBefore = priceFromReserves(x, y, lEff);
  if (lEff <= 0 || amountIn <= 0) return { output: 0, priceBefore, priceAfter: priceBefore };
  const clamp = (z: number) => Math.max(-5.9, Math.min(5.9, z));
  const z = clamp(((y - x) + (side === "yes" ? -amountIn : amountIn)) / lEff);
  const [xn, yn] = xyFromU(z, lEff);
  const output = side === "yes" ? y - yn : x - xn;
  return { output: Math.max(0, output), priceBefore, priceAfter: capitalPhi(z) };
}

/** Implied causality from the three conditional prices. */
export function causality(pA: number, pBGivenA: number, pBGivenNotA: number, pBDirect: number | null) {
  const impliedPB = pA * pBGivenA + (1 - pA) * pBGivenNotA;
  return {
    pA,
    pBGivenA,
    pBGivenNotA,
    lift: pBGivenA - pBGivenNotA,
    impliedPB,
    jointAB: pA * pBGivenA,
    directPB: pBDirect,
    spread: pBDirect === null ? null : pBDirect - impliedPB,
  };
}
