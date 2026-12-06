// Card types and pure helpers, safe for the browser. Loading lives in card.ts (server only).

/**
 * open      still trading, marked at the pool price
 * awaiting  trading has ended, the market hasn't settled yet (still marked at the last pool price)
 * closed    the wallet sold out before settlement
 * won/lost  settled, the result is final
 * refunded  A went the other way, the escrow returned the stake
 */
export type CardKind = "open" | "awaiting" | "closed" | "won" | "lost" | "refunded";

/** The same words on the image, the share modal and the card page. */
export const KIND_COPY: Record<CardKind, { kicker: string; figure: string; tail: string }> = {
  open: { kicker: "Open position · marked to market", figure: "Unrealised P&L", tail: "so far." },
  awaiting: { kicker: "Trading closed · awaiting settlement", figure: "Unrealised P&L", tail: "pending settlement." },
  closed: { kicker: "Position closed", figure: "Realised P&L", tail: "realised." },
  won: { kicker: "Settled · paid out", figure: "Final P&L", tail: "settled." },
  lost: { kicker: "Settled", figure: "Final P&L", tail: "settled." },
  refunded: { kicker: "Condition missed · stake refunded", figure: "Returned", tail: "in full." },
};

/** The figure can still move. */
export const isLive = (k: CardKind) => k === "open" || k === "awaiting";
export type CardLeg = "bAYes" | "bANo" | "bNAYes" | "bNANo" | "cYes" | "cNo";

export interface CardData {
  wallet: string;
  pairId: number;
  cluster: string;
  eventA: string;
  eventB: string;
  category: string;
  kind: CardKind;
  /** The position the wallet mainly held. */
  leg: CardLeg;
  /** "a" = traded the world where A happens, "n" = the world where it doesn't, null = traded A itself. */
  world: "a" | "n" | null;
  /** How A resolved, when it has. */
  aOutcome: "yes" | "no" | null;
  /** USDC, whole units. */
  cost: number;
  received: number;
  value: number;
  pnl: number;
  /** Probability of the held outcome: average fill at entry, and now (0–1); null when unknown. */
  pEntry: number | null;
  pNow: number | null;
  firstTime: number;
  lastTime: number;
  /** End of the holding period: now while live, the exit for a closed position, trading end for a settled one. */
  heldUntil: number;
  lastSignature: string;
  /** P&L over time for the sparkline, whole USDC. */
  series: { t: number; pnl: number }[];
  generatedAt: number;
}

/** Short label for the held position. */
export function legLabel(leg: CardLeg) {
  switch (leg) {
    case "bAYes": return { side: "YES", where: "if A happens" };
    case "bANo": return { side: "NO", where: "if A happens" };
    case "bNAYes": return { side: "YES", where: "if A doesn’t" };
    case "bNANo": return { side: "NO", where: "if A doesn’t" };
    case "cYes": return { side: "YES", where: "on A" };
    case "cNo": return { side: "NO", where: "on A" };
  }
}

export function cardPath(wallet: string, pairId: number) {
  return `/card/${wallet}/${pairId}`;
}

export function cardImagePath(wallet: string, pairId: number, opts: { theme?: "dark" | "light"; version?: string } = {}) {
  const q = new URLSearchParams();
  if (opts.theme === "light") q.set("theme", "light");
  if (opts.version) q.set("v", opts.version.slice(0, 16));
  const qs = q.toString();
  return `/api/card/${wallet}/${pairId}${qs ? `?${qs}` : ""}`;
}

const money = (v: number) => `$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function signedMoney(v: number) {
  return `${v >= 0 ? "+" : "−"}${money(v)}`;
}

/** One line for a post that links the card. */
export function cardText(c: CardData) {
  const cond = c.world === "n" ? `if not ${c.eventA}, then ${c.eventB}` : c.world === "a" ? `if ${c.eventA}, then ${c.eventB}` : c.eventA;
  const { side } = legLabel(c.leg);
  const share = c.cost > 0 ? `${Math.abs((c.pnl / c.cost) * 100).toFixed(1)}%` : "";
  const sign = c.pnl >= 0 ? "+" : "−";
  // "Up" and "Down" already carry the direction; the settled forms keep the sign.
  const plain = `${money(c.pnl)}${share ? ` (${share})` : ""}`;
  const amount = `${sign}${money(c.pnl)}${share ? ` (${sign}${share})` : ""}`;
  const lead = {
    open: c.pnl >= 0 ? `Up ${plain}` : `Down ${plain}`,
    awaiting: `${c.pnl >= 0 ? "Up" : "Down"} ${plain}, awaiting settlement,`,
    closed: `Closed ${amount}`,
    won: `Settled ${amount}`,
    lost: `Settled ${amount}`,
    refunded: `Condition missed, so ${money(c.cost)} came back in full`,
  }[c.kind];
  return `${lead} on a conditional market: ${cond}, ${side}.${c.cluster === "mainnet" ? "" : ` (${c.cluster}, test funds)`}`;
}
