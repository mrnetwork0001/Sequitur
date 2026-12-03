# Sequitur — Conditional Prediction Markets & Causality Layer on Solana

> **`IF A → THEN B` (`P(B | A)`)** built natively on **`$PREDICT` pm-AMM** and Solana CPIs.

Prediction markets price isolated events (`P(A)` and `P(B)`), leaving traders exposed to unrelated condition risk and hiding **what causes what**. **Sequitur** turns `$PREDICT`'s Gaussian `pm_amm` pools into a composable conditional probability tree where traders can place:

1. **Protected `IF A → THEN B` Trades (100% Auto-Refund):**
   Split `1 USDC → 1 A_YES + 1 A_NO` on `Market A`, keep the opposite leg (`A_NO`) in your wallet as an unfakeable auto-refund receipt, and deploy `A_YES` into `Market B | A=YES` in **one atomic transaction** (`~263k` CUs). If `A` resolves `NO`, redeem `100%` of your principal immediately.
2. **True Correlated Parlays (`A ∧ B`):**
   Atomically amplify exposure across both `Market A` and `Market B | A=YES` (`~398k` CUs), pricing joint odds at `P(A) × P(B | A)` instead of broken independent multiplication.
3. **Live Implied Causality & Bayes Arbitrage:**
   Continuously reads live on-chain pm-AMM Gaussian reserves to compute Causal Lift `Δ = P(B | A) − P(B | ¬A)` and compare standalone `P(B)` against `P_implied(B) = P(A)·P(B|A) + (1 − P(A))·P(B|¬A)`.
4. **2x LP Capital Efficiency:**
   Splitting `1,000 USDC` once mints `1,000 A_YES + 1,000 A_NO`, seeding **both** `Pool B | A=YES` and `Pool B | A=NO` simultaneously while protecting LPs from LVR in the failed branch.

---

## Architecture

```
programs/
├── pm_amm/       # $PREDICT Gaussian pm-AMM (Abramowitz & Stegun CDF, Newton-Raphson invariant)
└── sequitur/     # Conditional Pair Registry & Atomic CPI Router
    ├── initialize_registry
    ├── create_conditional_pair   # Validates Market A, B|A (collateral=A_YES), B|!A (collateral=A_NO), optional B
    ├── trade_if_then             # Atomic USDC -> A_YES+A_NO (keep refund leg) -> (B|cond)
    ├── trade_parlay              # Atomic USDC -> swap A -> (B|cond)
    └── redeem_conditional_win    # 1-click redeem across B|cond -> A -> USDC
```

## Program IDs (Localnet / Devnet)

- **`sequitur`:** `7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp`
- **`pm_amm`:** `JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM` (compatible with `$PREDICT` `EvWE8LGzzyZRDASKLnLBy9qZRuL8iaJYiPf2mRZh75yV`)

## Quick Start

```bash
# 1. Run Rust unit tests (pm_amm + sequitur causal math)
cargo test

# 2. Run live localnet Anchor integration suite (auto-refund, parlay, 1-click win redeem)
AVM_ANCHOR_VERSION=0.31.1 anchor test --skip-build

# 3. Start localnet + web terminal
cd app && npm run dev
```

## Reference

- Paradigm Research: [*pm-AMM: A Uniform AMM for Prediction Markets*](https://www.paradigm.xyz/2024/11/pm-amm) (Moallemi & Robinson)
- `$PREDICT` pm-AMM: `EwanSpark/pmAMM`
