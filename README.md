# Sequitur

**Conditional prediction markets on Solana: trade B in the world where A happens, and if A doesn't happen, the escrow returns your stake in full.**

Every Sequitur pair prices one event, B, twice: once in the world where A happens and once in the world where it doesn't. All prices come from the official PREDICT pm-AMM (an automated market maker built for prediction markets); Sequitur adds one small Anchor escrow program that makes the "world" tokens those markets trade in. Everything is measured by one number, the **lift**, P(B|A) − P(B|¬A): how much the market thinks A moves B. *A wrong condition costs nothing: if your world never arrives, the escrow pays the stake back 1:1.*

Built for the Solana Perps & Prediction Markets Hackathon (December 2026), PREDICT pm-AMM bounty · **Devnet only, test tokens with no value** · App: `<APP_URL>` · Demo: `<VIDEO_URL>` · Code: private GitHub repo `mrnetwork0001/Sequitur`, access on request

**Judges, start here:** `<APP_URL>/markets/5`, a pair that ran end to end on devnet with no manual step: created with the resolver bot's key, kept in line by the keeper bot, and settled from Pyth prices (the transactions are [below](#a-real-run-pair-5-end-to-end)). No wallet needed to read it. Then open any pair on `/markets` and type a stake into the trade ticket. The docs live at `/docs`.

---

## Five things to do, no wallet needed to look

