# Sequitur: Conditional Prediction Markets on Solana

> **Trade what causes what.** `IF A → THEN B` markets (`P(B | A)`) on the `$PREDICT` pm-AMM,
> with a full refund of your stake if the condition doesn't happen.

Prediction markets price events in isolation (`P(A)`, `P(B)`). If you only believe
"SOL > $400 *if* the Fed cuts", today you also carry the risk that the Fed holds.
Sequitur links pm-AMM markets into conditional pairs so you take only the risk you mean to.

## What you can do

| Feature | How it works |
| --- | --- |
| **Protected IF → THEN** | One atomic tx splits `1 USDC → 1 A_YES + 1 A_NO` on Market A, keeps `A_NO` in your wallet, and deploys `A_YES` into Market `B \| A=YES`. If A resolves NO, your `A_NO` redeems 1:1, so **100% of your stake comes back**. |
| **Correlated parlay (A ∧ B)** | Swaps both A legs into your chosen branch and deploys all of it into `B \| A`, priced at `P(A)·P(B\|A)` instead of naive independent odds. |
| **Implied causality** | Live pool reserves give `P(A)`, `P(B\|A)`, `P(B\|¬A)` → causal lift `Δ = P(B\|A) − P(B\|¬A)` and the Bayes-implied `P(B)`, compared against a standalone B market when one exists. |
| **One-click claims** | After resolution, a refund (`A_NO` → USDC) or a conditional win (`B\|A` shares → `A_YES` → USDC) is a single signed transaction. |

The refund is not pushed by an escrow: it is the `A_NO` token you already hold. The program never
custodies funds, and you claim it whenever you like after A resolves NO.

## Architecture

```
programs/
├── pm_amm/      $PREDICT Gaussian pm-AMM (Abramowitz–Stegun Φ, Newton–Raphson invariant)
└── sequitur/    Conditional pair registry + atomic CPI router
    ├── create_conditional_pair   links Market A, B|A (collateral A_YES), B|¬A (collateral A_NO), optional B
    ├── trade_if_then             USDC → A_YES + A_NO (keep refund leg) → B|cond      (~263k CU)
    ├── trade_parlay              USDC → chosen A leg → B|cond                       (~398k CU)
    └── redeem_conditional_win    B|cond shares → A tokens → USDC in one tx
app/            Next.js 16 terminal (wallet adapter: Phantom, Solflare)
├── src/lib/sequitur-tx.ts        transaction builders shared by the browser wallet and the server
├── src/lib/solana-server.ts      seeding, overview, faucet, sandbox (server authority)
└── scripts/e2e-wallet.mts        end-to-end test of the wallet path
scripts/
├── localnet.sh                   local validator with both programs preloaded (upgradeable)
└── deploy-devnet.sh              devnet deploy + server authority funding
```

`min_b_out` (and `min_a_out` for parlays) is enforced on the **total** shares the trader receives,
so the UI's quote with 3% tolerance is a real slippage guard.

## Who signs what

- **Your wallet** signs every trade and every claim. Transactions are built in the browser
  (`sequitur-tx.ts`) and sent through the wallet adapter.
- **The server authority** creates markets, mints the test USDC used by the faucet, and resolves
  **sandbox** pairs once their trading window closes (an oracle's job in production). It refuses to
  resolve any pair that the sandbox didn't create.
- With no wallet connected, a server-held **demo wallet** signs instead, so the app still works for
  a quick look.

## Quick start (localnet)

Requires Rust, Solana CLI 2.1, Anchor 0.31.1 and Node 20+.

```bash
npm install && npm --prefix app install
anchor build

# terminal 1: validator with both programs loaded
npm run localnet

# terminal 2: web app on http://localhost:3000 (seeds 5 demo pairs on first load)
npm run dev
```

Set Phantom or Solflare to a custom RPC at `http://127.0.0.1:8899`, connect, and press **+$5k**
to fund your wallet with test USDC and SOL.

### Judge walkthrough (about 2 minutes)

Open **Judge Sandbox** with a wallet connected:

1. **Create pair + fund wallet.** The server spawns a sandbox pair with a 60s trading window.
2. **Sign $100 IF → THEN.** Your wallet keeps 100 `A_NO` plus `B|A` shares.
3. **A = NO** (refund) or **Both YES** (win). This resolves once the window closes.
4. **Sign claim.** Refund returns exactly $100.00; a win pays out in USDC.

With no wallet connected, the same page offers a one-click replay signed by the demo wallet.

## Devnet

```bash
anchor build
npm run deploy:devnet          # checks your devnet SOL first; deploys both programs; funds the authority
cp app/.env.devnet.example app/.env.local
npm run dev
```

The deploy needs about 7.3 devnet SOL in the default CLI keypair: about 3.2 for program rent, a
temporary deploy buffer that is refunded, and 2 for the server authority (`AUTHORITY_SOL=1` lowers
that). Top up at <https://faucet.solana.com>. Server keys live in `.devnet-keys/`, separate from
`.localnet-keys/`; both folders are git-ignored.

## Tests

```bash
npm run test:rust      # pm-AMM math + causal math unit tests (38)
npm run test:anchor    # on-chain integration: refund 1:1, parlay, slippage guard, 1-click win
npm run test:e2e       # wallet path against a running app + validator (API=…, RPC=… to override)
```

## Program IDs

- `sequitur`: `7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp`
- `pm_amm`: `JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM`. This is a local build of the `$PREDICT`
  pm-AMM (mainnet `EvWE8LGzzyZRDASKLnLBy9qZRuL8iaJYiPf2mRZh75yV`) with the same instruction set.

## Reference

- Moallemi & Robinson, [*pm-AMM: A Uniform AMM for Prediction Markets*](https://www.paradigm.xyz/2024/11/pm-amm) (Paradigm, 2024)
- `$PREDICT` pm-AMM: `EwanSpark/pmAMM`
