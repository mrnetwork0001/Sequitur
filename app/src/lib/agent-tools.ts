// Server-only: the Sequitur MCP server, for AI agents. Served over Streamable
// HTTP at /api/mcp.
//
// Every tool reads chain state; none signs or sends anything. An agent can find
// a conditional market, size a trade against the live pm-AMM pools and the
// app's own price-impact guard, and prepare it. The trade then goes to a person:
// prepare_trade returns a link that opens the trade ticket pre-filled, and only
// a signature from that person's wallet executes it. The agent never holds keys.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";
import * as z from "zod";
import { CLUSTER, RPC_URL, USDC_DECIMALS } from "./config";
import { oracleCondition } from "./bots";
import {
  branchMarket,
  buildClaims,
  buildTrade,
  impactLevel,
  maxCalmStake,
  priceImpactPp,
  quoteTrade,
  roomUsed,
  type ImpactLevel,
  type TradeInput,
} from "./flows";
import {
  EMPTY_HOLDINGS,
  hasPosition,
  loadPairView,
  loadPairViews,
  markToMarket,
  secondsToClose,
  type Holdings,
  type PairView,
} from "./pairs";
import { nowTs, type Side } from "./predict";
import { loadRounds, resolverAddress } from "./rounds-feed";
import { prepareTransaction, TxError } from "./tx";

const UNIT = 10 ** USDC_DECIMALS;
const usdc = (raw: number | bigint) => Math.round((Number(raw) / UNIT) * 100) / 100;
const pct = (p: number | null | undefined) => (p == null ? null : Math.round(p * 1000) / 10);
const iso = (ts: number) => new Date(ts * 1000).toISOString();

const STATUS_TEXT: Record<PairView["status"], string> = {
  setup: "Being set up by its creator, not tradable yet",
  open: "Open for trading",
  awaiting_a: "Trading closed, waiting for resolution",
  a_yes: "Event A resolved YES",
  a_no: "Event A resolved NO",
};

const LEVEL_TEXT: Record<ImpactLevel, string> = {
  ok: "Fine: the order barely moves the price.",
  caution: "Caution: the order moves the price noticeably. The app shows a warning.",
  confirm:
    "Large impact: the app makes the person tick an explicit risk confirmation before it will send this order. Suggest a smaller stake.",
  blocked: "Blocked: even if right, this order pays back no more than it costs. The app refuses it.",
};

function connection() {
  return new Connection(process.env.SOLANA_RPC_URL || RPC_URL, "confirmed");
}

// Every pair joined with its markets: one program scan plus batched market reads.
// Cached briefly so an agent's burst of calls costs one scan.
let pairsCache: { at: number; views: Promise<PairView[]> } | null = null;
function allPairs(): Promise<PairView[]> {
  if (!pairsCache || Date.now() - pairsCache.at > 5_000) {
    const views = loadPairViews(connection());
    views.catch(() => (pairsCache = null));
    pairsCache = { at: Date.now(), views };
  }
  return pairsCache.views;
}

async function onePair(pairId: number): Promise<PairView> {
  const view = await loadPairView(connection(), pairId);
  if (!view) throw new Error(`No pair #${pairId} on ${CLUSTER}. Use list_markets to find one.`);
  return view;
}

function wallet(address: string) {
  try {
    return new PublicKey(address);
  } catch {
    throw new Error(`"${address}" is not a Solana address`);
  }
}

