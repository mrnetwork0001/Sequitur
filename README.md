# Sequitur

**Conditional prediction markets on Solana: trade B in the world where A happens, and if A doesn't happen, the escrow returns your stake in full.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Solana devnet](https://img.shields.io/badge/Solana-devnet-9945FF.svg)](https://explorer.solana.com/address/7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp?cluster=devnet)
[![Anchor 0.31.1](https://img.shields.io/badge/Anchor-0.31.1-1f6feb.svg)](Anchor.toml)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.5-000000.svg)](app/package.json)

Every Sequitur pair prices one event, B, twice: once in the world where A happens and once in the world where it doesn't. All prices come from the official PREDICT pm-AMM (an automated market maker built for prediction markets, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`). Sequitur adds one small Anchor escrow program that splits USDC 1:1 into two "world" tokens, cA_YES and cA_NO, which those markets use as collateral. The headline number is the **lift**, P(B|A) − P(B|¬A): how much the market thinks A moves B. *A wrong condition costs nothing: if your world never arrives, the token you kept redeems 1:1 for the stake.*

Built for the Solana Perps & Prediction Markets Hackathon (December 2026), PREDICT pm-AMM bounty.

| | |
| --- | --- |
| **Status** | Devnet only. Test tokens with no value. Not audited. |
| **App** | [onsequitur.vercel.app](https://onsequitur.vercel.app) |
| **Demo video (3 min)** | [youtube.com/watch?v=IoES4ImRyOU](https://www.youtube.com/watch?v=IoES4ImRyOU) |
| **Technical walkthrough (5 min)** | [youtube.com/watch?v=vwUiaVV-P20](https://www.youtube.com/watch?v=vwUiaVV-P20) |
| **Escrow program (devnet)** | [`7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp`](https://explorer.solana.com/address/7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp?cluster=devnet) |
| **Code** | [github.com/mrnetwork0001/Sequitur](https://github.com/mrnetwork0001/Sequitur) |
| **Docs** | [onsequitur.vercel.app/docs](https://onsequitur.vercel.app/docs) (13 pages, also in this repo under `app/src/app/docs`) |
| **AI agents (MCP)** | `https://onsequitur.vercel.app/api/mcp`, see [docs/agents](https://onsequitur.vercel.app/docs/agents) |
| **Telegram** | [@OnSequiturBot](https://t.me/OnSequiturBot): live rounds, alerts and the app inside Telegram, signed in the Solflare app |

**Judges, start here.** Open [onsequitur.vercel.app/markets/5](https://onsequitur.vercel.app/markets/5): a pair that ran end to end on devnet with no manual step. The resolver bot's key created it, the keeper bot kept it coherent, and every market settled from Pyth prices ([transactions below](#a-real-run-pair-5-end-to-end)). No wallet is needed to read it. Then open the landing page: when the bots are funded, a **live round** card shows a pair that settles within minutes, and its **Try a live round, free** link (`/markets/<id>?try=1`) connects a browser test wallet and funds it from the faucet in one tap. AI agents can trade it too: Claude, Codex, Cursor, Grok or Antigravity connect to the [MCP server](#ai-agents-mcp) and prepare a trade that the person signs, and [@OnSequiturBot](https://t.me/OnSequiturBot) brings rounds and signing (Solflare app) into Telegram.

![The Sequitur landing page: "If A, then B. Trade what follows." with a live round card counting down and its prices in both worlds](docs/images/landing.png)

---

## Contents

- [The problem](#the-problem)
- [How it works](#how-it-works)
- [Try it](#try-it)
- [Features](#features)
- [Architecture](#architecture)
  - [On-chain program](#on-chain-program)
  - [Off-chain: the app](#off-chain-the-app)
  - [HTTP API](#http-api)
  - [Off-chain: the bots](#off-chain-the-bots)
  - [Who holds which key](#who-holds-which-key)
- [A real run: pair #5, end to end](#a-real-run-pair-5-end-to-end)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Running the bots](#running-the-bots)
- [Deployment](#deployment)
- [Testing](#testing)
- [Security model and limitations](#security-model-and-limitations)
- [What's real and what's simulated](#whats-real-and-whats-simulated)
- [Roadmap](#roadmap)
- [Tech stack](#tech-stack)
- [Contributing](#contributing)
- [Credits and third-party marks](#credits-and-third-party-marks)
- [License](#license)

---

## The problem

Many questions people want to trade are conditional: *if the Fed cuts, does the S&P close higher? If SOL is above $X on Friday, is BTC above $Y?* A plain market on B can't answer them, because its price blends every world, including the ones you don't care about.

Building a conditional market by hand has three problems:

1. **You pay for worlds you don't care about.** Buying B outright prices B across both outcomes of A. If you only have a view on B *given* A, you over-pay for the part of the price that comes from ¬A.
2. **A wrong condition usually loses money.** In a naive setup, if A doesn't happen your "B if A" position is just a position that resolves however it resolves. There is no clean way to say "void my bet if A doesn't happen".
3. **The two worlds can't be compared.** Without two separate, tradable prices for B|A and B|¬A, there is no market estimate of how much A moves B.

Sequitur's answer is conditional collateral. One USDC becomes one cA_YES and one cA_NO. B is listed twice on PREDICT: once collateralized in cA_YES (it only has value if A happens) and once in cA_NO (only if A doesn't). Trading "B if A" spends cA_YES and keeps cA_NO untouched. If A doesn't happen, cA_NO is the winning token and redeems 1:1, so the full stake comes back with no fee and no price risk.

## How it works

```mermaid
flowchart LR
  U["1 USDC"] -- "split" --> Y["1 cA_YES<br/>pays 1 USDC if A happens"]
  U -- "split" --> N["1 cA_NO<br/>pays 1 USDC if A doesn't"]
  Y -- "collateral of" --> BA["PREDICT market<br/>B if A"]
  N -- "collateral of" --> BNA["PREDICT market<br/>B if not A"]
  A["PREDICT Market A<br/>in USDC"] -. "its winning_side picks<br/>which cA token redeems" .-> R["redeem 1:1<br/>for USDC"]
  Y -.-> R
  N -.-> R
```

1. **Split.** `sequitur::split(N)` moves N USDC into the pair's vault and mints N cA_YES and N cA_NO to the trader.
2. **Swap.** In the same transaction, the app swaps the cA token of the chosen world for B YES or B NO shares on PREDICT. PREDICT's 2% swap fee (`SWAP_FEE_BPS = 200` in `app/src/lib/config.ts`) applies to this leg only.
3. **Hold.** The other world's token stays in the wallet untouched. It is the refund leg.
4. **Settle.** When Market A resolves, its `winning_side` decides which cA token redeems 1:1 (`redeem` in `programs/sequitur/src/instructions/escrow.rs`). If you traded the world that happened, B shares pay out in cA tokens, which redeem for USDC. If you traded the other world, your untouched refund leg redeems for the full stake.

Every pair shows:

| Number | Meaning | Source |
| --- | --- | --- |
| P(A) | YES price of Market A | PREDICT pm-AMM state, `yesPrice` in `app/src/lib/predict.ts` |
| P(B\|A), P(B\|¬A) | YES prices of the two branch markets | same |
| **Lift** | P(B\|A) − P(B\|¬A) | `causality()` in `app/src/lib/pm-math.ts` |
| Implied P(B) | P(A)·P(B\|A) + P(¬A)·P(B\|¬A) | same |
| Gap | Standalone B price minus implied P(B), when a pair lists B on its own | same; the keeper bot trades it back |
| Depth | Branch pools valued in USDC: cA_YES pool weighted by P(A), cA_NO pool by 1 − P(A) | `buildView` in `app/src/lib/pairs.ts` |

### A protected trade, end to end

```mermaid
sequenceDiagram
  autonumber
  actor T as Trader
  participant UI as Trade ticket
  participant W as Wallet
  participant S as Sequitur escrow
  participant P as PREDICT B-if-A market
  participant A as PREDICT Market A

  T->>UI: world A happens, side B YES, stake N USDC
  UI->>UI: quoteTrade, impactLevel, minSharesOut
  UI->>W: one transaction, simulated first
  W->>S: split(N), N USDC into the vault
  S-->>W: N cA_YES and N cA_NO
  W->>P: swap N cA_YES for B YES, with a minimum output
  Note over P: PREDICT takes 2 percent on this leg only
  P-->>W: B YES shares
  Note over W: the N cA_NO refund leg stays in the wallet
  A->>A: Market A resolves
  alt A resolves YES
    W->>P: claim_winnings after B resolves, 1 cA_YES per winning share
    W->>S: redeem cA_YES 1:1 for USDC
  else A resolves NO
    W->>S: redeem N cA_NO for N USDC, the full stake
  end
```

**The escrow invariant.** Before A resolves: vault USDC = cA_YES supply = cA_NO supply. After A resolves: vault USDC = the winning token's supply. Matched cA_YES + cA_NO can be merged back to USDC at any time. On 2026-12-06 all 11 devnet pairs satisfied it, checked by reading each vault and both mints (for pair #5, settled YES: vault 560,000,000 = cA_YES supply 560,000,000 raw units; for the settled live round #11, A resolved NO: vault 0 = cA_NO supply 0).

## Try it

| What | Where | Wallet needed? |
| --- | --- | --- |
| **Read two worlds.** P(A), B in each world, the lift, implied P(B), escrow volume and branch depth. The market page adds "B in each world", the outcome matrix, "Lift over time" and a table of the underlying PREDICT accounts with each market's resolver. | `/markets`, then any row. `/markets/6` is an open pair whose A and B are Pyth price conditions (A ends 2026-12-08 23:36 UTC). | No |
| **Quote a trade.** Type a stake into the ticket: average price, shares, payout in each outcome, fee and price impact update live. | `/markets/6`, type `500` | No to quote; the warning box and **Use $X instead** appear once connected |
| **Trade a live round.** A short Pyth-settled pair the resolver bot keeps open. A closes about 6 minutes after launch at the fastest, B one minute later. | Landing page card, or the banner on `/markets`. `?try=1` connects and funds a test wallet. | A test wallet is created for you |
| **See the refund.** Pair #5's A settled YES, so every stake placed in the "if A doesn't" world redeems 1:1. | `/markets/5` | No |
| **Watch the autopilot.** Keeper and resolver panels and the lift chart, all read back from on-chain memos. | `/markets/6`, or the landing page `#autopilot` section | No |
| **Launch a pair.** Create and seed every market from your wallet in 5 to 7 approvals. | `/launch`, **Fill quick test pair** | Yes |
| **Share a result.** A 1200×630 card built from chain data. | `/card/<wallet>/<pairId>` | No |
| **Read the docs.** | `/docs` | No |

## Features

### Trading

![Pair #6 on devnet: P(A) 36%, B if A 93.2%, B if not A 23.3%, a lift of +69.9 points, the outcome matrix, the lift over time and the trade ticket filled in for $5 on B YES if A happens](docs/images/market.png)

- **Two worlds, one ticket.** Pick a world (A happens, or A doesn't) and a side of B. One transaction does `split(N)` and a PREDICT swap (`buildTrade` in `app/src/lib/flows.ts`). The ticket shows average price, shares, payout if right, the refund if the condition fails, the fee and the price impact.
- **Slippage tolerance.** 0.5%, 1% or 2%, default 1% (`SLIPPAGE = [50, 100, 200]` in `app/src/components/TradeTicket.tsx`). Every swap carries a minimum output that PREDICT enforces.
- **Price-impact guard on buying.** Slippage only covers the price moving between quote and execution; the guard covers an order that moves the price itself (`impactLevel` in `app/src/lib/flows.ts`):

  | Level | Trigger | What the ticket does |
  | --- | --- | --- |
  | `ok` | under 5 pp and under 20% of the room to 100% | buy normally |
  | `caution` | 5 pp or more, or 20% of the room | warning, plus **Use $X instead**: the largest stake that stays `ok` (`maxCalmStake`, binary search over the quote in whole cents) |
  | `confirm` | 15 pp or more, or 50% of the room | the buy button is locked until the risk box is ticked for that exact order |
  | `blocked` | shares out ≤ stake | refused: even a win pays back no more than the cost |

  "Room" catches a move like 91% to 100% that looks small in points but leaves almost no upside.
- **Close guard.** **Close position** (before A resolves) sells open branch shares back to their pools, uses PREDICT `redeem_pair` for matched YES + NO shares, and merges matched cA_YES + cA_NO into USDC, all in one transaction (`buildClosePosition`). `quoteClose` previews the payout, the value of leftover escrow tokens at P(A), and the largest price move of any sale; `sellLevel` applies the same 5 pp / 15 pp and 20% / 50% thresholds, and a `confirm` close needs an explicit tick in `app/src/components/PositionPanel.tsx`.
- **Settle and refund.** After resolution, **Settle position** or **Redeem refund** bundles PREDICT's `claim_winnings` with Sequitur's `redeem` (`buildClaims`).
- **Transaction modal.** Every wallet flow shows each step and what it waits on (preparing, approve in your wallet, confirming), and links the result on the explorer.
- **Simulate first.** Every transaction is simulated at 1.4M compute units before the wallet is asked; a failure is shown as a decoded program error and the wallet never sees it. A passing transaction gets a compute limit of 1.5× the units used plus 50,000 (`prepareTransaction` in `app/src/lib/tx.ts`).

### The refund escrow

- `split`, `merge` and `redeem` are the only instructions that move money, and each payout is matched by a burn in the same instruction. There is no admin withdraw and no fee.
- `link_markets` only accepts a B-if-A market collateralized in the pair's cA_YES and a B-if-not-A market collateralized in cA_NO, both with the pair creator as their PREDICT authority, so one party answers "did B happen" in both worlds.
- `redeem` reads `winning_side` from Market A's own account. Sequitur has no resolution logic of its own. Details in [On-chain program](#on-chain-program).

### Launching a pair

A form at `/launch` creates and seeds every market from your wallet, one approval per step (`launchSteps` in `app/src/lib/flows.ts`):

```mermaid
flowchart TB
  subgraph L1["Condition A, pick one"]
    direction LR
    MA["Create Market A<br/>one approval"]
    EA["Existing PREDICT market<br/>USDC, unresolved"]
    PA["Pyth price condition<br/>the resolver creates it"]
  end
  subgraph L2["Escrow and branches, one approval each"]
    direction LR
    P1["create_pair"] --> P2["split the seed<br/>cA_YES + cA_NO"] --> P3["B if A<br/>in cA_YES"] --> P4["B if not A<br/>in cA_NO"] --> P5["standalone B<br/>optional, USDC"] --> P6["link_markets<br/>trading opens"]
  end
  L1 -- "then" --> L2
```

- **Limits.** Titles up to 96 bytes and category up to 24 (`MAX_TITLE_LEN`, `MAX_CATEGORY_LEN` in `programs/sequitur/src/constants.rs`; the form offers a fixed category list). Markets must run at least 5 minutes plus a 30 second margin (`MIN_DURATION = 300` in `app/src/components/LaunchView.tsx`; PREDICT's own `InvalidMarketDuration` error reads "must be 5 min ≤ d ≤ 30 days"). Opening prices between 1% and 99%. At least 10 USDC of liquidity per seeded market. B ends no earlier than A. These are form checks; the program itself only enforces the string limits and the collateral and authority rules.
- **Resumable.** Progress is saved per wallet, so an interrupted launch picks up at the next step.
- **Pyth price conditions.** "SOL/USD above $X at expiry" (also BTC/USD and ETH/USD, above or below). `POST /api/oracle/condition` has the resolver key create and seed Market A (50 test USDC on devnet, 500 on localnet), then the form continues as if you had picked that market as an existing A. The resolver bot settles it from Pyth. The option appears only when the server holds the resolver key and the cluster is not mainnet.
- **Quick test pair.** Off mainnet, **Fill quick test pair** fills a pair that ends within minutes so settlement can be watched end to end.

### Autopilot bots

One long-lived Node process (`npm run bots`, `app/scripts/bots.mts`) runs three loops. None holds user funds.

- **Coherence keeper** (every 20 s). For each open pair that lists a standalone B market, it compares B's price to the implied blend. When the gap reaches 1.5 pp (`KEEPER_THRESHOLD = 0.015` in `app/src/lib/bots.ts`), it bisects PREDICT's quote for the trade size that lands on the blend, sells inventory it already holds first, caps buys at `KEEPER_MAX_USDC` (60 on devnet, 500 on localnet), uses 1% slippage, and posts a `fix` memo with the gap before and after in the same transaction. It posts an `obs` price snapshot after a fix or every 60 s on localnet and 120 s elsewhere (up to 20 open pairs per snapshot).
- **Pyth resolver** (every 15 s). For unresolved markets past expiry whose PREDICT authority is the resolver and whose name parses as `SOL|BTC|ETH/USD above|below $X` (`parseCondition`), it reads the Pyth `PriceUpdateV2` account. If the price was published at or after expiry, it resolves with `resolve_market` and a `res` memo carrying the price, publish time and account read. If no post-expiry price lands within `PYTH_GRACE_SECONDS` (1,200 s), it resolves from the latest price and flags the memo `st: 1`.
- **Live rounds** (every 10 s). See below.

Every bot action carries an SPL Memo `sequitur:{json}` in the same transaction. The app reads the keeper's last 300 and the resolver's last 100 transactions back (`app/src/hooks/useBotLog.ts`, polled every 20 s and paused while the tab is hidden) to draw the keeper and oracle panels and the lift chart.

### Live rounds

A third loop keeps a short Pyth-settled pair open at all times, so a visitor can place a trade and see it settle within minutes. A round is an ordinary pair whose category is `Live round` and whose creator is the resolver key (`isRoundPair` in `app/src/lib/rounds.ts`).

```mermaid
sequenceDiagram
  autonumber
  participant L as Rounds loop
  participant Y as Pyth accounts
  participant P as PREDICT
  participant S as Sequitur escrow
  participant R as Resolver loop

  loop every 10 s
    L->>S: read the newest 40 pairs, keep Live round pairs by the resolver
    opt the newest open round has 75 s or less left
      alt resolver SOL under ROUND_MIN_SOL
        L->>L: pause, warn at most every 10 minutes
      else enough SOL
        L->>Y: read SOL, BTC, ETH and keep feeds published in the last 300 s
        L->>P: create Market A, strike at the live price, opens at 50 percent
        L->>S: create_pair and split the branch seed
        L->>P: create B if A at 60 percent and B if not A at 40 percent
        L->>S: link_markets
      end
    end
    L->>P: for settled rounds, claim LP residuals and winnings
    L->>S: redeem the winning cA token back to USDC
  end
  R->>P: settles A at expiry and both B markets one minute later, from Pyth
```

- **Shape.** A is "FEED above $<live price> at expiry", B the same for the next fresh feed, rotating through the feeds (SOL → BTC → ETH → SOL). The strike is the live price at the precision the title prints, so A starts as a coin flip. There is no standalone B market, so the keeper leaves rounds alone. Opening prices are 50% / 60% / 40% (P(A) / P(B|A) / P(B|¬A)).
- **Timing.** A closes `ROUND_MINUTES` (6) after launch when the resolver holds at least `ROUND_FAST_SOL` (5 SOL), or `ROUND_SLOW_MINUTES` (30) after launch below that. The B markets close 60 s after A. The next round launches when the newest open one has `ROUND_LEAD_SECONDS` (75) left. PREDICT refuses markets shorter than five minutes (`ROUND_MIN_SECONDS = 300` in `app/src/lib/rounds.ts`), which is why the fastest round is 6 minutes.
- **Freshness.** Only feeds published within `ROUND_FRESH_SECONDS` (300) are used, because a round settles on the feed's next update after expiry. With fewer than two fresh feeds the loop waits.
- **Recycling.** Once a round's A and both branch markets have resolved, the loop claims the resolver's LP residuals and winnings on each market (`claim_lp_residuals`, `claim_winnings`) and redeems the winning cA token, so the seed USDC returns to the resolver. A failed recycle is not retried until the bots restart.
- **Cost.** Each launch locks SOL rent in accounts that are never closed: PREDICT has no close instruction (its IDL lists none) and neither does Sequitur. See the [cost table](#live-round-costs).
- **Off switch.** `ROUNDS=off`. Off on mainnet unless set.
- **In the UI.** `GET /api/rounds` (`app/src/app/api/rounds/route.ts`) serves the round to show now (open, with at least 45 s left), other open rounds and the last five results with the Pyth prices they settle on. `useRounds` (`app/src/hooks/useRounds.ts`) polls it every 5 s and runs a once-a-second countdown in chain time. `app/src/components/LiveRound.tsx` draws the landing card (countdown, both conditions against the live Pyth price, odds, recent results), the landing ticker and the in-app banner on `/markets` and on `/today` for wallets with positions.

### Test wallet and one-tap try

- **Test wallet** (`app/src/lib/test-wallet.ts`). A keypair generated in the browser and saved in `localStorage` under `sequitur:test-wallet:<cluster>`, so it survives refreshes and disconnects (the stock burner adapter makes a new key on every connect). It replaces the earlier burner wallet. Offered only off mainnet (`DEMO_FEATURES` in `app/src/lib/config.ts`). The connect modal labels it "Free, no install · key saved in this browser".
- **`?try=1`** (`app/src/components/TestDrive.tsx`). Any URL inside the app shell (`/markets`, `/markets/<id>`, `/portfolio`, `/launch`, `/today`, `/more`) with `?try=1` connects the test wallet if no wallet was chosen before, and calls the faucet if the wallet holds under 5 USDC. A wallet the visitor chose earlier (Phantom, Solflare) is kept. Does nothing on mainnet.
- **Faucet.** **Get test USDC** in the header calls `POST /api/faucet`. On devnet it requests a 1 SOL airdrop, falls back to 0.02 SOL from the deployment's faucet wallet for wallets under 0.01 SOL, and forwards the wallet to PREDICT's devnet faucet, which its error text says allows one request per wallet per hour. On localnet it airdrops 2 SOL and mints 5,000 USDC.

### Share cards

- A wallet's result on one pair as a 1200×630 image (`/api/card/<wallet>/<pairId>`, `?theme=light`, `?format=json`) and a page with Open Graph and X previews (`/card/<wallet>/<pairId>`).
- Built from chain data only (`app/src/lib/card.ts`): the URL carries just the wallet and the pair number, so a card can't claim a result that didn't happen.
- Six states (`KIND_COPY` in `app/src/lib/card-shared.ts`): open, awaiting settlement, closed, won, lost, and refunded ("Condition missed · stake refunded"). Cards from test clusters say "test funds".
- Offered after every trade (**View card** in the transaction modal) and on the portfolio. Rendered with `next/og` and the Geist and Newsreader fonts in `app/assets/fonts/` (`app/src/lib/card-image.tsx`).

### Portfolio and P&L

- `/portfolio` lists positions across pairs at mark-to-market value, claimable amounts, **Claim all**, closed positions and a P&L chart.
- P&L is rebuilt from the wallet's own transactions (token balances before and after each one, last 400 signatures) and valued at the keeper's on-chain price snapshots (`loadWalletEvents`, `computePnl` in `app/src/lib/pnl.ts`). No server database, no sign-up.
- Charts (lift over time with keeper fixes as markers, and portfolio P&L) use TradingView Lightweight Charts 5.3, themed to the app (`app/src/components/charts/TimeChart.tsx`, `app/src/components/PnlChart.tsx`).

### AI agents (MCP)

![The landing page's AI agents section: Claude, Codex, Cursor, Grok and Antigravity logos, copyable MCP setup for each client, and the three steps (agent reads, agent prepares, you sign)](docs/images/agents.png)

- **An MCP server at `/api/mcp`** (`app/src/lib/agent-tools.ts`, `app/src/app/api/mcp/route.ts`). Streamable HTTP, stateless, no key. Claude Code: `claude mcp add --transport http sequitur https://onsequitur.vercel.app/api/mcp`. Codex: `codex mcp add sequitur --url https://onsequitur.vercel.app/api/mcp`. Antigravity: `{ "mcpServers": { "sequitur": { "serverUrl": "https://onsequitur.vercel.app/api/mcp" } } }` in its MCP config. Cursor: the same URL under `mcpServers` in `~/.cursor/mcp.json`. Grok: `{ "type": "mcp", "server_label": "sequitur", "server_url": "…/api/mcp" }` in the xAI API request's `tools`. The Claude apps and other clients take the same URL as a custom connector.
- **Six read-only tools.** `list_markets`, `get_market`, `get_live_round`, `quote_trade`, `prepare_trade`, `get_positions`. They reuse the ticket's own quote, price-impact and trade-building code, so an agent sees the numbers a person would see, including the impact level and the largest stake that needs no warning.
- **A person signs every trade.** `prepare_trade` returns `approve_url`, a link that opens the trade ticket filled in (`/markets/<id>?world=yes&side=no&amount=5`). Nothing executes until that person reviews it and signs with their own wallet; the impact guard applies as usual and `blocked` orders are refused. Given a wallet address, it also simulates the trade for that wallet and returns the unsigned transaction.
- Docs: `/docs/agents`.

### Telegram bot and Mini App

- **Bot** (`app/scripts/tg-bot.mts`, pm2 `sequitur-tg` on the VPS): `/round` with one-tap $5 trades, `/markets`, `/alerts` (new live rounds and their results), `/watch <address>` (a position resolves or has something to collect), `/positions`, `/demo` (the demo film, also sent on `/start`; set `TG_DEMO_VIDEO` to an mp4 under 50 MB, uploaded once and then reused by file id). It holds no key and reads no RPC: data comes from `/api/rounds` and the MCP server. `--preview` prints its messages without Telegram.
- **Mini App** at `/tg`: the full app inside Telegram. The entry reads Telegram's start parameter (bot deep links such as `m66-y-y-500` open the ticket filled in) and hands over to the normal pages.
- **Signing through the Solflare mobile app.** No wallet extension exists inside Telegram, so a wallet adapter (`app/src/lib/tg/solflare-adapter.ts`) uses Solflare's deeplinks: `/api/tg/solflare` builds the connect and `signAndSendTransaction` links, Solflare answers at `/tg/return`, which decrypts it and reopens the Mini App with `t.me/<bot>?startapp=<token>`. The server derives the per-request encryption key from a secret and the request id, so it stores nothing (`app/src/lib/tg/relay.ts`). A sent trade is also picked up from the chain by its blockhash, so the app confirms it even when Telegram does not reopen the page. Also offered: Solflare's browse link (the app inside Solflare's own browser) and the test wallet.
- Docs: `/docs/telegram`.

### Mobile

- Under 900 px wide (`PHONE_QUERY` in `app/src/components/mobile/MobileKit.tsx`) the app shows a bottom nav: Today, Markets, Portfolio, Launch, More.
- **`/today`** answers "what do I do now?" with one action card chosen by a priority ladder (connect and try a live round, collect a settled payout, and so on), then lists your positions and the markets closing soonest.
- **`/more`** holds wallet actions, the faucet, appearance, and links to the docs and explainers.
- **`/app`** sends phones to `/today` and wider windows to `/markets`, decided after mount so the server never guesses the screen size. `/today` and `/more` redirect wide windows to `/markets`.

### Docs, landing page and backdrop

- **Docs** at `/docs`: 13 pages in four groups (Getting started, The product, Build, Trust), defined in `app/src/components/docs/nav.ts`: welcome, how it works, trading and the refund, price-impact guard, portfolio and P&L, share cards, launching a pair, autopilot, HTTP API, AI agents (MCP), Telegram bot and Mini App, self-hosting and deployment, limits and FAQ. Numbers the docs quote are imported from the code where the code exports them (`app/src/components/docs/facts.ts`).
- **Landing page** (`/`): header links AI agents, Mechanism, Live pairs, Autopilot, Docs, Markets. Near the top, `#agents` shows Claude, Codex, Cursor, Grok and Antigravity using the MCP server, with copyable setup for each and the Telegram bot; the hero links to it. Sections include the mechanism (`#mechanism`), interactive two-worlds sliders (`#worlds`), a payoff tree (`#payoffs`), live pairs read from the chain (`#markets`), the escrow invariant (`#escrow`), the autopilot (`#autopilot`), risks and trust (`#honest`) and a FAQ (`#faq`).
- **Backdrop.** `SiteBackdrop` (`app/src/components/SiteBackdrop.tsx`) draws `ForkField` (`app/src/components/ForkField.tsx`) behind every page: a grid that warms under the pointer and stakes that fork into two worlds and resolve. Quieter in the app and docs.
- **Theme.** Light and dark, toggled in the header; the theme is set before first paint (`app/src/lib/theme.ts`).

## Architecture

Four layers:

- **The chain.** Solana devnet holds the PREDICT pm-AMM, the Sequitur escrow, Pyth's price accounts and the bots' memo log.
- **The app.** One Next.js 16 app in `app/`. Pages build and simulate every user transaction in the browser; the wallet signs it. Six API routes cover the faucet, Pyth reads, live rounds, bot addresses, the Pyth condition launcher and share cards.
- **The bots.** One long-lived Node process runs the keeper, the resolver and the live-rounds loop.
- **No database.** Positions, P&L, bot history, rounds and share cards are all rebuilt from chain data.

```mermaid
flowchart LR
  subgraph People["People"]
    direction TB
    TR["Traders<br/>Phantom, Solflare, test wallet"]
    CR["Pair creators"]
  end

  subgraph App["Next.js 16 app, root app/"]
    direction TB
    UI["Pages<br/>/markets, /portfolio, /launch,<br/>/today, /card, /docs"]
    LIB["Isomorphic libraries<br/>lib/flows, lib/predict,<br/>lib/sequitur, lib/pnl, lib/rounds"]
    API["API routes<br/>faucet, pyth, rounds, bots,<br/>oracle/condition, card"]
    UI --> LIB
  end

  subgraph Bots["Bots, an always-on machine"]
    direction TB
    KEEP["Coherence keeper<br/>every 20 s"]
    RES["Pyth resolver<br/>every 15 s"]
    RND["Live rounds<br/>every 10 s"]
  end

  subgraph Chain["Solana devnet"]
    direction TB
    SEQ["Sequitur escrow<br/>7ZXC...zFKp"]
    PM["PREDICT pm-AMM<br/>GV1F...N16y"]
    PY["Pyth PriceUpdateV2<br/>SOL, BTC, ETH"]
    MEMO["SPL Memo log<br/>fix, obs, res"]
    SEQ -- "reads Market A" --> PM
  end

  FAU["PREDICT devnet faucet<br/>mock USDC"]

  TR --> UI
  CR --> UI
  LIB -- "wallet-signed: split + swap,<br/>merge, redeem" --> SEQ
  LIB -- "wallet-signed: swaps, claims,<br/>launch, resolve" --> PM
  LIB -. "reads accounts and memos" .-> MEMO
  API -- "resolver key:<br/>create Pyth Market A" --> PM
  API -. "reads" .-> PY
  API -- "forwards request" --> FAU
  KEEP -- "keeper key: swap on B<br/>plus fix and obs memos" --> PM
  RES -- "resolver key: resolve_market<br/>plus res memo" --> PM
  RES -. "reads at expiry" .-> PY
  RND -- "resolver key: launch rounds,<br/>recycle seed liquidity" --> SEQ
  RND -. "reads strikes" .-> PY
```

### On-chain program

`programs/sequitur` is an Anchor 0.31.1 program. It reads PREDICT `Market` accounts through `declare_program!(pm_amm)` and the official IDL in `idls/pm_amm.json`; `Account<Market>` checks those accounts are owned by the PREDICT program. Sequitur has no pricing code and holds no pools.

#### Instructions

| Instruction | Signer | What it does | Checks (error) |
| --- | --- | --- | --- |
| `initialize_registry` | admin (payer) | Creates the global registry; the signer becomes the curation admin | PDA can be created only once |
| `set_featured(featured)` | registry admin | Features or unfeatures a pair in the app. Never touches funds | `NotAdmin` |
| `create_pair(event_a_title, event_b_title, category)` | creator (payer) | Creates the pair, its cA_YES and cA_NO mints (decimals = collateral decimals, mint authority = pair PDA) and its USDC vault (authority = pair PDA) on an open PREDICT Market A. Permissionless | Market A unresolved (`ConditionAlreadyResolved`), Market A collateral = the given mint (`CollateralMismatch`), string lengths (`StringTooLong`) |
| `link_markets` | pair creator | Records B-if-A, B-if-not-A and an optional standalone B. One time | creator only (`NotCreator`), not yet linked (`AlreadyLinked`), B-if-A in cA_YES (`InvalidBranchACollateral`), B-if-not-A in cA_NO (`InvalidBranchNotACollateral`), standalone B in the pair collateral (`InvalidUnconditionalCollateral`), both branches' PREDICT authority = creator (`BranchAuthorityMismatch`), branches distinct from each other and from Market A (`DuplicateMarkets`) |
| `split(amount)` | user | Moves `amount` collateral into the vault, mints `amount` cA_YES and `amount` cA_NO | `amount > 0` (`ZeroAmount`), Market A unresolved (`ConditionAlreadyResolved`) |
| `merge(amount)` | user | Burns `amount` of each cA token, releases `amount` collateral. Allowed at any time | `ZeroAmount`, vault holds enough (`InsufficientVault`) |
| `redeem(amount)` | user | After A resolves, burns `amount` of the winning cA token, pays `amount` collateral | `ZeroAmount`, A resolved (`ConditionNotResolved`), known side (`InvalidWinningSide`), token is the winner (`NotWinningToken`), `InsufficientVault` |

The escrow accounts for `split`, `merge` and `redeem` are pinned to the pair with `address =` constraints (Market A, collateral mint, vault, both cA mints), and the user's token accounts must be owned by the signer. `split` does not require the pair to be linked; the launch flow splits the seed before the branch markets exist.

#### Accounts and PDAs

| Account | Seeds | Size | Fields |
| --- | --- | --- | --- |
| `SequiturRegistry` | `["sequitur_registry"]` | 49 bytes | `admin`, `pair_count`, `bump` |
| `ConditionalPair` | `["pair", pair_id as u64 LE]`, `pair_id = pair_count + 1` | 543 bytes | `pair_id`, `creator`, `collateral_mint`, `market_a`, `c_yes_mint`, `c_no_mint`, `vault`, `market_b_given_a`, `market_b_given_not_a`, `market_b`, `linked`, `featured`, `total_split`, `event_a_title` (≤ 96), `event_b_title` (≤ 96), `category` (≤ 24), `bump` |
| cA_YES mint | `["c_yes", pair]` | SPL mint | authority = pair PDA |
| cA_NO mint | `["c_no", pair]` | SPL mint | authority = pair PDA |
| Vault | `["vault", pair]` | SPL token account | mint = collateral, authority = pair PDA |

Sizes are from the devnet accounts (`getProgramAccounts` on 2026-12-06). Seeds are in `programs/sequitur/src/constants.rs` and mirrored in `app/src/lib/sequitur.ts`. PREDICT's own PDAs (`market`, `yes_mint`, `no_mint`, `vault`, `lp`, Metaplex `metadata`) are in `app/src/lib/predict.ts`.

#### Events

`PairCreated`, `MarketsLinked`, `Split`, `Merged`, `Redeemed` (`programs/sequitur/src/state.rs`).

#### Error codes

Anchor numbers custom errors from 6000 in declaration order (`programs/sequitur/src/errors.rs`); the app decodes them in `SEQUITUR_ERRORS` (`app/src/lib/sequitur.ts`).

| Code | Name | Message |
| --- | --- | --- |
| 6000 | `MathOverflow` | Math overflow |
| 6001 | `ZeroAmount` | Amount must be greater than zero |
| 6002 | `StringTooLong` | Title or category exceeds maximum length |
| 6003 | `CollateralMismatch` | Condition market collateral must match the pair collateral mint |
| 6004 | `DuplicateMarkets` | Conditional markets must be distinct |
| 6005 | `InvalidBranchACollateral` | Market B\|A must be collateralized by the pair's cA_YES token |
| 6006 | `InvalidBranchNotACollateral` | Market B\|not-A must be collateralized by the pair's cA_NO token |
| 6007 | `InvalidUnconditionalCollateral` | Standalone Market B must be collateralized by the pair collateral mint |
| 6008 | `ConditionAlreadyResolved` | Condition market A has already resolved |
| 6009 | `ConditionNotResolved` | Condition market A has not resolved yet |
| 6010 | `InvalidWinningSide` | Condition market A resolved to an unknown side |
| 6011 | `NotWinningToken` | Token is not the winning conditional token |
| 6012 | `AlreadyLinked` | Markets for this pair are already linked |
| 6013 | `NotCreator` | Only the pair creator can do this |
| 6014 | `NotAdmin` | Only the registry admin can do this |
| 6015 | `InsufficientVault` | Escrow vault holds less than the amount owed |
| 6016 | `BranchAuthorityMismatch` | Branch markets must be created by the pair creator |

#### Why conditional collateral is essential

- **No escrow, no refund.** A split mints one cA_YES and one cA_NO per USDC, and only the winning one redeems. The leg you didn't trade is the refund.
- **No conditional collateral, no lift.** Because B-if-A is priced in cA_YES and B-if-not-A in cA_NO, P(B|A) and P(B|¬A) are two separate, tradable prices.
- **No PREDICT, no prices.** Every quote, fill and resolution is PREDICT's.
- **Market A decides, nobody else.** `redeem` reads `winning_side` from Market A and refuses the losing token.
- **One party answers "did B happen" in both worlds.** `BranchAuthorityMismatch` keeps the two worlds from being resolved inconsistently by different people.

### Off-chain: the app

`app/` is one Next.js 16.5 app on the App Router with React 19.3 and Tailwind CSS 4.3. The browser and the Node scripts share the same libraries (`app/src/lib/*` are isomorphic, except `server-keys.ts` and `card.ts`, which are server only), so the end-to-end test, the seed scripts, the bots and the UI build identical transactions.

**Route groups.**

| Path | File | Notes |
| --- | --- | --- |
| `/` | `app/src/app/page.tsx` | Landing page, outside the wallet providers |
| `/app` | `app/src/app/app/page.tsx` | Redirects phones to `/today`, wider windows to `/markets` |
| `/markets`, `/markets/[id]` | `app/src/app/(app)/markets/` | Pair list with the live-round banner; market page with trade ticket, position, creator tools, autopilot panels |
| `/portfolio` | `app/src/app/(app)/portfolio/page.tsx` | Positions, claims, P&L |
| `/launch` | `app/src/app/(app)/launch/page.tsx` | Launch form |
| `/today`, `/more` | `app/src/app/(app)/today/`, `app/src/app/(app)/more/` | Phone screens |
| `/card/[wallet]/[pair]` | `app/src/app/card/[wallet]/[pair]/page.tsx` | Public share-card page, outside the wallet providers |
| `/docs/*` | `app/src/app/docs/` | 11 docs pages, outside the wallet providers |

Everything under `(app)` shares `Providers` (wallet adapters, market data, activity) and `AppShell` (header with Markets, Portfolio, Launch and Docs, cluster badge, USDC and SOL balance, faucet, theme toggle, wallet button; bottom nav on phones; transaction modal; share-card host).

**State.** There is none off-chain. `loadPairViews` (`app/src/lib/pairs.ts`) reads every `ConditionalPair` with `getProgramAccounts` and joins it with its PREDICT markets; `loadRecentPairViews` reads only the newest N pairs by id (one registry read and one batched fetch) for the rounds route and loop. Pair data and wallet balances refresh every 15 seconds.

```mermaid
flowchart LR
  ACC["Chain accounts<br/>ConditionalPair, PREDICT Market"] --> VIEW["loadPairViews<br/>lib/pairs.ts"]
  VIEW --> PV["PairView<br/>P(A), P(B if A), P(B if not A),<br/>lift, implied P(B), depth, status"]
  PV --> LIST["Markets list<br/>and market page"]
  PV --> QUOTE["Quote and impact guard<br/>lib/flows.ts"]
  PV --> KEEP["Keeper gap check<br/>scripts/bots.mts"]
  PV --> RND["Rounds<br/>lib/rounds.ts, api/rounds"]
  KEEP --> OBS["obs and fix memos"]
  OBS --> LIFT["Lift chart"]
  TXS["Wallet's own transactions<br/>pre and post token balances"] --> PNL["computePnl<br/>lib/pnl.ts"]
  OBS --> PNL
  PV --> PNL
  PNL --> PORT["Portfolio P and L"]
  PNL --> CARD["Share card<br/>lib/card.ts"]
```

**Guard rails on a trade.**

```mermaid
sequenceDiagram
  autonumber
  actor T as Trader
  participant UI as Trade ticket
  participant X as lib/tx.ts
  participant W as Wallet
  participant S as Solana

  T->>UI: a large stake in a thin pool
  UI->>UI: impactLevel(quote)
  alt ok
    UI->>X: build the transaction
  else caution, 5 pp or 20 percent of the room to 100 percent
    UI->>T: warning and a calm size from maxCalmStake, buying still allowed
  else confirm, 15 pp or half the room
    UI->>T: buy button locked until the risk box is ticked
  else blocked, shares out at most the stake
    UI->>T: refused, even a win pays back no more than the cost
  end
  X->>S: simulate at 1.4M compute units
  alt simulation fails
    X-->>T: decoded program error, the wallet is never asked
  else simulation passes
    X->>W: compute limit 1.5x used plus 50k
    W->>S: send
  end
  Note over S: program rules<br/>split refused after A resolves<br/>redeem refused for the losing token<br/>swap refused below the minimum output
```

### HTTP API

All routes live in `app/src/app/api/`, are `force-dynamic`, and have no authentication or rate limiting of their own.

| Route | Method | Purpose | Caching | Notes |
| --- | --- | --- | --- | --- |
| `/api/faucet` | POST `{ "wallet": "<address>" }` | Test SOL and USDC | none | 404 on mainnet. Devnet: 1 SOL airdrop, else 0.02 SOL from the faucet key, then PREDICT's faucet. Localnet: 2 SOL and 5,000 USDC |
| `/api/pyth?feeds=SOL/USD,...` | GET | Current Pyth prices for SOL, BTC and ETH, read server-side because public RPCs reject many browser origins | in memory 10 s, one shared in-flight read; `Cache-Control: public, max-age=5` | 502 with the last cached prices on an RPC error |
| `/api/rounds` | GET | The live round to show, other open rounds, the last five results, their Pyth prices | in memory 4 s; `Cache-Control: public, max-age=3` | `enabled: false` when the server knows no resolver address. Scans the newest 24 pairs |
| `/api/bots` | GET | Keeper and resolver public keys, so the browser can read their memo log | none | From `NEXT_PUBLIC_*_ADDRESS`, else the server keys; `null` when unknown |
| `/api/oracle/condition` | GET | `{ feeds, resolver, seed, available }` for the Launch form | none | |
| `/api/oracle/condition` | POST `{ feed, op, strike, endTs, priceBps }` | Resolver creates and seeds a Pyth Market A | none | 404 on mainnet; 503 without a resolver key or when the resolver holds less than the seed; expiry 5 minutes to 90 days out in the route (PREDICT's own limit is 30 days); `priceBps` 100 to 9900 |
| `/api/card/[wallet]/[pair]` | GET `?theme=light&format=json&v=` | Share-card PNG (1200×630) or its JSON | in memory 30 s per wallet, pair and `v`; PNG `public, max-age=30, s-maxage=60, stale-while-revalidate=300`; JSON `public, max-age=15, s-maxage=30` | 400 bad address, 404 no trades, 502 build failure |
| `/api/mcp` | POST (MCP JSON-RPC), GET, DELETE | MCP server for AI agents: six read-only tools over chain state, see `/docs/agents` | pair list in memory 5 s; live rounds 4 s | Stateless Streamable HTTP, JSON responses, CORS open. Tool errors come back as MCP tool errors |
| `/api/tg/solflare` | POST `{ op: "connect" \| "sign", bot, rid?, spk?, session?, tx? }` | Solflare deeplink for the Telegram Mini App | none | 503 when the server has no relay secret or key; 400 on a bad bot name, request id or transaction |

The full request and response contracts, with example responses, are on the docs page `/docs/api` (`app/src/app/docs/api/page.tsx`).

### Off-chain: the bots

`app/scripts/bots.mts` runs the three loops described in [Autopilot bots](#autopilot-bots) and [Live rounds](#live-rounds) in one process. On start it refuses mainnet unless `BOTS_MAINNET=yes`, loads (or creates) the keeper and resolver keys, tops up both wallets (devnet airdrop to 0.2 SOL and the PREDICT faucet; on localnet 2 SOL and locally minted USDC), and prints the two public addresses to put in the app's env. Each loop catches its own errors and keeps going.

```mermaid
sequenceDiagram
  autonumber
  participant K as Keeper
  participant R as Resolver
  participant P as PREDICT
  participant Y as Pyth account
  participant M as SPL Memo

  loop every 20 s
    K->>P: read every open pair with a standalone B
    K->>K: gap = direct P(B) minus the implied blend
    opt gap at least 1.5 pp
      K->>K: bisect PREDICT's quote for the size that lands on the blend
      Note over K: sells held inventory first<br/>buys capped by KEEPER_MAX_USDC, 1 percent slippage
      K->>P: swap on the direct B market
      K->>M: fix memo with the gap before and after, same transaction
    end
    opt after a fix, or every 60 s localnet and 120 s elsewhere
      K->>M: obs memo with P(A), P(B if A), P(B if not A), P(B)
    end
  end
  loop every 15 s
    R->>P: markets whose authority is the resolver, past expiry
    R->>R: parse the name as a price condition
    R->>Y: read PriceUpdateV2
    alt price published at or after expiry
      R->>P: resolve_market, with a res memo in the same transaction
    else no fresh price and under 20 minutes since expiry
      R->>R: wait for the next tick
    else 20 minute grace passed
      R->>P: resolve from the latest price, memo flagged st 1
    end
  end
```

Memo records (`app/src/lib/bots.ts`):

| Kind | Fields | Written by |
| --- | --- | --- |
| `fix` | `p` pair id, `g0` / `g1` gap before and after (bps of probability), `act` (`buy_yes`, `buy_no`, `sell_yes`, `sell_no`), `amt` raw units in | keeper |
| `obs` | `o`: rows of `[pairId, P(A), P(B|A), P(B|¬A), P(B) or -1]` in bps | keeper |
| `res` | `m` market, `f` feed, `op`, `strike`, `px` price, `t` publish time, `acc` Pyth account, `side`, optional `st: 1` | resolver |

The resolver reads the account's current price on each tick, so it resolves with whatever price the account holds at the first tick that finds a publish time at or after expiry.

### Who holds which key

```mermaid
flowchart LR
  TW["Trader wallet"] -- "split, merge, redeem,<br/>its own tokens only" --> SEQ["Sequitur escrow"]
  PDA["Pair PDA<br/>no private key"] -- "mints cA tokens,<br/>releases vault USDC" --> SEQ
  CRK["Pair creator"] -- "link_markets once,<br/>resolves its own markets" --> PM["PREDICT markets"]
  ADM["Registry admin<br/>the deployer"] -- "set_featured only" --> SEQ
  UPG["Upgrade authority<br/>the deployer"] -- "can replace the program" --> SEQ
  KK["Keeper key<br/>bots machine"] -- "swaps with its own USDC" --> PM
  RK["Resolver key<br/>bots machine and app host"] -- "creates, seeds and resolves<br/>Pyth markets and live rounds" --> PM
  FK["Faucet key<br/>app host"] -- "0.02 SOL for gas" --> TW
```

| Key | Lives in | Can | Can never |
| --- | --- | --- | --- |
| Trader wallet | Phantom, Solflare, or the test wallet in browser `localStorage` | Split, merge and redeem with its own token accounts, trade on PREDICT, claim | Move another wallet's tokens or the vault |
| Pair PDA (`["pair", pair_id]`) | Derived by the program, no private key | Mint cA_YES / cA_NO and release vault USDC, only inside `split`, `merge` and `redeem` | Release more USDC than the cA tokens burned in the same instruction |
| Pair creator | Its own wallet | Link the branch markets once, resolve the PREDICT markets it created, withdraw its liquidity | Touch the escrow vault, relink a pair, resolve markets it didn't create |
| Registry admin, deployer [`EaVM…gNXd`](https://explorer.solana.com/address/EaVMsvjjKQs7qT1uqv4K2vimnpA625XGRxtZg33BgNXd?cluster=devnet) | The deployer's machine | `set_featured` | Move funds or resolve markets through Sequitur |
| Upgrade authority, same deployer | The deployer's machine | Upgrade the Sequitur program | Nothing is out of reach: this is the largest trust assumption until it moves to a multisig |
| Keeper [`DJmK…HNXQ`](https://explorer.solana.com/address/DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ?cluster=devnet) | Bots machine, keys folder | Swap its own USDC on standalone B markets, post memos | Touch user funds or a vault, resolve anything |
| Resolver [`CMPa…Dfbz`](https://explorer.solana.com/address/CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz?cluster=devnet) | Bots machine, and `SEQUITUR_KEY_RESOLVER` on the app host if Launch should offer Pyth conditions | Create and seed Pyth markets and live rounds, resolve markets whose PREDICT authority it is, recycle its own round liquidity | Resolve anyone else's market or touch a vault. As authority it could resolve its own markets either way: the bot follows Pyth and posts the price evidence, which makes a wrong call visible, not impossible |
| Faucet [`FDMr…kHP6`](https://explorer.solana.com/address/FDMrRo7wzefbWL9mTW8aB37HR7kUttMUF5ynerf4kHP6?cluster=devnet) | `SEQUITUR_KEY_FAUCET` on the app host | Send 0.02 SOL to a wallet holding under 0.01 SOL, devnet only | Anything else: the route only builds a System transfer, and returns 404 on mainnet |

## A real run: pair #5, end to end

Pair #5, "If SOL/USD above $56 at expiry, then BTC/USD above $42,650 at expiry", was launched on devnet by `npm run seed:oracle` with the resolver bot as creator, so every one of its four markets settles from Pyth. All times UTC.

1. **Created** on 2026-12-05 at 23:36:57 (`create_pair`), linked at 23:37:03 and featured by the registry admin at 23:37:04.
2. **Kept coherent.** Nine seconds after a 500 USDC order in the B-if-A pool (23:47:47), the keeper found the standalone B market 33.28 pp above its implied blend. It sold its YES inventory at 23:47:56 ([`XBiC…Ky1n`](https://explorer.solana.com/tx/XBiCSfYtcF3NYH3WwA4hN2APGrBkaVXeJ3cQQf2Fdta5ZPU459nhd9m1LRkbVp2NiUQuZ6Da3B8p6wAJTteKy1n?cluster=devnet), gap 33.28 → 21.03 pp) and bought NO at 23:48:20 ([`5Uiw…eS6i`](https://explorer.solana.com/tx/5UiwaoiJhQ5rjK4ZHY6CtSJYc22Zq9xA3zpE1HV7abn3ZhCyoDppMvEnvJybPwxQRXANYm5WyUTWU2aPPagneS6i?cluster=devnet), gap 21.02 → 0 pp). A fix is capped (buys by `KEEPER_MAX_USDC`, sells by the inventory held), which is why this dislocation took two ticks.
3. **A settled.** Market A expired at 23:56:55. Pyth SOL/USD published 56.535919 at 23:57:00, and the resolver resolved A **YES** at 23:57:08 ([`2n51…uLtV`](https://explorer.solana.com/tx/2n51M2wfuDFqRjo1fdzqPH2wXK8BrNksWeqY9yQBDei95UThfXijVao1D44CLqXPwBNUsgAL4CuTz1jNfr1euLtV?cluster=devnet)), reading account [`7UVi…jLiE`](https://explorer.solana.com/address/7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE?cluster=devnet).
4. **B settled.** The three B markets expired at 23:59:55. Pyth BTC/USD published 42983.915663 at 2026-12-06 00:00:32, and the resolver resolved all three **YES**: standalone B at 00:01:33 ([`5JH4…5iWw`](https://explorer.solana.com/tx/5JH4gPLQ1mNy5D2aa57YXJFyUKzvsynicoVTo2VxhonSo71xceN8mHA7yb6yywSMRMei6djryMgxmCdmeM9f5iWw?cluster=devnet)), B if A at 00:01:35 ([`4cGn…MrrV`](https://explorer.solana.com/tx/4cGn8CuhnE9wJWocRfuJ7ZXz1eRaz1yK6Ec4D7QxEhzNPg3JAVsmJaWxFxCnY9YHNk8kM9XCzFp5TQrZPw8pMrrV?cluster=devnet)) and B if not A at 00:01:37 ([`4GUy…K9dS`](https://explorer.solana.com/tx/4GUy5P38MUZDXpiVkv4Nf7r4uxza3LGwJf6o3YMeD94o9fWD9Lt7rrdeNU8eZJMvKctcRr7ust68e5kFuiyiK9dS?cluster=devnet)), reading account [`4cSM…PSPo`](https://explorer.solana.com/address/4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo?cluster=devnet).

Each resolution transaction carries PREDICT's `ResolveMarket` instruction and an SPL Memo with the evidence. The memo on the A resolution reads:

```
sequitur:{"k":"res","m":"HE9ZYZ3tmvnJRyvrWxWfr61MX2oHa28LyTX6Deuutgvi","f":"SOL/USD","op":">","strike":56,"px":56.535919,"t":1796515020,"acc":"7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE","side":"yes"}
```

Because A resolved YES, cA_YES now redeems 1:1 and every stake placed in the "if A doesn't" world is a full refund.

Since then the rounds loop has launched and settled pairs #7 to #11 on devnet (all in 30-minute slow mode, because the resolver held under 5 SOL). The registry held 11 pairs on 2026-12-06.

## Repository layout

```
.
├── Anchor.toml                     Anchor 0.31.1 workspace; same program ID on every cluster
├── Cargo.toml, Cargo.lock          Rust workspace (one member: programs/sequitur)
├── package.json                    root npm scripts (localnet, seed, bots, tests, deploy)
├── tsconfig.json
├── LICENSE                         MIT
├── idls/
│   └── pm_amm.json                 official PREDICT pm-AMM IDL, used by declare_program!
├── programs/sequitur/
│   ├── Cargo.toml, Xargo.toml
│   └── src/
│       ├── lib.rs                  7 instructions; declare_program!(pm_amm)
│       ├── state.rs                SequiturRegistry, ConditionalPair, events, 2 unit tests
│       ├── constants.rs            PDA seeds, string limits, PREDICT winning_side values
│       ├── errors.rs               17 SequiturError codes
│       └── instructions/
│           ├── mod.rs
│           ├── initialize_registry.rs   initialize_registry, set_featured
│           ├── create_pair.rs           pair, cA mints and vault on an unresolved Market A
│           ├── link_markets.rs          branch collateral and creator-authority checks
│           └── escrow.rs                split, merge, redeem
├── scripts/
│   ├── deploy.sh                   deploy Sequitur and initialize the registry
│   ├── localnet.sh                 validator with PREDICT, Metaplex, a USDC stand-in and Sequitur
│   ├── fetch-programs.sh           dump PREDICT and Metaplex from mainnet into tests/fixtures/
│   └── usdc-fixture.py             writes the USDC stand-in mint account
├── tests/fixtures/                 dumped .so binaries (git-ignored, created by fetch-programs)
└── app/                            Next.js 16 app (Vercel root directory)
    ├── .env.example                env template; copy to app/.env.local
    ├── next.config.ts              ships card fonts and backdrop with /api/card/**
    ├── package.json, eslint.config.mjs, tsconfig.json
    ├── AGENTS.md, README.md        generated by Next.js (agent notes, stock create-next-app README)
    ├── assets/fonts/               Geist and Newsreader .woff for share-card images (OFL 1.1)
    ├── public/art/, public/logos/  illustrations, partner logos
    ├── scripts/
    │   ├── bots.mts                keeper, Pyth resolver and live rounds
    │   ├── seed-demo.mts           registry, 4 demo pairs and sample trades
    │   ├── seed-oracle.mts         2 Pyth-resolved pairs from the resolver key
    │   ├── e2e-lifecycle.mts       end-to-end lifecycle test
    │   ├── init-registry.mts       idempotent registry setup
    │   ├── node-utils.mts          key loading, sending, funding helpers
    │   └── import-art.mjs          copies illustrations into public/art
    └── src/
        ├── app/
        │   ├── layout.tsx, page.tsx, globals.css, icon.svg   root layout and landing page
        │   ├── app/page.tsx        /app redirect (phones to /today, wide to /markets)
        │   ├── (app)/              shell routes: markets, markets/[id], portfolio, launch, today, more
        │   ├── card/[wallet]/[pair]/page.tsx   public share-card page
        │   ├── docs/               11 docs pages and their layout
        │   └── api/                faucet, pyth, rounds, bots, oracle/condition, card/[wallet]/[pair]
        ├── components/
        │   ├── AppShell.tsx, Providers.tsx, WalletKit.tsx, TestDrive.tsx   shell, wallets, tx modal
        │   ├── MarketsView.tsx, MarketDetail.tsx, TradeTicket.tsx, PositionPanel.tsx,
        │   │   CreatorPanel.tsx, PortfolioView.tsx, LaunchView.tsx, Autopilot.tsx,
        │   │   WorldMosaic.tsx, PnlChart.tsx, ShareCard.tsx, LiveRound.tsx
        │   ├── Landing.tsx, SiteBackdrop.tsx, ForkField.tsx, Art.tsx, Reveal.tsx,
        │   │   Logo.tsx, ThemeToggle.tsx, glyphs.tsx, ui.tsx, site-nav.ts
        │   ├── landing/            hero plate, mechanism figure, labs, autopilot section, brand marks
        │   ├── mobile/             MobileKit (bottom nav), TodayView, MoreView
        │   ├── charts/TimeChart.tsx  Lightweight Charts wrapper
        │   └── docs/               DocsShell, nav, prose components, facts
        ├── hooks/                  useWalletTx, useHoldings, useBotLog, useFaucet, usePortfolioPnl, useRounds
        ├── idl/                    generated IDLs and types for Sequitur and PREDICT
        └── lib/
            ├── config.ts           cluster, RPC, mints, program IDs, test-cluster gates
            ├── predict.ts          PREDICT PDAs, decoding, quotes, instruction builders
            ├── pm-math.ts          port of PREDICT's pm-AMM pricing math; causality()
            ├── sequitur.ts         escrow PDAs, decoding, instruction builders, error map
            ├── pairs.ts            PairView, holdings, mark-to-market
            ├── flows.ts            trade, impact guard, close, claims, launch, resolve, liquidity
            ├── tx.ts               simulate-then-size compute budget, priority fee, decoded errors
            ├── bots.ts             memo records, Pyth decoding, price conditions, bot addresses
            ├── rounds.ts           live-round model, phases, countdowns
            ├── pnl.ts              P&L from the wallet's transactions and keeper snapshots
            ├── card.ts, card-shared.ts, card-image.tsx   share-card data and image
            ├── test-wallet.ts      localStorage test-wallet adapter
            ├── server-keys.ts      server keypairs from a folder or SEQUITUR_KEY_<NAME>
            └── art.ts, format.ts, theme.ts
```

## Getting started

### Prerequisites

| Tool | Version | Why |
| --- | --- | --- |
| Node.js and npm | Node 20.9 or newer (the `engines` field of the installed Next.js 16.5.0) | app, scripts, bots |
| Rust and cargo | a stable toolchain | build and test the program |
| Anchor CLI | 0.31.1 (`Anchor.toml`) | `anchor build` |
| Solana CLI with `solana-test-validator` | 2.1.x works for localnet; devnet deploys need Agave 4.1.2 (see [Deployment](#deployment)) | validator, dumps, deploys |
| Python 3 | any recent | `scripts/usdc-fixture.py` writes the USDC stand-in |
| `bc` | any | used by `scripts/deploy.sh` |

### Localnet quickstart

Localnet mirrors mainnet: `scripts/localnet.sh` loads the real PREDICT and Metaplex binaries dumped from mainnet, puts a mintable stand-in at the mainnet USDC address, and deploys Sequitur upgradeable by your CLI keypair. Pyth prices are read from mainnet.

```bash
npm install && (cd app && npm install)
anchor build
npm run fetch-programs              # once: dumps PREDICT + Metaplex from mainnet into tests/fixtures/
npm run localnet                    # terminal 1: fresh validator on :8899
npm run seed                        # terminal 2: registry + 4 demo pairs + sample trades
npm run seed:oracle                 # optional: 2 Pyth-resolved pairs, created by the resolver key
cp app/.env.example app/.env.local  # defaults to localnet
npm run dev                         # http://localhost:3000
npm run bots                        # optional, terminal 3: keeper + resolver + live rounds
```

Open `http://localhost:3000/markets?try=1`: the test wallet connects and the faucet mints 5,000 USDC and airdrops 2 SOL. To watch settlement end to end, use **Launch → Fill quick test pair**; once the markets pass their end time, the creator tools on the market page resolve them. With the bots running, a live round opens within seconds.

### Devnet

1. Copy `app/.env.example` to `app/.env.local` and set `NEXT_PUBLIC_CLUSTER=devnet` and a devnet RPC in `NEXT_PUBLIC_SOLANA_RPC` (the public endpoint answers 429 to bursts). The USDC mint defaults to PREDICT's devnet mock USDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`.
2. To point at the existing deployment, set `NEXT_PUBLIC_KEEPER_ADDRESS=DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ` and `NEXT_PUBLIC_RESOLVER_ADDRESS=CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz` so the autopilot panels and live rounds read their history.
3. `npm run dev`. Off mainnet the faucet, test wallet and quick test pair are on.
4. To run your own bots or seed your own pairs on devnet, fund the keys in `.devnet-keys/` (created on first run) and see [Running the bots](#running-the-bots). Seed scripts need the creator to hold PREDICT mock USDC.

## Configuration

`NEXT_PUBLIC_*` values are inlined into the browser bundle at build time: set them before `next build`, and rebuild after changing one. The template is `app/.env.example`. Never commit `app/.env.local` or any keys folder (all are git-ignored).

### App: public (browser and server)

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLUSTER` | `localnet` | `localnet`, `devnet` or `mainnet` (`mainnet-beta` also works; anything else means localnet). Picks the default RPC and USDC mint. Off mainnet it enables the faucet, the test wallet and the quick test pair (`DEMO_FEATURES`). Also read by the bots and scripts. |
| `NEXT_PUBLIC_SOLANA_RPC` | `http://127.0.0.1:8899`, `https://api.devnet.solana.com` or `https://api.mainnet-beta.solana.com` by cluster | RPC for the browser, the server and the scripts. Use a dedicated RPC on devnet and mainnet. |
| `NEXT_PUBLIC_USDC_MINT` | mainnet USDC `EPjF…Dt1v` on localnet and mainnet; `3WQ8…MEWZ` on devnet | Collateral mint. |
| `NEXT_PUBLIC_KEEPER_ADDRESS` | unset | Keeper wallet whose memos the app reads. Unset: the browser asks `/api/bots`, which reads the server keys. |
| `NEXT_PUBLIC_RESOLVER_ADDRESS` | unset | Same for the resolver. Also enables `/api/rounds` without the resolver key on the host. |
| `NEXT_PUBLIC_SITE_URL` | `https://$VERCEL_URL`, else `http://localhost:3000` | Absolute base for Open Graph URLs, so share-card previews work. |
| `NEXT_PUBLIC_TRUSTED_CREATORS` | empty | Comma-separated creator wallets. Set: other creators' unfeatured pairs hide behind **Show unverified**. Featured pairs always count as trusted. |
| `NEXT_PUBLIC_PRIORITY_FEE_MICROLAMPORTS` | 50,000 on mainnet, 0 elsewhere | Priority fee per compute unit on user transactions. |
| `NEXT_PUBLIC_PYTH_RPC` | the cluster RPC; public mainnet on localnet | Where Pyth accounts are read (app, bots, seed scripts). |

### App: server only

| Variable | Default | Purpose |
| --- | --- | --- |
| `SEQUITUR_KEY_<NAME>` **(secret)** | unset | A keypair as a JSON byte array, for hosts without a keys folder. Env keys win over files. `RESOLVER` enables **Launch → Pyth price condition** and lets `/api/bots` and `/api/rounds` find the resolver; `FAUCET` enables the devnet SOL fallback; `KEEPER` lets `/api/bots` and share cards find the keeper. The bots and seed scripts also accept `KEEPER`, `RESOLVER`, `AUTHORITY` and `USDC_MINT_AUTHORITY` this way. |
| `SEQUITUR_KEYS_DIR` | `../.localnet-keys`, `../.devnet-keys` or `../.mainnet-keys` from `app/`, by cluster | Folder of keypair files (`keeper.json`, `resolver.json`, `faucet.json`, `authority.json`, `usdc-mint-authority.json`). The localnet faucet reads `usdc-mint-authority.json` from here (default `../.localnet-keys`). |
| `SOLANA_RPC_URL` | `NEXT_PUBLIC_SOLANA_RPC` | RPC for `/api/faucet` and `/api/oracle/condition`. |
| `PYTH_RPC_SERVER` | `NEXT_PUBLIC_PYTH_RPC` | RPC for `/api/pyth` and `/api/rounds` price reads. |
| `VERCEL_URL` | set by Vercel | Fallback origin for Open Graph URLs. |
| `NEXT_DIST_DIR` | `.next` | Build output folder, so a second build can run next to a live server. |

### Bots (`app/scripts/bots.mts`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `KEEPER_SECONDS` | 20 | Seconds between keeper checks. |
| `OBS_SECONDS` | 60 on localnet, 120 elsewhere | Seconds between price snapshots (also posted after every fix). |
| `KEEPER_MAX_USDC` | 500 on localnet, 60 elsewhere | Largest keeper buy per fix, in USDC. |
| `RESOLVER_SECONDS` | 15 | Seconds between resolver checks. |
| `PYTH_GRACE_SECONDS` | 1200 | After expiry, how long to wait for a Pyth update published after expiry before resolving from the latest price (memo flagged `st: 1`). |
| `BOTS_MAINNET` | unset | Must be `yes` for the bots to start on mainnet. |
| `ROUNDS` | `on`, or `off` on mainnet | `off` disables the live-rounds loop; any other value enables it. |
| `ROUNDS_SECONDS` | 10 | Seconds between rounds checks. |
| `ROUND_MINUTES` | 6 | Market A life when the resolver holds at least `ROUND_FAST_SOL`. |
| `ROUND_SLOW_MINUTES` | 30 | Market A life below `ROUND_FAST_SOL`. |
| `ROUND_LEAD_SECONDS` | 75 | Launch the next round when the newest open one has this little time left. |
| `ROUND_FAST_SOL` | 5 | Resolver SOL at or above which rounds use `ROUND_MINUTES`. |
| `ROUND_MIN_SOL` | 0.3 | Resolver SOL below which rounds pause. |
| `ROUND_SEED_A` | 2000 on localnet, 300 elsewhere | USDC seeded into each round's Market A. |
| `ROUND_SEED_BRANCH` | 1500 on localnet, 250 elsewhere | USDC split to seed each round's two branch markets. |
| `ROUND_FRESH_SECONDS` | 300 | A Pyth feed must have published within this window to be used for a round. |

The bots also read `NEXT_PUBLIC_CLUSTER`, `NEXT_PUBLIC_SOLANA_RPC`, `NEXT_PUBLIC_USDC_MINT`, `NEXT_PUBLIC_PYTH_RPC`, `SEQUITUR_KEY_<NAME>` and `SEQUITUR_KEYS_DIR`.

### Scripts

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `SEED_SCALE` | `app/scripts/seed-demo.mts` | 0.1 on devnet, 1 elsewhere | Seed liquidity scale for the demo pairs. |
| `ORACLE_MINUTES` | `app/scripts/seed-oracle.mts` | 12 | Market A life of the short Pyth pair (its B markets end 3 minutes later). |
| `SEQUITUR_KEYS_DIR` | `seed-demo.mts`, `e2e-lifecycle.mts` | `../.devnet-keys` on devnet, else `../.localnet-keys` (e2e: always `../.localnet-keys`) | Keys folder for the creator and mint authority. |
| `ADMIN_KEYPAIR` | `app/scripts/init-registry.mts` | `~/.config/solana/id.json` | Registry admin keypair file. |
| `RPC_URL` | `scripts/deploy.sh` | public devnet or mainnet RPC | Deploy RPC. |
| `PRIORITY_MICROLAMPORTS` | `scripts/deploy.sh` | 0 on devnet, 200,000 on mainnet | Compute-unit price for the deploy. |
| `DEPLOY_KEYPAIR` | `scripts/deploy.sh` | `~/.config/solana/id.json` | Deployer, upgrade authority and registry admin. |
| `CONFIRM` | `scripts/deploy.sh` | unset | `CONFIRM="deploy mainnet"` skips the typed mainnet prompt. |
| `ANCHOR_WALLET` | `scripts/localnet.sh` | `~/.config/solana/id.json` | Upgrade authority of the local Sequitur deploy. |
| `LEDGER` | `scripts/localnet.sh` | `.anchor/live-ledger` | Validator ledger folder (reset on every start). |
| `SEQUITUR_KEYS_DIR` | `scripts/localnet.sh` | `.localnet-keys` | Where the USDC mint authority is written. |
| `MAINNET_RPC` | `scripts/fetch-programs.sh` | public mainnet RPC | Source of the PREDICT and Metaplex dumps. |

## Running the bots

```bash
cd app
NEXT_PUBLIC_CLUSTER=devnet NEXT_PUBLIC_SOLANA_RPC=<devnet RPC> npx tsx scripts/bots.mts
# or, from the repo root, with the env in place: npm run bots
```

On first run the bots create `keeper.json` and `resolver.json` in the cluster's keys folder (or use `SEQUITUR_KEY_KEEPER` / `SEQUITUR_KEY_RESOLVER`), top them up, and print:

```
NEXT_PUBLIC_KEEPER_ADDRESS=<keeper public key>
NEXT_PUBLIC_RESOLVER_ADDRESS=<resolver public key>
```

Put those in the app's env so the autopilot panels and live rounds work without the keys on the app host.

**Operating notes.**

- **Keep the resolver funded.** It pays SOL rent for every live round and every Pyth condition from Launch, and test USDC for their seed liquidity (50 per Launch condition, 550 per live round on devnet, returned after settlement by the recycle step). Below 0.3 SOL rounds pause and the log says so every 10 minutes. Devnet airdrops fail often; send SOL manually if needed.
- **Keep the keeper funded.** It trades its own USDC. At startup it is topped up when it holds under 2,000 test USDC (minted locally on localnet, the PREDICT faucet on devnet).
- **Bots down means stale history.** No snapshots, flat lift charts, Pyth conditions that never settle, and no live rounds.
- **One process.** The three loops share one Node process and one set of keys. Running two copies with the same keys would double-trade and double-launch.

### Live-round costs

Measured on devnet for rounds #10 and #11 by summing the resolver's SOL balance change over each launch's six transactions:

| Item | Per launch (devnet) | Notes |
| --- | --- | --- |
| Market A (`InitializeMarket` + `DepositLiquidity`) | 0.0278 SOL | PREDICT's market accounts plus the resolver's token accounts |
| `create_pair` | 0.0036 SOL | pair account (543 bytes, 0.00173 SOL), two cA mints, vault |
| Seed `split` | 0.0030 SOL | token accounts for the new cA tokens |
| B if A, B if not A | 0.0278 SOL each | same shape as Market A |
| `link_markets` | 0.000005 SOL | fee only |
| **Total** | **0.0900 SOL** (0.08999 SOL, of which 0.00003 SOL fees) | locked for good: no close instruction in PREDICT or Sequitur; the recycle step returns USDC, not SOL (its transactions cost fees only) |
| Test USDC tied up | 550 (300 for A + 250 branch split) | returned to the resolver after settlement |

What that means per hour, derived from the timing rules above (a launch happens about `life − ROUND_LEAD_SECONDS` after the previous one):

| Mode | Resolver SOL | Interval between launches | Launches per day | SOL per day |
| --- | --- | --- | --- | --- |
| Fast | ≥ 5 (`ROUND_FAST_SOL`) | about 4 min 45 s (6 min − 75 s, plus launch time) | about 300 | about 27 |
| Slow | 0.3 to 5 | about 28 min 50 s (observed 1,729 to 1,730 s between #9, #10 and #11) | about 50 | about 4.5 |
| Paused | < 0.3 (`ROUND_MIN_SOL`) | none | 0 | 0 |

To spend less, raise `ROUND_SLOW_MINUTES` or `ROUND_MINUTES`, or raise `ROUND_FAST_SOL` so fast mode needs more SOL; set `ROUNDS=off` to stop. Devnet rent was cheaper than the standard rate when measured (the 543-byte pair account holds 0.00173 SOL), so the same launch would cost more on a cluster with standard rent.

## Deployment

The production shape is: the program on a cluster, the app on Vercel, and the bots on a small always-on machine (a VPS). Vercel can't host a loop that never exits.

1. **Program on devnet.** Devnet only accepts SBPF v3 programs. The live build used Agave 4.1.2: `cargo-build-sbf --arch v3`, then the 4.1.2 `solana program deploy` with `--max-len 480000`, because the Solana CLI 2.1.0 can't parse v3 ELF files. **`scripts/deploy.sh` (`npm run deploy:devnet`) has not been updated for SBPF v3 yet**: it calls whichever `solana` is on your `PATH`, expects `anchor build` output, and on a first deploy sets `--max-len` to the file size. Until it is, deploy to devnet by hand:

   ```bash
   export PATH="$HOME/.local/share/solana/install/releases/4.1.2/solana-release/bin:$PATH"
   cargo-build-sbf --manifest-path programs/sequitur/Cargo.toml --arch v3
   solana program deploy target/deploy/sequitur.so \
     --program-id target/deploy/sequitur-keypair.json \
     --max-len 480000 -u devnet --use-rpc
   (cd app && NEXT_PUBLIC_CLUSTER=devnet ADMIN_KEYPAIR=~/.config/solana/id.json npx tsx scripts/init-registry.mts)
   ```

   The deployed program: [`7ZXC…zFKp`](https://explorer.solana.com/address/7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp?cluster=devnet), upgradeable by the deployer [`EaVM…gNXd`](https://explorer.solana.com/address/EaVMsvjjKQs7qT1uqv4K2vimnpA625XGRxtZg33BgNXd?cluster=devnet), 480,000 bytes, last deployed in slot 529,910,113 (`solana -u devnet program show`, 2026-12-06).
2. **Registry.** `deploy.sh` runs `app/scripts/init-registry.mts` after deploying; the signer becomes admin. On devnet the registry is [`sU1u…h9zz`](https://explorer.solana.com/address/sU1uGFpwDe8Fo442q4cEwHpXpRamU6xiQgDwd1zh9zz?cluster=devnet), admin = the deployer, holding 11 pairs on 2026-12-06.
3. **Pairs.** `npm run seed` with `NEXT_PUBLIC_CLUSTER=devnet` created pairs #1 to #4 from the deployer key; `npm run seed:oracle` created the Pyth pairs #5 and #6 from the resolver key; the rounds loop created #7 to #11.
4. **App on Vercel.** Set Root Directory to `app`. Environment: `NEXT_PUBLIC_CLUSTER=devnet`, `NEXT_PUBLIC_SOLANA_RPC`, `NEXT_PUBLIC_KEEPER_ADDRESS`, `NEXT_PUBLIC_RESOLVER_ADDRESS`, `NEXT_PUBLIC_SITE_URL=https://onsequitur.vercel.app`, and optionally `SEQUITUR_KEY_RESOLVER` and `SEQUITUR_KEY_FAUCET` as secret JSON byte arrays. `next.config.ts` ships the card fonts and backdrop with `/api/card/**`. The app can also run on the bots' VPS with `npm --prefix app run build && npm --prefix app run start`.
5. **Bots on a VPS.** Clone the repo, `npm install && (cd app && npm install)`, put the keeper and resolver keys in `.devnet-keys/` (or set `SEQUITUR_KEY_KEEPER` / `SEQUITUR_KEY_RESOLVER`), set `NEXT_PUBLIC_CLUSTER=devnet` and an RPC, and run `npm run bots` under a process supervisor so it restarts on failure. An example systemd unit (adjust paths and user):

   ```ini
   [Unit]
   Description=Sequitur bots (keeper, resolver, live rounds)
   After=network-online.target

   [Service]
   WorkingDirectory=/opt/sequitur/app
   Environment=NEXT_PUBLIC_CLUSTER=devnet
   Environment=NEXT_PUBLIC_SOLANA_RPC=https://api.devnet.solana.com
   ExecStart=/usr/bin/npx tsx scripts/bots.mts
   Restart=always
   RestartSec=10

   [Install]
   WantedBy=multi-user.target
   ```

6. **Mainnet.** Not deployed (the program ID has no account on mainnet as of 2026-12-06). `npm run deploy:mainnet` exists but has not been run; it asks you to type `deploy mainnet`. After any mainnet deploy, move the upgrade authority to a multisig (the script prints the command). On mainnet the faucet, test wallet, quick test pair and Pyth condition route are off, the seed scripts refuse to run, the bots need `BOTS_MAINNET=yes`, and live rounds stay off unless `ROUNDS` is set.

## Testing

```bash
npm run test:rust   # cargo test -p sequitur
npm run test:e2e    # full lifecycle on localnet against the official PREDICT binary
```

**`npm run test:rust`** (re-run for this README on 2026-12-06):

```
test result: ok. 11 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

Two of the 11 are hand-written in `programs/sequitur/src/state.rs`: `winning_mint_follows_market_a_outcome` and `unresolved_or_unknown_side_has_no_winner`, which cover the mapping from Market A's `winning_side` to the redeemable mint. The other nine are generated by Anchor's macros (`test_id` and the IDL print tests). The Rust tests do not exercise instructions; the end-to-end test does.

**`npm run test:e2e`** (`app/scripts/e2e-lifecycle.mts`, not re-run for this README because it needs a local validator, and it waits for real market expiry). It uses the same library code as the browser against `npm run localnet`, and checks:

- **Launch:** the pair opens at P(A) ≈ 40%, P(B|A) ≈ 70%, P(B|¬A) ≈ 45%, lift ≈ +25 pp.
- **Trades:** a protected trade debits exactly 100 USDC, keeps 100 cA_NO as the refund leg and fills within 0.2% of the quote; a trade with an unreachable minimum output is rejected; a second trade keeps 50 cA_YES.
- **Merge and close:** merge returns the 50 matched cA pairs as 50 USDC; a second wallet opens and closes a 40 USDC position and gets back between 36 and 40.
- **Resolution:** the creator resolves A NO and all three B markets; the pair shows `a_no`.
- **Program refusals:** a split after A resolves and a redeem of the losing cA token both fail.
- **Refund:** the remaining refund pays 1:1; the trader ends at exactly 950 of 1,000 USDC (the wrong-B bet lost 50, the wrong-condition bet came back in full).
- **LP recovery:** after resolution the creator recovers its liquidity through PREDICT's `claim_lp_residuals` and `claim_winnings` (`buildWithdrawLiquidity`; before resolution the same helper uses `withdraw_liquidity`).
- **Invariant:** vault = cA_YES supply = cA_NO supply (or = winning supply after resolution) after launch, before resolution, after resolution, after settlement and at the end.

The Next.js app has no automated UI tests. `npm --prefix app run lint` runs ESLint.

## Security model and limitations

Be clear about what this is: a hackathon build on devnet with test tokens. Sequitur has not had an external audit.

**What the program guarantees.**

- The escrow can only do three things with money: `split` takes N USDC and mints N of each cA token; `merge` burns N of each and pays N; `redeem` burns N of the winning token and pays N. `merge` and `redeem` also check `vault.amount >= amount`. There is no admin withdraw and no fee.
- `split` is refused once A resolves; `redeem` before it resolves and for the losing token. `create_pair` needs an unresolved Market A in the same collateral. `link_markets` is creator-only, one time, with the collateral and authority checks above.

**Trust assumptions.**

- **Resolvers.** Market A's resolver decides which cA token pays; the pair creator resolves the branch markets. Sequitur shows every market's resolver on the market page but cannot stop a resolver from resolving wrongly. For Pyth conditions the resolver is the bot key: it follows Pyth and posts the evidence in a memo, which makes a wrong call visible, not impossible. The program does not check Market A's authority at all.
- **Upgrade authority.** The deployer key can upgrade the program on devnet. This is the largest trust assumption until it moves to a multisig.
- **Bots.** They hold no user funds, but they run on the operator's machine with hot keys.
- **What the program does not check.** End times (B ending no earlier than A, minimum durations) and opening prices are enforced by the Launch form, not the program. `link_markets` checks the two branches against each other and against Market A, but not the optional standalone B against Market A.

**Known limitations.**

- **Unauthenticated API routes.** No route has authentication or rate limiting. Anyone can call `POST /api/oracle/condition`, and each call spends 50 of the resolver's test USDC on devnet (and SOL rent) until the resolver runs low and the route answers 503. Anyone can call `POST /api/faucet` with fresh addresses, and each call may send 0.02 SOL from the faucet wallet.
- **Test wallet key in `localStorage`.** Any script running on the app's origin can read it. It is never offered on mainnet, and should only ever hold test funds.
- **Devnet Pyth prices may not match real markets.** Devnet Pyth accounts are their own feeds; on 2026-12-06 the devnet SOL/USD account read about $58.96. Pyth conditions and live rounds settle on those devnet prices. On localnet, prices are read from mainnet.
- **Rent locked per launch.** PREDICT has no close instruction and neither does Sequitur, so every pair locks its account rent for good (about 0.09 SOL per live round on devnet, measured above; the Launch page shows a fixed estimate of about 0.12 SOL for a user launch).
- **Thin devnet pools.** Devnet liquidity comes from faucet USDC, so prices move a lot with size; that is what the price-impact guard is for.
- **Public RPC limits.** The public devnet endpoint answers 429 to bursts of `getParsedTransactions`, which the portfolio, share cards and bot log use. Use a dedicated RPC.
- **Test-cluster gates.** The faucet route, the Pyth condition route, the test wallet and the quick test pair follow `DEMO_FEATURES` or an explicit mainnet check and are off on mainnet.

## What's real and what's simulated

| Real | Simulated or not live yet |
| --- | --- |
| The Sequitur program on devnet, [`7ZXC…zFKp`](https://explorer.solana.com/address/7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp?cluster=devnet) | **Money:** devnet mock USDC from PREDICT's faucet has no value |
| The official PREDICT pm-AMM, [`GV1F…N16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet): every price, fee, fill and resolution | **Mainnet:** not deployed. `deploy:mainnet` exists but has not been run |
| Pyth price accounts on devnet, read by the resolver, the rounds loop and the app | **Demo pairs #1 to #4:** questions written by the team and seeded with thin liquidity by the deployer key, which is their PREDICT authority: they settle when that key resolves them, not from an oracle |
| Keeper swaps, resolver settlements and live rounds, with their memos | **Opening prices:** set by each pair's creator at launch; with little devnet trading, prices mostly reflect seeds, keeper fixes and test trades |
| Portfolio P&L and share cards, rebuilt from real transactions | **Landing explainers:** the sliders and payoff tree are illustrations; the hero shows "Illustrative pair" until it can read a live one |
| | **Localnet:** a stand-in USDC mint at the mainnet USDC address, and Pyth prices read from mainnet |

**Activity figures** (markets opened, liquidity, swaps, fees) are counted by public rules that separate the team and its bots from outside wallets, with a script anyone can rerun: see [docs/metrics.md](docs/metrics.md).

## Roadmap

Planned, not built:

- **Telegram alerts.** Send the trade ticket's price-impact warnings and position events (settled, refunded, claimable, market closing soon) to Telegram, with the share-card link.
- **Longer rolling markets.** Extend the live-rounds loop to keep mixed lifetimes open (2 h, 5 h, 24 h) next to the short rounds, each replacing itself on expiry, with strikes from live Pyth prices.
- **News-based markets.** Markets derived from news, created and resolved by a bot next to the keeper and resolver.
- **`deploy.sh` for SBPF v3.** Build with `cargo-build-sbf --arch v3`, deploy with an Agave 4.x CLI, and size `--max-len` for future upgrades.
- **Before mainnet.** Move the upgrade authority to a multisig, add authentication or rate limits to the server routes that spend server keys, and get an external audit.

## Tech stack

- **On-chain:** Rust, Anchor 0.31.1 (`anchor-lang`, `anchor-spl`), built for devnet with Agave 4.1.2 `cargo-build-sbf --arch v3`. Composes with the PREDICT pm-AMM, SPL Token, SPL Memo, Pyth push-oracle `PriceUpdateV2` accounts, and Metaplex Token Metadata (used by PREDICT).
- **App:** Next.js 16.5 (App Router), React 19.3, Tailwind CSS 4.3, TypeScript 5; `@coral-xyz/anchor` 0.31, `@solana/web3.js` 1.99, `@solana/spl-token` 0.4; Solana wallet adapter (Phantom, Solflare, and Sequitur's own test-wallet adapter) behind a custom modal; TradingView Lightweight Charts 5.3; `next/og` for share-card images.
- **Scripts and bots:** `tsx`, sharing `app/src/lib`.
- **Hosting:** Vercel for the app, any always-on machine for the bots.

## Contributing

The repository is private during the hackathon. If you have access:

1. Branch from `main`; keep commits small and scoped (`feat(app): ...`, `fix(program): ...`, `docs: ...`).
2. Run `npm run test:rust`, `npm --prefix app run lint`, and for anything touching flows or the program, `npm run test:e2e` against `npm run localnet`.
3. Program changes: keep the escrow invariant, update `app/src/idl/` from `anchor build`, and add a check to `app/scripts/e2e-lifecycle.mts`.
4. Docs: when you change a number the docs quote, export it from the code and import it in `app/src/components/docs/facts.ts` so the docs follow.
5. Never commit keys, `.env*.local` files or anything from the keys folders. Always pass `-u` to the Solana CLI: its default cluster may be mainnet.

## Credits and third-party marks

- **PREDICT pm-AMM** (`GV1F…N16y`) is used as deployed on devnet and mainnet; its IDL is vendored in `idls/pm_amm.json` and `app/src/idl/`. `app/src/lib/pm-math.ts` ports its pricing (Moallemi and Robinson, 2024) from `programs/pm_amm/src/pm_math.rs` in `sparkfun-labs/pm-amm`, for quotes only.
- **Pyth** push-oracle `PriceUpdateV2` accounts (shard 0) for SOL/USD, BTC/USD and ETH/USD; **SPL Token** and **SPL Memo**; **Metaplex Token Metadata**, loaded on localnet because PREDICT creates outcome-token metadata.
- **PREDICT's devnet faucet** (`pm-amm-devnet.vercel.app`) for mock USDC.
- **Scaffold:** `create-next-app` (the stock `app/README.md` and SVGs in `app/public/`). **Fonts:** Geist and Newsreader, SIL Open Font License 1.1, license files in `app/assets/fonts/`. **Illustrations** in `app/public/art/` are generated images. **Open-source dependencies** are listed in `package.json`, `app/package.json` and `Cargo.toml`.
- **Logos.** `app/public/logos/` holds the PREDICT, Pyth, USDC, Phantom and Solflare logos, used only to name the integrations they belong to. Sequitur is not affiliated with or endorsed by any of them.
- **No prior Sequitur code.** The repository's first commit is from 2026-12-03, during the hackathon. An early version shipped its own pm-AMM fork; commit `2917340` dropped it for the official PREDICT program.

## License

[MIT](LICENSE), Copyright (c) 2026 mrnetwork0001. The root `package.json` also declares MIT. Fonts in `app/assets/fonts/` are under the SIL Open Font License 1.1. Partner logos belong to their owners.

---

Sequitur is an independent hackathon project, not affiliated with PREDICT or Pyth. It runs on Solana devnet with test tokens that have no value. Prediction markets can lose you money, and the Sequitur program has not been audited.
