export interface PoolSnapshot {
  marketAddress: string;
  poolAddress: string;
  yesMint: string;
  noMint: string;
  yesReserve: string;
  noReserve: string;
  collateralReserve: string;
  collateralMint: string;
  yesReserveAmount: number;
  noReserveAmount: number;
  collateralAmount: number;
  liquidityParamRaw: string;
  priceYes: number;
  priceNo: number;
  resolved: boolean;
  winningOutcome: boolean;
  resolutionTime: number;
  feeBps: number;
  isDynamic: boolean;
  title: string;
}

export interface ConditionalPairView {
  pairId: number;
  pairAddress: string;
  category: string;
  eventATitle: string;
  eventBTitle: string;
  collateralMint: string;
  totalProtectedVolume: number;
  totalParlayVolume: number;
  tradeCount: number;
  marketA: PoolSnapshot;
  marketBGivenA: PoolSnapshot;
  marketBGivenNotA: PoolSnapshot;
  marketBUnconditional: PoolSnapshot | null;
  causality: {
    pA: number;
    pBGivenA: number;
    pBGivenNotA: number;
    causalLift: number;
    impliedPB: number;
    directPB: number | null;
    bayesArbSpread: number | null;
    lpCapitalEfficiency: number;
  };
  userBalances?: {
    aYes: number;
    aNo: number;
    bGivenAYes: number;
    bGivenANo: number;
    bGivenNotAYes: number;
    bGivenNotANo: number;
  };
}

export interface ClusterOverview {
  online: boolean;
  rpcUrl: string;
  slot: number;
  blockTime: number;
  sequiturProgramId: string;
  pmAmmProgramId: string;
  /** Address whose balances are reported: the connected wallet, or the server demo wallet. */
  traderAddress: string;
  walletMode: "connected" | "demo";
  cluster: "localnet" | "devnet" | "custom";
  traderSol: number;
  traderUsdc: number;
  usdcMint: string;
  pairs: ConditionalPairView[];
}

export interface QuadrantPayoff {
  label: string;
  conditionMet: boolean;
  targetMet: boolean;
  payoutUsdc: number;
  netPnlUsdc: number;
  roiPct: number;
  status: "WIN" | "REFUND" | "LOSS";
}

export interface TradeQuote {
  mode: "if_then" | "parlay";
  stakeUsdc: number;
  conditionYes: boolean;
  targetBYes: boolean;
  condStakeDeployed: number;
  refundTokensKept: number;
  sharesOut: number;
  effectiveEntryPrice: number;
  impliedMultiplier: number;
  jointProbability: number;
  priceImpactBps: number;
  postTradeProbB: number;
  quadrants: QuadrantPayoff[];
}