function json(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

/** Runs a tool body and turns a thrown error into a tool error the agent can read. */
function tool<A>(fn: (args: A) => Promise<unknown>) {
  return async (args: A) => {
    try {
      return json(await fn(args));
    } catch (e) {
      return { content: [{ type: "text" as const, text: (e as Error).message || String(e) }], isError: true };
    }
  };
}

function marketUrl(origin: string, pairId: number) {
  return `${origin}/markets/${pairId}`;
}

function summarize(v: PairView, origin: string) {
  const cond = oracleCondition(v.a, resolverAddress());
  return {
    pair_id: v.pair.pairId,
    event_a: v.pair.eventATitle,
    event_b: v.pair.eventBTitle,
    category: v.pair.category,
    status: v.status,
    status_text: STATUS_TEXT[v.status],
    a_resolves_at: iso(v.a.endTs),
    trading_closes_in_seconds: secondsToClose(v),
    settles_by: cond
      ? `Automatically, from the on-chain Pyth ${cond.feed} price at expiry`
      : "The pair's creator, at expiry",
    prices_pct: {
      a: pct(v.prices.pA),
      b_if_a: pct(v.prices.pBGivenA),
      b_if_not_a: pct(v.prices.pBGivenNotA),
      b_direct: pct(v.prices.pB),
    },
    lift_pp: v.causality ? Math.round(v.causality.lift * 1000) / 10 : null,
    branch_depth_usdc: usdc(v.depth),
    escrowed_usdc: usdc(v.escrowed),
    listed_without_warning: v.trusted,
    url: marketUrl(origin, v.pair.pairId),
  };
}

const worldInput = z
  .enum(["if_a_yes", "if_a_no"])
  .describe("The world the trade lives in: if_a_yes = only if event A happens, if_a_no = only if it does not.");
const sideInput = z.enum(["yes", "no"]).describe("The outcome of event B being bought.");
const amountInput = z
  .number()
  .positive()
  .max(1_000_000)
  .describe("Stake in USDC, e.g. 10 for $10.");
const slippageInput = z
  .number()
  .int()
  .min(10)
  .max(500)
  .default(100)
  .describe("Slippage tolerance in basis points (100 = 1%).");

function tradeInput(a: { world: "if_a_yes" | "if_a_no"; side: Side; amount_usdc: number; slippage_bps: number }): TradeInput {
  return {
    branch: a.world === "if_a_yes" ? "yes" : "no",
    side: a.side,
    amount: Math.round(a.amount_usdc * 100) * (UNIT / 100),
    slippageBps: a.slippage_bps,
  };
}

function describeQuote(view: PairView, input: TradeInput) {
  if (view.status !== "open") throw new Error(`Pair #${view.pair.pairId} is not open: ${STATUS_TEXT[view.status]}.`);
  const market = branchMarket(view, input.branch);
  if (!market) throw new Error("That branch market is not linked yet");
  const q = quoteTrade(view, input);
  if (!q || q.sharesOut <= 0) throw new Error("Amount too small to trade");
  const level = impactLevel(q);
  const pWorld = input.branch === "yes" ? view.prices.pA : 1 - view.prices.pA;
  const calm = level === "ok" ? input.amount : maxCalmStake(view, input, input.amount);
  const world = input.branch === "yes" ? "A happens" : "A does not happen";
  return {
    quote: q,
    level,
    body: {
      pair_id: view.pair.pairId,
      trade: `Buy B ${input.side.toUpperCase()} ("${view.pair.eventBTitle}") only in the world where ${world} ("${view.pair.eventATitle}")`,
      stake_usdc: usdc(input.amount),
      fee_usdc: usdc(q.fee),
      payout_if_right_usdc: usdc(q.payoutIfRight),
      profit_if_right_usdc: usdc(q.payoutIfRight - input.amount),
      refund_if_condition_fails_usdc: usdc(q.refundIfConditionFails),
      lose_usdc_if_condition_holds_and_b_wrong: usdc(input.amount),
      avg_price_pct: pct(q.avgPrice),
      price_before_pct: pct(q.priceBefore),
      price_after_pct: pct(q.priceAfter),
      price_impact_pp: Math.round(priceImpactPp(q) * 10) / 10,
      room_to_100_used_pct: pct(roomUsed(q)),
      impact_level: level,
      impact_note: LEVEL_TEXT[level],
      largest_stake_without_warning_usdc: level === "ok" ? null : usdc(calm),
      market_odds_condition_holds_pct: pct(pWorld),
      min_shares_out: q.minSharesOut,
      slippage_bps: input.slippageBps,
    },
  };
}

export function createSequiturMcp(origin: string) {
  const server = new McpServer(
    { name: "sequitur", title: "Sequitur conditional markets", version: "1.0.0" },
    {
      instructions: [
        `Sequitur lists conditional prediction markets on Solana (${CLUSTER}), built on the PREDICT pm-AMM.`,
        'Each pair has an event A and an event B. A trade is "buy B YES (or NO) only in the world where A happens (or does not)".',
        "The stake is escrowed: if A goes the other way, the full stake comes back. If A goes the trade's way, the trade pays when B is right and loses the stake when B is wrong.",
        "Prices are probabilities (0-100%). lift_pp = P(B if A) - P(B if not A): how much the market thinks A moves B.",
        "These tools read chain state only; none of them moves funds. To trade, call quote_trade, then prepare_trade, and give the person the approve_url.",
        "The trade happens only if that person opens the link and signs with their own wallet. Never say a trade was placed until they confirm it.",
        "Respect impact_level: suggest a smaller stake when it is 'caution' or 'confirm'; 'blocked' orders cannot profit and are refused.",
        CLUSTER === "mainnet" ? "" : "This deployment runs on devnet with test USDC (no real value). New users get test USDC from the faucet in the app.",
      ]
        .filter(Boolean)
        .join("\n"),
    }
  );

  const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

  server.registerTool(
    "list_markets",
    {
      title: "List conditional markets",
      description:
        "Lists Sequitur pairs with their live prices: P(A), P(B if A), P(B if not A), the lift between them, branch depth in USDC and time left. Newest first.",
      inputSchema: {
        status: z
          .enum(["open", "all", "resolved"])
          .default("open")
          .describe("open = tradable now (default), resolved = event A has settled, all = everything."),
        query: z.string().max(80).optional().describe("Only pairs whose titles or category contain this text."),
        limit: z.number().int().min(1).max(50).default(15),
      },
      annotations: readOnly,
    },
    tool(async ({ status, query, limit }: { status: "open" | "all" | "resolved"; query?: string; limit: number }) => {
      const views = await allPairs();
      const q = query?.toLowerCase();
      const picked = views
        .filter((v) => status === "all" || (status === "open" ? v.status === "open" : v.a.resolved))
        .filter(
          (v) =>
            !q || `${v.pair.eventATitle} ${v.pair.eventBTitle} ${v.pair.category}`.toLowerCase().includes(q)
        );
      return {
        network: CLUSTER,
        matched: picked.length,
        markets: picked.slice(0, limit).map((v) => summarize(v, origin)),
      };
    })
  );

  server.registerTool(
    "get_market",
    {
      title: "Get one market",
      description:
        "Full state of one pair: both events, every price, the pm-AMM branch pools (liquidity, expiry, resolution) and how A settles.",
      inputSchema: { pair_id: z.number().int().positive() },
      annotations: readOnly,
    },
    tool(async ({ pair_id }: { pair_id: number }) => {
      const v = await onePair(pair_id);
      const pool = (m: PairView["a"] | null, label: string) =>
        m && {
          label,
          market: m.address.toBase58(),
          price_yes_pct: pct(
            m === v.a ? v.prices.pA : m === v.bGivenA ? v.prices.pBGivenA : m === v.bGivenNotA ? v.prices.pBGivenNotA : v.prices.pB
          ),
          closes_at: iso(m.endTs),
          resolved: m.resolved ? (m.winningSide === 1 ? "YES" : "NO") : null,
        };
      return {
        ...summarize(v, origin),
        causality: v.causality && {
          implied_p_b_pct: pct(v.causality.impliedPB),
          joint_a_and_b_pct: pct(v.causality.jointAB),
          direct_minus_implied_pp: v.causality.spread === null ? null : Math.round(v.causality.spread * 1000) / 10,
        },
        pools: [
          pool(v.a, "A (USDC)"),
          pool(v.bGivenA, "B if A (priced in cA_YES)"),
          pool(v.bGivenNotA, "B if not A (priced in cA_NO)"),
          pool(v.b, "B direct (USDC)"),
        ].filter(Boolean),
        accounts: {
          pair: v.pair.address.toBase58(),
          creator: v.pair.creator.toBase58(),
          escrow_vault: v.pair.vault.toBase58(),
        },
      };
    })
  );

  server.registerTool(
    "get_live_round",
    {
      title: "Get the live round",
      description:
        "Live rounds are short pairs on SOL and BTC prices that open back to back and settle within minutes from Pyth. Returns the round open now, the others still open, recent results and current Pyth prices.",
      inputSchema: {},
      annotations: readOnly,
    },
    tool(async () => {
      const r = await loadRounds();
      if (!r.enabled) return { enabled: false, note: "Live rounds are not running on this deployment." };
      const round = (x: NonNullable<typeof r.live>) => ({
        pair_id: x.pairId,
        event_a: x.a.title,
        event_b: x.b.title,
        a_closes_at: iso(x.endA),
        a_closes_in_seconds: Math.max(0, x.endA - r.now),
        b_closes_at: iso(x.endB),
        prices_pct: { a: pct(x.pA), b_if_a: pct(x.pBA), b_if_not_a: pct(x.pBNA) },
        phase: x.phase,
        a_won: x.aWon === 1 ? "YES" : x.aWon === 2 ? "NO" : null,
        b_won: x.bWon === 1 ? "YES" : x.bWon === 2 ? "NO" : null,
        url: marketUrl(origin, x.pairId),
      });
      return {
        live: r.live && round(r.live),
        also_open: r.upcoming.map(round),
        recent: r.recent.map(round),
        pyth_prices: Object.fromEntries(
          Object.entries(r.prices).map(([k, p]) => [k, { price: p.price, published_at: iso(p.publishTime) }])
        ),
      };
    })
  );

  server.registerTool(
    "quote_trade",
    {
      title: "Quote a conditional trade",
      description:
        "Prices a trade against the live pool: payout if right, refund if the condition fails, price impact and the app's impact level (ok, caution, confirm, blocked). Changes nothing.",
      inputSchema: {
        pair_id: z.number().int().positive(),
        world: worldInput,
        side: sideInput,
        amount_usdc: amountInput,
        slippage_bps: slippageInput,
      },
      annotations: readOnly,
    },
    tool(
      async (a: { pair_id: number; world: "if_a_yes" | "if_a_no"; side: Side; amount_usdc: number; slippage_bps: number }) =>
        describeQuote(await onePair(a.pair_id), tradeInput(a)).body
    )
  );

  server.registerTool(
    "prepare_trade",
    {
      title: "Prepare a trade for a person to approve",
      description: [
        "Prepares a trade for a person to approve; it does not execute anything.",
        "Returns approve_url: a link that opens the Sequitur trade ticket with this trade filled in. The trade happens only when the person opens it, checks it and signs with their wallet.",
        "With `wallet`, the transaction is also simulated for that wallet (catches a missing balance or no SOL for fees), and the unsigned transaction is returned base64-encoded for a wallet that takes one; it expires in about a minute.",
      ].join(" "),
      inputSchema: {
        pair_id: z.number().int().positive(),
        world: worldInput,
        side: sideInput,
        amount_usdc: amountInput,
        slippage_bps: slippageInput,
        wallet: z.string().max(64).optional().describe("The person's Solana address, to simulate the trade for them."),
      },
      annotations: readOnly,
    },
    tool(
      async (a: {
        pair_id: number;
        world: "if_a_yes" | "if_a_no";
        side: Side;
        amount_usdc: number;
        slippage_bps: number;
        wallet?: string;
      }) => {
        const view = await onePair(a.pair_id);
        const input = tradeInput(a);
        const { body, level } = describeQuote(view, input);
        if (level === "blocked") {
          throw new Error(`Not prepared: ${LEVEL_TEXT.blocked} ${JSON.stringify(body)}`);
        }
        const params = new URLSearchParams({
          world: input.branch,
          side: input.side,
          amount: String(input.amount / UNIT),
        });
        const out: Record<string, unknown> = {
          approve_url: `${marketUrl(origin, view.pair.pairId)}?${params}#trade`,
          next_step:
            "Give approve_url to the person. Nothing has been traded: the trade is placed only if they open the link, review it and sign with their wallet.",
          needs_risk_confirmation: level === "confirm",
          quote: body,
        };
        if (a.wallet) {
          const owner = wallet(a.wallet);
          const conn = connection();
          const { step } = await buildTrade(conn, view, owner, input);
          try {
            const prepared = await prepareTransaction(conn, owner, step.instructions);
            out.simulation = { ok: true, compute_units: prepared.units };
            out.unsigned_transaction_base64 = prepared.tx
              .serialize({ requireAllSignatures: false, verifySignatures: false })
              .toString("base64");
          } catch (e) {
            out.simulation = {
              ok: false,
              reason: e instanceof TxError ? e.message : (e as Error).message,
            };
          }
        }
        return out;
      }
    )
  );

  server.registerTool(
    "get_positions",
    {
      title: "Get a wallet's positions",
      description:
        "Every Sequitur position a wallet holds: token balances per pair, mark-to-market value at current prices, and what it can claim now. Read-only; works for any public address.",
      inputSchema: { wallet: z.string().max(64).describe("A Solana address.") },
      annotations: readOnly,
    },
    tool(async ({ wallet: address }: { wallet: string }) => {
      const owner = wallet(address);
      const conn = connection();
      const [views, accounts] = await Promise.all([
        allPairs(),
        conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }, "confirmed"),
      ]);
      const balance = new Map<string, bigint>();
      for (const { account } of accounts.value) {
        const info = account.data.parsed?.info;
        if (!info?.mint) continue;
        balance.set(info.mint, (balance.get(info.mint) ?? 0n) + BigInt(info.tokenAmount.amount));
      }
      const of = (mint: PublicKey | undefined) => (mint ? balance.get(mint.toBase58()) ?? 0n : 0n);
      const positions = [];
      let finished = 0;
      for (const v of views) {
        const h: Holdings = {
          ...EMPTY_HOLDINGS,
          usdc: of(v.pair.collateralMint),
          cYes: of(v.pair.cYesMint),
          cNo: of(v.pair.cNoMint),
          bAYes: of(v.bGivenA?.yesMint),
          bANo: of(v.bGivenA?.noMint),
          bNAYes: of(v.bGivenNotA?.yesMint),
          bNANo: of(v.bGivenNotA?.noMint),
        };
        if (!hasPosition(h)) continue;
        const claims = await buildClaims(conn, v, owner, h);
        const value = markToMarket(v, h);
        // Settled and worth nothing (the losing side of a resolved pair): count it, don't list it.
        if (v.a.resolved && claims.length === 0 && value < 1) {
          finished++;
          continue;
        }
        if (positions.length >= 25) continue;
        positions.push({
          pair_id: v.pair.pairId,
          event_a: v.pair.eventATitle,
          event_b: v.pair.eventBTitle,
          status: v.status,
          value_now_usdc: usdc(value),
          claimable_now_usdc: usdc(claims.reduce((s, c) => s + c.payout, 0)),
          claims: claims.map((c) => ({ action: c.title, detail: c.detail, usdc: usdc(c.payout) })),
          tokens: {
            ca_yes: usdc(h.cYes),
            ca_no: usdc(h.cNo),
            b_yes_if_a: usdc(h.bAYes),
            b_no_if_a: usdc(h.bANo),
            b_yes_if_not_a: usdc(h.bNAYes),
            b_no_if_not_a: usdc(h.bNANo),
          },
          url: marketUrl(origin, v.pair.pairId),
        });
      }
      const collateral = views[0]?.pair.collateralMint;
      return {
        network: CLUSTER,
        wallet: owner.toBase58(),
        usdc_balance: usdc(of(collateral)),
        positions,
        settled_positions_with_nothing_left: finished,
        note:
          positions.some((p) => p.claimable_now_usdc > 0)
            ? "Claims are made by the wallet owner from the position's page (url)."
            : undefined,
        as_of: iso(nowTs()),
      };
    })
  );

  return server;
}