| Feature | What it is | Try it without a wallet |
| --- | --- | --- |
| **Read two worlds** | Every pair shows P(A), B if A, B if not A, the **lift**, the implied P(B) = P(A)·P(B\|A) + P(¬A)·P(B\|¬A), escrow volume and branch liquidity. Each market page adds the two worlds as a mosaic, the joint outcome matrix, a lift chart and a table of the underlying PREDICT accounts with each market's resolver. All of it is read straight from Solana accounts in the browser. | `/markets`, then any row. `/markets/6` is an open pair whose A and B are Pyth price conditions. |
| **Trade one world** | Pick a world (A happens, or A doesn't) and a side of B. One transaction does `sequitur::split(N)` (N USDC in, N cA_YES + N cA_NO out) and a PREDICT swap of the world's token into B shares. You keep the other world's token as the refund leg. PREDICT's 2% fee applies to the swapped leg only. The ticket shows average price, shares, the payout in each outcome, the fee and the price impact, and guards against orders that move a thin pool too far (see [Safety](#safety-and-trust-model)). | On `/markets/6`, type `500` into the stake box: the quote rows and the price impact row update without a wallet. The warning box and the **Use $X instead** size need a connected wallet (the burner works). |
| **Get the stake back** | When Market A resolves, the winning conditional token redeems 1:1 for USDC (`redeem` in `programs/sequitur/src/instructions/escrow.rs`). If you traded the world that didn't happen, your untouched refund leg is the winning token, so the full stake comes back with no fee and no price risk. *The condition can be wrong. The escrow still pays.* | `/markets/5`: A settled YES, so every stake placed in the "if A doesn't" world is redeemable 1:1. The refund path is also asserted in the end-to-end test (trader ends at exactly 950 of 1,000 USDC: the wrong-B bet lost 50, the wrong-condition bet came back in full). |
| **Launch a pair** | A form that creates and seeds every market from your wallet in 5 to 7 approvals: optional Market A, `create_pair`, the seed `split`, B-if-A (collateral cA_YES), B-if-not-A (collateral cA_NO), an optional standalone B in USDC, then `link_markets`. Market A can be new, any unresolved USDC market on PREDICT, or a **Pyth price condition** ("SOL/USD above $X at expiry") that the resolver bot creates and settles. Progress is saved per wallet, so an interrupted launch resumes. | `/launch` shows the full form and **Fill quick test pair**; signing needs a wallet. The Pyth option appears when the server holds the resolver key. |
| **Watch the autopilot** | Two bots, no user funds. The **coherence keeper** trades the standalone B market back to the implied blend when the gap reaches 1.5 percentage points, and posts price snapshots every 1 to 2 minutes. The **Pyth resolver** settles price conditions from Pyth's on-chain price at expiry. Each writes what it did into an SPL Memo (`sequitur:{json}`) inside the same transaction, and the app reads its feeds and charts back from those memos. | `/markets/6`: **Coherence keeper** and **Pyth oracle** panels, and the **Lift over time** chart. Or read the raw log: keeper [`DJmK…HNXQ`](https://explorer.solana.com/address/DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ?cluster=devnet), resolver [`CMPa…Dfbz`](https://explorer.solana.com/address/CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz?cluster=devnet). |

### More to explore

| Feature | What it is | Where |
| --- | --- | --- |
| **Portfolio and P&L** | Positions across pairs at mark-to-market value, claimable amounts, **Claim all**, closed positions, and a P&L chart over time. P&L is rebuilt from the wallet's own transactions (token balances before and after each one, last 400 signatures) and valued at the keeper's on-chain price snapshots (`app/src/lib/pnl.ts`). No server database, no sign-up. | `/portfolio` (needs a wallet) |
| **Share cards** | A wallet's result on one pair as a 1200×630 image with its own page and Open Graph preview. The server builds it from chain data only: the URL carries just the wallet and the pair number, so a card can't claim a result that didn't happen. Six states: open, awaiting settlement, closed, won, lost, and *refunded* ("Condition missed · stake refunded"). Cards from devnet say "test funds". Offered after every trade (**View card**) and on the portfolio. | `/card/<wallet>/<pairId>`, image at `/api/card/<wallet>/<pairId>` (`?theme=light`, `?format=json`) |
| **Creator tools** | For the wallet that controls a pair's markets: resolve A and the B markets after expiry, and recover liquidity (`withdraw_liquidity` before resolution, `claim_lp_residuals` + `claim_winnings` after). The registry admin also gets the feature toggle. | Market page, when connected as creator or admin |
| **Explainers** | The landing page walks through the mechanism (split, swap, hold, settle), interactive two-worlds sliders, a payoff tree for each world and side, live pairs read from the chain, and the escrow invariant. | `/`, sections `#mechanism`, `#worlds`, `#payoffs`, `#escrow` |
| **Charts** | Lift over time with keeper fixes as markers, and portfolio P&L, drawn with TradingView Lightweight Charts and themed to the app. | Market page, `/portfolio` |
| **Devnet faucet and burner** | **Get test USDC** in the header asks PREDICT's devnet faucet for mock USDC (one request per wallet per hour) and tops up SOL for gas: a devnet airdrop, or 0.05 SOL from the deployment's faucet wallet when the airdrop fails. A burner wallet (a throwaway key in the browser) is offered on test clusters only. | Header, after connecting |
| **Docs** | Product and developer documentation. | `/docs` |

**The shell.** The header has three tabs (Markets, Portfolio, Launch), a cluster badge (amber on test clusters), the wallet's USDC and SOL balance, the faucet button, a light/dark theme toggle and the wallet button. **Connect** opens Sequitur's own modal listing Phantom, Solflare and, off mainnet, the burner wallet. Every wallet flow runs in a **transaction modal** that shows each step and what it is waiting on (preparing, approve in your wallet, confirming on Solana), simulates each transaction before the wallet sees it, and links the result on the explorer. Pair data refreshes every 15 seconds and the bot log every 20 seconds (paused while the tab is hidden). `/app` redirects to `/markets`.

## Why conditional collateral is essential

A Sequitur pair is three or four PREDICT markets held together by one rule: a branch market's collateral only has value in its own world.

- **No escrow, no refund.** A split mints one cA_YES and one cA_NO per USDC, and only the winning one redeems. The leg you didn't trade is the refund (`split` and `redeem` in `programs/sequitur/src/instructions/escrow.rs`).
- **No conditional collateral, no lift.** `link_markets` only accepts a B-if-A market collateralized in the pair's cA_YES and a B-if-not-A market collateralized in its cA_NO (`InvalidBranchACollateral`, `InvalidBranchNotACollateral` in `link_markets.rs`). That is what makes P(B|A) and P(B|¬A) two separate, tradable prices.
- **No PREDICT, no prices.** Sequitur has no pricing code and holds no pools. Every quote, fill and resolution is PREDICT's; the program reads PREDICT `Market` accounts through `declare_program!(pm_amm)` and the official IDL in `idls/pm_amm.json`, and `Account<Market>` checks they are owned by the PREDICT program.
- **Market A decides, nobody else.** `redeem` reads `winning_side` from Market A's own account and refuses the losing token (`NotWinningToken`). Sequitur has no resolution logic of its own.
- **One party answers "did B happen" in both worlds.** Both branch markets must have the pair creator as their PREDICT authority (`BranchAuthorityMismatch`), so the two worlds can't be resolved inconsistently by different people.

## Architecture

Sequitur has four layers:

- **The chain:** Solana devnet holds the PREDICT pm-AMM, the Sequitur escrow, Pyth's price accounts and the bots' memo log.
- **The app:** one Next.js 16 app. Pages build and simulate every user transaction in the browser; the wallet signs it. A handful of API routes cover the faucet, Pyth reads, the Pyth condition launcher and share cards.
- **The bots:** one long-lived Node process (`npm run bots`) runs the coherence keeper and the Pyth resolver.
- **No database.** Positions, P&L, bot history and share cards are all rebuilt from chain data.

The diagrams render on GitHub.

### System overview

```mermaid
flowchart LR
  subgraph People["People"]
    direction TB
    TR["Traders and judges<br/>Phantom, Solflare, burner"]
    CR["Pair creators"]
  end

  subgraph App["Next.js 16 app, Vercel root app/"]
    direction TB
    UI["Pages<br/>/markets, /portfolio, /launch, /card"]
    LIB["Client libraries<br/>lib/flows, lib/predict, lib/sequitur, lib/pnl"]
    API["API routes<br/>faucet, oracle/condition, pyth, bots, card"]
    UI --> LIB
  end

  subgraph Bots["Bots, a long-lived machine"]
    direction TB
    KEEP["Coherence keeper<br/>tick every 20 s"]
    RES["Pyth resolver<br/>tick every 15 s"]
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
```

**One app, three route groups.** `app/src/app/page.tsx` is the landing page. `app/src/app/(app)/` holds Markets, Portfolio and Launch inside the shared shell and wallet providers. `app/src/app/card/` is the public share-card page, outside the wallet providers. The browser and the Node scripts share the same libraries (`app/src/lib/*` are isomorphic), so the end-to-end test, the seed scripts, the bots and the UI build identical transactions.

**State.** There is none off-chain. `loadPairViews` (`lib/pairs.ts`) reads every `ConditionalPair` with `getProgramAccounts` and joins it with its PREDICT markets. Wallet history comes from the wallet's own signatures. Bot history comes from the bots' memos. The only caches are in memory: 10 seconds for `/api/pyth` and 30 seconds for share cards.

**Scheduling.** The bots loop on their own timers (keeper 20 s, snapshots 60 s on localnet and 120 s elsewhere, resolver 15 s), so they need a machine that stays up. Vercel serves only the app.

### Who holds which key

```mermaid
flowchart LR
  TW["Trader wallet"] -- "split, merge, redeem,<br/>its own tokens only" --> SEQ["Sequitur escrow"]
  PDA["Pair PDA<br/>no private key"] -- "mints cA tokens,<br/>releases vault USDC" --> SEQ
  CRK["Pair creator"] -- "link_markets once,<br/>resolves its own markets" --> PM["PREDICT markets"]
  ADM["Registry admin<br/>the deployer"] -- "set_featured only" --> SEQ
  UPG["Upgrade authority<br/>the deployer"] -- "can replace the program" --> SEQ
  KK["Keeper key<br/>bots machine"] -- "swaps with its own USDC" --> PM
  RK["Resolver key<br/>bots machine and Vercel"] -- "creates and resolves<br/>Pyth markets it owns" --> PM
  FK["Faucet key<br/>Vercel"] -- "0.05 SOL for gas" --> TW
```

| Key | Lives in | Can | Can never |
| --- | --- | --- | --- |
| Trader wallet | Phantom, Solflare, or the burner in the browser | Split, merge and redeem with its own token accounts, trade on PREDICT, claim | Move another wallet's tokens or the vault |
| Pair PDA (`[b"pair", pair_id]`) | Derived by the program, no private key | Mint cA_YES / cA_NO and release vault USDC, only inside `split`, `merge` and `redeem` | Release more USDC than the cA tokens burned in the same instruction |
| Pair creator | Its own wallet | Link the branch markets once, resolve the PREDICT markets it created, withdraw its liquidity | Touch the escrow vault, relink a pair, resolve markets it didn't create |
| Registry admin, deployer [`EaVM…gNXd`](https://explorer.solana.com/address/EaVMsvjjKQs7qT1uqv4K2vimnpA625XGRxtZg33BgNXd?cluster=devnet) | The deployer's machine | `set_featured` | Move funds or resolve markets through Sequitur |
| Upgrade authority, same deployer | The deployer's machine | Upgrade the Sequitur program | Nothing is out of reach: this is the largest trust assumption until it moves to a multisig |
| Keeper [`DJmK…HNXQ`](https://explorer.solana.com/address/DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ?cluster=devnet) | Bots machine, keys folder | Swap its own USDC on standalone B markets, post memos | Touch user funds or a vault, resolve anything |
| Resolver [`CMPa…Dfbz`](https://explorer.solana.com/address/CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz?cluster=devnet) | Bots machine, and `SEQUITUR_KEY_RESOLVER` on the host if Launch should offer Pyth conditions | Create and seed Pyth markets, resolve markets whose PREDICT authority it is | Resolve anyone else's market or touch a vault. As authority it could resolve its own markets either way: the bot code follows Pyth and posts the price evidence, which makes a wrong call visible, not impossible |
| Faucet [`FDMr…kHP6`](https://explorer.solana.com/address/FDMrRo7wzefbWL9mTW8aB37HR7kUttMUF5ynerf4kHP6?cluster=devnet) | `SEQUITUR_KEY_FAUCET` on the host | Send 0.05 SOL to a wallet holding under 0.01 SOL, devnet only | Anything else: the route only builds a System transfer, and returns 404 on mainnet |

### The data pipeline

```mermaid
flowchart LR
  ACC["Chain accounts<br/>ConditionalPair, PREDICT Market"] --> VIEW["loadPairViews<br/>lib/pairs.ts"]
  VIEW --> PV["PairView<br/>P(A), P(B if A), P(B if not A),<br/>lift, implied P(B), depth, status"]
  PV --> LIST["Markets list<br/>and market page"]
  PV --> QUOTE["Quote and impact guard<br/>lib/flows.ts"]
  PV --> KEEP["Keeper gap check<br/>scripts/bots.mts"]
  KEEP --> OBS["obs and fix memos"]
  OBS --> LIFT["Lift chart"]
  TXS["Wallet's own transactions<br/>pre and post token balances"] --> PNL["computePnl<br/>lib/pnl.ts"]
  OBS --> PNL
  PV --> PNL
  PNL --> PORT["Portfolio P and L"]
  PNL --> CARD["Share card<br/>lib/card.ts"]
```

`PairView` is the single view model. Prices are each market's YES price from PREDICT's pm-AMM state (`yesPrice` in `lib/predict.ts`, using the math ported in `lib/pm-math.ts`), and `causality()` derives the lift, the implied P(B) and the gap to a standalone B. Branch-pool depth is valued in USDC by weighting the cA_YES pool by P(A) and the cA_NO pool by 1 − P(A).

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

The escrow invariant holds at every step: before A resolves, vault USDC = cA_YES supply = cA_NO supply; after, vault USDC = the winning token's supply. Matched cA_YES + cA_NO can be merged back to USDC at any time. On 2026-12-06 all six devnet pairs satisfied it (for pair #5, settled YES: vault 560,000,000 = cA_YES supply 560,000,000 raw units).

### The autopilot: keeper and resolver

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

The keeper's trades are its own: it buys or sells the standalone B market like any user and never touches a branch market or the escrow. A fix is capped (buys by `KEEPER_MAX_USDC`, 60 USDC on devnet and 500 on localnet; sells by the inventory the keeper holds), so one large dislocation can take more than one tick to close, as it did on pair #5 below. The resolver only acts on markets where it is PREDICT's authority and whose name parses as `SOL|BTC|ETH/USD above|below $X` (`parseCondition` in `lib/bots.ts`).

### Guard rails on a trade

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

Slippage tolerance (0.5%, 1% or 2%, default 1%) only protects against the price moving between quote and execution. The impact guard covers the other risk: an order that moves the price itself. "Room" catches a 91% to 100% move that looks small in points but leaves almost no upside.

### Trader onboarding

```mermaid
flowchart TB
  subgraph S1["Set up, devnet"]
    direction LR
    A1["Connect<br/>Phantom, Solflare or burner"] --> A2["Get test USDC<br/>PREDICT faucet plus SOL gas"]
  end
  subgraph S2["Trade, one transaction each"]
    direction LR
    B1["Pick a pair<br/>/markets"] --> B2["Pick a world<br/>and a side of B"] --> B3["split + swap<br/>refund leg kept"]
  end
  subgraph S3["Exit or settle"]
    direction LR
    C1["Close early<br/>sell shares, merge"] -.-> C2["Claim or refund<br/>Claim all on /portfolio"] --> C3["Share card<br/>/card/wallet/pair"]
  end
  S1 -- "then" --> S2
  S2 -- "then" --> S3
```

Close position (before A resolves) sells open branch shares back to their pools and merges matched cA_YES + cA_NO into USDC in one transaction. After resolution, **Settle** or **Redeem refund** bundles PREDICT's `claim_winnings` with Sequitur's `redeem`.

### Launching a pair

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

Limits enforced by the form and the program: titles up to 96 bytes and category up to 24 (`MAX_TITLE_LEN`, `MAX_CATEGORY_LEN`), markets running at least 5 minutes, opening prices between 1% and 99%, at least 10 USDC of liquidity per market, and B ending no earlier than A. The Pyth route (`POST /api/oracle/condition`) also checks expiry between 5 minutes and 90 days out and seeds 50 USDC from the resolver on devnet. With a Pyth condition, the resolver settles A; the branch markets belong to the creator, who resolves them.

### A real run: pair #5, end to end

Pair #5, "If SOL/USD above $56 at expiry, then BTC/USD above $42,650 at expiry", was launched on devnet by `npm run seed:oracle` with the resolver bot as creator, so every one of its four markets settles from Pyth. All times UTC.

1. **Created** on 2026-12-05 at 23:36:57 (`create_pair`), linked at 23:37:03 and featured by the registry admin at 23:37:04.
2. **Kept coherent.** Nine seconds after a 500 USDC order in the B-if-A pool (23:47:47), the keeper found the standalone B market 33.28 pp above its implied blend. It sold its YES inventory at 23:47:56 ([`XBiC…Ky1n`](https://explorer.solana.com/tx/XBiCSfYtcF3NYH3WwA4hN2APGrBkaVXeJ3cQQf2Fdta5ZPU459nhd9m1LRkbVp2NiUQuZ6Da3B8p6wAJTteKy1n?cluster=devnet), gap 33.28 → 21.03 pp) and bought NO at 23:48:20 ([`5Uiw…eS6i`](https://explorer.solana.com/tx/5UiwaoiJhQ5rjK4ZHY6CtSJYc22Zq9xA3zpE1HV7abn3ZhCyoDppMvEnvJybPwxQRXANYm5WyUTWU2aPPagneS6i?cluster=devnet), gap 21.02 → 0 pp).
3. **A settled.** Market A expired at 23:56:55. Pyth SOL/USD published 56.535919 at 23:57:00, and the resolver resolved A **YES** at 23:57:08 ([`2n51…uLtV`](https://explorer.solana.com/tx/2n51M2wfuDFqRjo1fdzqPH2wXK8BrNksWeqY9yQBDei95UThfXijVao1D44CLqXPwBNUsgAL4CuTz1jNfr1euLtV?cluster=devnet)), reading account [`7UVi…jLiE`](https://explorer.solana.com/address/7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE?cluster=devnet).
4. **B settled.** The three B markets expired at 23:59:55. Pyth BTC/USD published 42983.915663 at 2026-12-06 00:00:32, and the resolver resolved all three **YES**: standalone B at 00:01:33 ([`5JH4…5iWw`](https://explorer.solana.com/tx/5JH4gPLQ1mNy5D2aa57YXJFyUKzvsynicoVTo2VxhonSo71xceN8mHA7yb6yywSMRMei6djryMgxmCdmeM9f5iWw?cluster=devnet)), B if A at 00:01:35 ([`4cGn…MrrV`](https://explorer.solana.com/tx/4cGn8CuhnE9wJWocRfuJ7ZXz1eRaz1yK6Ec4D7QxEhzNPg3JAVsmJaWxFxCnY9YHNk8kM9XCzFp5TQrZPw8pMrrV?cluster=devnet)) and B if not A at 00:01:37 ([`4GUy…K9dS`](https://explorer.solana.com/tx/4GUy5P38MUZDXpiVkv4Nf7r4uxza3LGwJf6o3YMeD94o9fWD9Lt7rrdeNU8eZJMvKctcRr7ust68e5kFuiyiK9dS?cluster=devnet)), reading account [`4cSM…PSPo`](https://explorer.solana.com/address/4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo?cluster=devnet).

Each resolution transaction carries PREDICT's `ResolveMarket` instruction and an SPL Memo with the evidence. The memo on the A resolution reads:

```
sequitur:{"k":"res","m":"HE9ZYZ3tmvnJRyvrWxWfr61MX2oHa28LyTX6Deuutgvi","f":"SOL/USD","op":">","strike":56,"px":56.535919,"t":1796515020,"acc":"7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE","side":"yes"}
```

Because A resolved YES, cA_YES now redeems 1:1 and every stake placed in the "if A doesn't" world is a full refund.

## Safety and trust model

- **The escrow can only do three things with money.** `split` takes N USDC and mints N of each conditional token; `merge` burns N of each and pays N; `redeem` burns N of the winning token and pays N. Every payout is matched by a burn in the same instruction, and `merge` and `redeem` also check `vault.amount >= amount` (`InsufficientVault`). There is no admin withdraw and no fee.
- **Hard limits in the program.** `split` is refused once Market A resolves (`ConditionAlreadyResolved`), `redeem` before it resolves (`ConditionNotResolved`) and for the losing token (`NotWinningToken`). `create_pair` needs an unresolved Market A in the same collateral (`CollateralMismatch`); `link_markets` is creator-only, one time, with distinct markets and the collateral and authority checks above.
- **Price protection.** Every swap carries a minimum output from the quote minus the slippage tolerance, enforced by PREDICT. The ticket's impact guard warns at 5 pp or 20% of the room to 100%, asks for an explicit confirmation at 15 pp or 50%, and refuses an order whose shares can't pay back its cost (`impactLevel`, `maxCalmStake` in `app/src/lib/flows.ts`). Every transaction is simulated before the wallet is asked (`prepareTransaction` in `app/src/lib/tx.ts`).
- **The bots hold no user funds.** The keeper trades its own balance (buys of at most `KEEPER_MAX_USDC` per fix) with a 1% slippage limit. The resolver resolves only markets it created. Both log every action on-chain with its inputs. They run on the operator's machine, which is a trust assumption.
- **Test-cluster gates.** The faucet route, the Pyth condition route and the burner wallet are disabled on mainnet (the burner and the faucet button follow `DEMO_FEATURES` in `app/src/lib/config.ts`; both routes return 404 on mainnet). The bots refuse to start on mainnet unless `BOTS_MAINNET=yes`, and the seed scripts refuse outright.
- **Resolvers are visible.** Every market page lists each PREDICT market's resolver. `NEXT_PUBLIC_TRUSTED_CREATORS` hides other creators' unfeatured pairs behind **Show unverified**, and the registry admin can feature pairs.
- **Upgrade authority.** The deployer key can upgrade the program on devnet. Before mainnet it should move to a multisig (`scripts/deploy.sh` prints the command).
- **Tests.** 2 hand-written Rust unit tests pass (11 tests in the run, 9 of them generated by Anchor macros). The end-to-end lifecycle test against the official PREDICT binary is described in [Tests](#tests). Sequitur has not had an external audit.

## What's real and what's simulated

| Real | Simulated or not live yet |
| --- | --- |
| The Sequitur program on devnet, [`7ZXC…zFKp`](https://explorer.solana.com/address/7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp?cluster=devnet) | **Money:** devnet mock USDC from PREDICT's faucet has no value |
| The official PREDICT pm-AMM, [`GV1F…N16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet): every price, fee, fill and resolution | **Mainnet:** not deployed (the program ID has no account on mainnet as of 2026-12-06). `deploy:mainnet` exists but has not been run |
| Pyth price accounts on devnet, read by the resolver and shown in the app | **Demo pairs #1 to #4:** questions written by the team and seeded with thin liquidity by the deployer key, which is their PREDICT authority: they settle when that key resolves them, not from an oracle |
| Keeper swaps and resolver settlements, with their memos | **Opening prices:** set by each pair's creator at launch; with little devnet trading, prices mostly reflect seeds, keeper fixes and test trades |
| Portfolio P&L and share cards, rebuilt from real transactions | **Landing explainers:** the sliders and payoff tree are illustrations; the hero shows "Illustrative pair" until it can read a live one |
| | **Localnet:** a stand-in USDC mint at the mainnet USDC address, and Pyth prices read from mainnet |

## Tech stack

Rust and Anchor 0.31.1 (`anchor-lang`, `anchor-spl`), built for devnet with Agave 4.1.2 `cargo-build-sbf --arch v3`; Next.js 16.5 (App Router) with React 19.3 and Tailwind CSS 4.3; TypeScript 5; `@coral-xyz/anchor` 0.31, `@solana/web3.js` 1.99 and `@solana/spl-token` 0.4; Solana wallet adapter (Phantom, Solflare, Unsafe Burner) behind a custom modal; TradingView Lightweight Charts 5.3; `next/og` for share-card images; `tsx` for scripts and bots; on-chain: PREDICT pm-AMM, SPL Token, SPL Memo, Pyth push-oracle `PriceUpdateV2` accounts, Metaplex Token Metadata (used by PREDICT); hosting: Vercel for the app, any always-on machine for the bots.

## Run it locally

**Prerequisites:** Node.js and npm, Rust with cargo, the Solana CLI with `solana-test-validator`, Anchor CLI 0.31.1, Python 3 (writes the USDC fixture) and `bc` (used by `deploy.sh`).

Localnet mirrors mainnet: it loads the real PREDICT and Metaplex binaries dumped from mainnet and puts a mintable stand-in at the mainnet USDC address.

```bash
npm install && (cd app && npm install)
anchor build
npm run fetch-programs              # once: dumps PREDICT + Metaplex from mainnet into tests/fixtures/
npm run localnet                    # terminal 1: fresh validator on :8899
npm run seed                        # terminal 2: registry + 4 demo pairs + sample trades
npm run seed:oracle                 # optional: 2 Pyth-resolved pairs, created by the resolver key
cp app/.env.example app/.env.local  # defaults to localnet
npm run dev                         # http://localhost:3000
npm run bots                        # optional, terminal 3: keeper + resolver
```

Connect the burner wallet and click **Get test USDC**: on localnet that mints 5,000 USDC and airdrops 2 SOL. To try settlement end to end, use **Launch → Fill quick test pair**; once the markets pass their end time (at least 5 minutes), the creator tools on the market page resolve them.

### Environment

| Variable | What it does |
| --- | --- |
| `NEXT_PUBLIC_CLUSTER` | `localnet`, `devnet` or `mainnet`. Unset means `localnet`. Picks the default RPC and USDC mint, and turns the faucet, burner and Pyth launcher off on mainnet. |
| `NEXT_PUBLIC_SOLANA_RPC` | Browser RPC. Defaults to `127.0.0.1:8899`, the public devnet or the public mainnet endpoint. Use a dedicated RPC on mainnet: the public one rate-limits `getProgramAccounts`. |
| `NEXT_PUBLIC_USDC_MINT` | Overrides the collateral mint. Defaults to mainnet USDC on localnet and mainnet, PREDICT's mock USDC `3WQ8…MEWZ` on devnet. |
| `NEXT_PUBLIC_KEEPER_ADDRESS`, `NEXT_PUBLIC_RESOLVER_ADDRESS` | Bot wallets whose memos the app reads. Unset: `/api/bots` reads them from the server keys; with neither, the feeds and lift chart stay empty. |
| `NEXT_PUBLIC_SITE_URL` | Absolute base for Open Graph images, so share-card previews work. Falls back to `VERCEL_URL`, then `http://localhost:3000`. |
| `NEXT_PUBLIC_TRUSTED_CREATORS` | Comma-separated creator wallets. When set, other creators' unfeatured pairs hide behind **Show unverified**. |
| `NEXT_PUBLIC_PRIORITY_FEE_MICROLAMPORTS` | Priority fee on user transactions. Default 50,000 on mainnet, 0 elsewhere. |
| `NEXT_PUBLIC_PYTH_RPC` | Where Pyth accounts are read. Default: the cluster RPC, or mainnet when on localnet. |
| `SEQUITUR_KEY_<NAME>` | Server key as a JSON byte array, for hosts without a keys folder. `SEQUITUR_KEY_RESOLVER` enables **Launch → Pyth price condition**; `SEQUITUR_KEY_FAUCET` enables the SOL gas fallback on devnet. Unset: those features are off. |
| `SEQUITUR_KEYS_DIR` | Server keys folder. Default `../.localnet-keys`, `../.devnet-keys` or `../.mainnet-keys` by cluster (all git-ignored). |
| `SOLANA_RPC_URL`, `PYTH_RPC_SERVER` | Optional server-side RPCs for the faucet and Pyth launcher, and for `/api/pyth`. |
| `KEEPER_SECONDS`, `OBS_SECONDS`, `RESOLVER_SECONDS` | Bot timers: 20, 60 on localnet or 120 elsewhere, and 15 seconds. |
| `KEEPER_MAX_USDC`, `PYTH_GRACE_SECONDS`, `BOTS_MAINNET` | Largest keeper fix (500 localnet, 60 elsewhere), resolver grace after expiry (1,200 s), and the mainnet opt-in for the bots. |
| `SEED_SCALE`, `ORACLE_MINUTES` | Seed liquidity scale for `npm run seed` (0.1 on devnet) and the short Pyth pair's lifetime for `seed:oracle` (12 minutes). |

### Tests

```bash
npm run test:rust   # cargo test -p sequitur
npm run test:e2e    # full lifecycle on localnet against the official PREDICT binary, about 6 minutes
```

**Test status (2026-12-06):**

- **`npm run test:rust`:** `test result: ok. 11 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s`. Two of these are hand-written (`winning_mint_follows_market_a_outcome`, `unresolved_or_unknown_side_has_no_winner` in `state.rs`); the other nine are generated by Anchor's macros (`test_id` and the IDL builders).
- **`npm run test:e2e`:** not re-run for this README, because it needs a local validator. It was added in commit `dfc6c81` (2026-12-05). `app/scripts/e2e-lifecycle.mts` uses the same library code as the browser and checks: launch and opening prices (P(A) ≈ 40%, P(B|A) ≈ 70%, P(B|¬A) ≈ 45%, lift ≈ +25 pp); a protected trade that debits exactly 100 USDC, keeps 100 cA_NO and fills within 0.2% of the quote; rejection of an unreachable minimum output; merge; open and close a position; resolution of A NO and all B markets YES; refusal of a late split and of redeeming the losing token; the 1:1 refund (the trader ends at exactly 950 of 1,000 USDC); LP recovery through `claim_lp_residuals`; and the escrow invariant after every phase.

## Deploying

1. **Program on devnet.** Devnet only accepts SBPF v3 programs. The live build used Agave 4.1.2: `cargo-build-sbf --arch v3`, then the 4.1.2 `solana program deploy` with `--max-len 480000`, because the default Solana CLI 2.1.0 can't parse v3 ELF files. `scripts/deploy.sh` (`npm run deploy:devnet`) has not been updated for this yet: it calls whichever `solana` is on your `PATH` and, on a first deploy, sets `--max-len` to the file size. The deployed program: [`7ZXC…zFKp`](https://explorer.solana.com/address/7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp?cluster=devnet), upgradeable by the deployer [`EaVM…gNXd`](https://explorer.solana.com/address/EaVMsvjjKQs7qT1uqv4K2vimnpA625XGRxtZg33BgNXd?cluster=devnet), 480,000 bytes, last deployed in slot 529,910,113.
2. **Registry.** `deploy.sh` runs `app/scripts/init-registry.mts` after deploying; the signer becomes admin. On devnet the registry is [`sU1u…h9zz`](https://explorer.solana.com/address/sU1uGFpwDe8Fo442q4cEwHpXpRamU6xiQgDwd1zh9zz?cluster=devnet), admin = the deployer, initialized 2026-12-05 at 23:35:45 UTC, holding 6 pairs on 2026-12-06.
3. **Pairs.** `npm run seed` with `NEXT_PUBLIC_CLUSTER=devnet` created pairs #1 to #4 from the deployer key; `npm run seed:oracle` created the Pyth pairs #5 and #6 from the resolver key. Both scripts need the creator to hold PREDICT mock USDC.
4. **App on Vercel.** Set Root Directory to `app`. Environment: `NEXT_PUBLIC_CLUSTER=devnet`, `NEXT_PUBLIC_SOLANA_RPC`, `NEXT_PUBLIC_KEEPER_ADDRESS=DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ`, `NEXT_PUBLIC_RESOLVER_ADDRESS=CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz`, `NEXT_PUBLIC_SITE_URL=<APP_URL>`, and optionally `SEQUITUR_KEY_RESOLVER` and `SEQUITUR_KEY_FAUCET` as JSON byte arrays (`<RESOLVER_KEY_JSON>`, `<FAUCET_KEY_JSON>`). `NEXT_PUBLIC_*` values are inlined at build time, so set them before building. `next.config.ts` ships the card fonts and backdrop with `/api/card/**`.
5. **Bots on an always-on machine.** Vercel can't host a loop, so run `npm run bots` on a VPS or similar with `NEXT_PUBLIC_CLUSTER=devnet`, an RPC, and the keeper and resolver keys in `.devnet-keys/` (or `SEQUITUR_KEY_KEEPER` / `SEQUITUR_KEY_RESOLVER`). On start it tops up both wallets (devnet airdrop, PREDICT faucet) and prints the two public addresses to put in the app's env. Keep the resolver funded: each Pyth condition from Launch seeds 50 USDC.
6. **Live URL:** `<APP_URL>`.
7. **First live run.** Pair #5 settled on devnet end to end on 2026-12-05/06 with the keeper and resolver running and no manual step after the seed script; see [A real run](#a-real-run-pair-5-end-to-end).

## Repository map

```
programs/sequitur/src/
  lib.rs                      7 instructions; declare_program!(pm_amm) for PREDICT's accounts
  state.rs                    SequiturRegistry, ConditionalPair, events, 2 unit tests
  constants.rs                PDA seeds, title limits, PREDICT winning_side values
  errors.rs                   17 SequiturError codes
  instructions/
    initialize_registry.rs    registry and set_featured
    create_pair.rs            pair, cA_YES / cA_NO mints and vault on an unresolved USDC Market A
    link_markets.rs           branch collateral and creator-authority checks
    escrow.rs                 split, merge, redeem
idls/pm_amm.json              official PREDICT pm-AMM IDL
app/
  src/app/
    page.tsx                  landing page (/)
    (app)/                    /markets, /markets/[id], /portfolio, /launch inside the shell
    app/page.tsx              /app redirects to /markets
    card/[wallet]/[pair]/     public share-card page
    api/faucet/               test USDC and SOL, never on mainnet
    api/oracle/condition/     resolver creates and seeds a Pyth Market A
    api/pyth/                 cached Pyth prices for the browser
    api/bots/                 keeper and resolver addresses
    api/card/[wallet]/[pair]/ share-card PNG or JSON
  src/lib/
    config.ts                 cluster, RPC, mints, program IDs, test-cluster gates
    predict.ts                PREDICT PDAs, decoding, quotes, instruction builders
    pm-math.ts                port of PREDICT's pm-AMM pricing math
    sequitur.ts               escrow PDAs, decoding, instruction builders
    pairs.ts                  PairView, holdings, mark-to-market
    flows.ts                  trade, impact guard, close, claims, launch, resolve, liquidity
    tx.ts                     simulate-then-size compute budget, priority fee, decoded errors
    bots.ts                   memo records, Pyth decoding, price conditions
    pnl.ts                    P&L from the wallet's transactions and keeper snapshots
    card.ts, card-shared.ts, card-image.tsx   share-card data and image
    server-keys.ts            server keypairs from a folder or SEQUITUR_KEY_<NAME>
    art.ts, format.ts, theme.ts
  src/components/             shell, wallet and transaction modals, markets, market page,
                              trade ticket, position, creator tools, portfolio, launch,
                              autopilot panels, charts, share cards, landing sections
  src/hooks/                  wallet transactions, holdings, bot log poller, portfolio P&L
  src/idl/                    generated IDLs and types for Sequitur and PREDICT
  scripts/
    bots.mts                  coherence keeper + Pyth resolver
    seed-demo.mts             registry and 4 demo pairs
    seed-oracle.mts           2 Pyth-resolved pairs from the resolver key
    e2e-lifecycle.mts         end-to-end lifecycle test
    init-registry.mts         idempotent registry setup
    node-utils.mts            key loading, sending, funding helpers
    import-art.mjs            copies illustrations into public/art
  assets/fonts/               Geist and Newsreader for share-card images (OFL 1.1)
  public/art/, public/logos/  illustrations and partner logos
scripts/
  deploy.sh                   deploy Sequitur and initialize the registry
  localnet.sh                 validator with PREDICT, Metaplex, USDC stand-in and Sequitur
  fetch-programs.sh           dump PREDICT and Metaplex from mainnet
  usdc-fixture.py             writes the USDC stand-in mint account
tests/fixtures/               dumped .so binaries (git-ignored)
Anchor.toml, Cargo.toml       Anchor 0.31.1 workspace, same program ID on every cluster
```

## Third-party marks

`app/public/logos/` holds the PREDICT, Pyth, USDC, Phantom and Solflare logos, used only to name the integrations they belong to. Sequitur is not affiliated with or endorsed by any of them.

## Pre-existing work and credits

- **PREDICT pm-AMM** (`GV1F…N16y`) is used as deployed on devnet and mainnet; its IDL is vendored in `idls/pm_amm.json` and `app/src/idl/`. `app/src/lib/pm-math.ts` ports its pricing (Moallemi and Robinson, 2024) from `programs/pm_amm/src/pm_math.rs` in `sparkfun-labs/pm-amm`, for quotes only.
- **Pyth** push-oracle `PriceUpdateV2` accounts (shard 0) for SOL/USD, BTC/USD and ETH/USD; **SPL Token** and **SPL Memo**; **Metaplex Token Metadata**, loaded on localnet because PREDICT creates outcome-token metadata.
- **PREDICT's devnet faucet** (`pm-amm-devnet.vercel.app`) for mock USDC.
- **Scaffold:** `create-next-app` (the stock `app/README.md` and SVGs in `app/public/`). **Fonts:** Geist and Newsreader, SIL Open Font License 1.1, license files in `app/assets/fonts/`. **Illustrations** in `app/public/art/` are generated images. **Open-source npm and crate dependencies** are listed in `package.json`, `app/package.json` and `Cargo.toml`.
- **No prior Sequitur code.** The repository's first commit is from 2026-12-03, during the hackathon. An early version shipped its own pm-AMM fork; commit `2917340` dropped it for the official PREDICT program.

## License

The root `package.json` declares MIT, but there is no `LICENSE` file yet and the Rust crate declares no license. Fonts are under the SIL Open Font License 1.1. Partner logos belong to their owners.

---

Sequitur is an independent hackathon project, not affiliated with PREDICT or Pyth. It runs on Solana devnet with test tokens that have no value. Prediction markets can lose you money, and the Sequitur program has not been audited.
