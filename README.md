# Sequitur: conditional markets on PREDICT

Sequitur lists **IF A → THEN B** markets on Solana. Each pair prices event B twice: in the world where A happens and in the world where it doesn't. A trade on either world is protected: if the condition fails, the full stake comes back.

All pricing and trading runs on the **official PREDICT pm-AMM** (`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`). Sequitur adds one small escrow program.

## How it works

```
             split (Sequitur escrow, 1:1)
  N USDC ───────────────────────────────▶ N cA_YES + N cA_NO
                                              │         │
                    PREDICT market "B | A" ◀──┘         └──▶ held for the trader
                    (collateral = cA_YES)                     (refund leg)
```

A trade of N USDC on "B = YES, if A happens" is **one transaction**:

1. `sequitur::split(N)` locks N USDC in the pair's vault and mints N **cA_YES** and N **cA_NO**.
2. `pm_amm::swap(UsdcToYes, N)` on the PREDICT market *B | A*, whose collateral is cA_YES, buys B-YES shares. PREDICT charges its 2% fee on this leg.
3. The trader keeps the N cA_NO.

Settlement follows Market A, which can be any USDC market on PREDICT:

| A | B | Trader receives |
|---|---|---|
| happens | YES | B shares pay 1 cA_YES each, and cA_YES redeems 1:1 for USDC |
| happens | NO | 0 |
| doesn't happen | either | N cA_NO redeem 1:1, a **100% refund** |

**Escrow invariant.** Before A resolves: vault = cA_YES supply = cA_NO supply. After A resolves: vault = supply of the winning token. Matched cA_YES + cA_NO can be merged back to USDC at any time.

A pair has three or four PREDICT markets:

- **A** (USDC)
- **B | A** (cA_YES)
- **B | ¬A** (cA_NO)
- optionally a standalone **B** (USDC), so the implied blend `P(A)·P(B|A) + (1−P(A))·P(B|¬A)` can be compared with the direct price.

## Program

`programs/sequitur`: Anchor 0.31. It reads PREDICT `Market` accounts through `declare_program!(pm_amm)` and the official IDL in `idls/pm_amm.json`.

| Instruction | Who | What |
|---|---|---|
| `initialize_registry` | anyone, once | creates the registry; the signer becomes admin |
| `create_pair` | anyone | registers a pair on an unresolved USDC Market A; creates the cA_YES / cA_NO mints and vault |
| `link_markets` | pair creator, once | records B\|A (cA_YES), B\|¬A (cA_NO) and the optional B (USDC); both branch markets must be resolved by the creator |
| `split` / `merge` | anyone | 1:1 escrow in and out; split only while A is unresolved |
| `redeem` | anyone | after A resolves, burns the winning cA token for USDC 1:1 |
| `set_featured` | admin | curates the verified listing |

## App

`app/` is Next.js 16. It is non-custodial: every trade, claim, launch and resolution is built in the browser and signed by the connected wallet (Phantom, Solflare). On localnet and devnet a burner wallet is also offered.

- **Markets**: every pair with P(A), P(B|A), P(B|¬A), lift, liquidity and time to close.
- **Market page**: B in each world, the joint outcome matrix, the underlying PREDICT accounts and resolvers, a trade ticket with fee-aware quotes and slippage limits, your position with claims and close, and creator tools to resolve markets and withdraw liquidity.
- **Portfolio**: positions across pairs at mark-to-market value, with one-click claims.
- **Launch**: creates and seeds all markets from your wallet, in 5–7 approvals. Progress is saved, so an interrupted launch resumes. Market A can be an existing PREDICT market.

Client code lives in `app/src/lib`:

| File | Contents |
|---|---|
| `predict.ts` | PREDICT PDAs, decoding, quotes, instruction builders |
| `pm-math.ts` | port of PREDICT's pm-AMM math |
| `sequitur.ts` | escrow builders |
| `flows.ts` | trade, close, claims, launch, resolve, liquidity |
| `pairs.ts` | view models |
| `tx.ts` | simulate-then-size compute budget, priority fee, decoded errors |

## Run locally

Localnet mirrors mainnet. It loads the real PREDICT and Metaplex binaries dumped from mainnet, and puts a local stand-in mint at the mainnet USDC address.

```bash
npm install && (cd app && npm install)
anchor build
npm run fetch-programs              # once: dumps PREDICT + Metaplex from mainnet into tests/fixtures/
npm run localnet                    # terminal 1
npm run seed                        # terminal 2: registry + 4 demo pairs + sample trades
cp app/.env.example app/.env.local  # defaults to localnet
npm run dev                         # http://localhost:3000
```

Connect the burner wallet and click **Get test USDC** in the header. On localnet that mints 5,000 USDC and airdrops 2 SOL. On devnet it requests 1,000 mock USDC from the PREDICT faucet (once per hour per wallet). To try settlement end to end, use **Launch → Fill quick test pair**. PREDICT markets run at least 5 minutes; after that the creator tools on the market page can resolve them.

## Tests

```bash
npm run test:rust   # unit tests for the escrow state
npm run test:e2e    # full lifecycle against the official PREDICT binary (~6 min)
```

`test:e2e` uses the same library code as the browser. It covers:

- launch, then initial prices;
- protected trades, with the on-chain fill matching the quote to within 0.01%;
- slippage rejection, merge, and close position;
- resolution, guard rails (late split, losing redeem), a 1:1 refund, and LP recovery via `claim_lp_residuals`;
- the escrow invariant at every step.

## Deploy

```bash
npm run deploy:devnet
npm run deploy:mainnet   # balance check, then asks you to type "deploy mainnet"
```

The script deploys only Sequitur, at its exact size, and initializes the registry with the deployer as admin. After a mainnet deploy, consider moving the upgrade authority to a multisig. Point the app at a cluster with `NEXT_PUBLIC_CLUSTER` and `NEXT_PUBLIC_SOLANA_RPC` (see `app/.env.example`). On mainnet use a dedicated RPC; the faucet and burner wallet are disabled there.

## Addresses

| | Address |
|---|---|
| Sequitur | `7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp` |
| PREDICT pm-AMM (devnet + mainnet) | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| USDC (mainnet) | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| PREDICT mock USDC (devnet) | `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` |

## Risks and trust

- Each PREDICT market is resolved by its creator. The market page shows every resolver; featured pairs come from creators the registry admin has vetted.
- Branch-market liquidity is denominated in cA tokens. The value of that liquidity depends on A's outcome as well as B's.
- PREDICT blocks liquidity withdrawals once a market resolves. LPs recover through `claim_lp_residuals` and then `claim_winnings` (the app's **Withdraw liquidity**).
- Sequitur has not been externally audited.
