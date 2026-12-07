# How Sequitur counts its on-chain activity

Every figure Sequitur reports about its use of the PREDICT pm-AMM comes from Solana devnet, by the rules below. The rules were written before outside wallets were counted, and a script anyone can run applies them. Bots and the team are counted apart from everyone else.

## What is counted

| Figure | Meaning |
| --- | --- |
| Pairs | Conditional pairs in the Sequitur registry (program [`7ZXC…zFKp`](https://explorer.solana.com/address/7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp?cluster=devnet)) |
| pm-AMM markets | Distinct PREDICT markets those pairs link: Market A, B if A, B if not A, and the standalone B market where a pair has one |
| Liquidity | Sum of PREDICT `deposit_liquidity` amounts into those markets |
| Swaps | PREDICT `swap` instructions (program [`GV1F…N16y`](https://explorer.solana.com/address/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet)) on those markets, in successful transactions, top-level or inner |
| Volume | The USDC leg of each swap: the input of a buy; for a sell, what the signer received grossed up for the fee. Branch markets settle in cA world tokens, which redeem 1:1 for USDC |
| Fees | The pm-AMM's 2% swap fee on that leg |

## Who counts as what

1. **Team.** A swap is team activity if its signer is listed in [`video/data/team-wallets.json`](../video/data/team-wallets.json), or if its transaction carries a `sequitur:` memo. Every action of the keeper and resolver bots posts one.
2. **Outside.** Every other signer is an outside wallet.
3. The team lists every wallet it trades from, including the browser test wallets made while testing the live site or recording the demo, as soon as it uses them. A team wallet missing from the list is a counting error, and fixing it is on us.

The live site could fund visitors from **2026-12-06 20:26 UTC**, when its server routes started working on Vercel. Every wallet that traded before then came from the team's local testing, and all of them are listed.

## Team wallets

| Wallet | Role |
| --- | --- |
| `EaVMsvjjKQs7qT1uqv4K2vimnpA625XGRxtZg33BgNXd` | Deployer and program upgrade authority |
| `DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ` | Keeper bot |
| `CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz` | Resolver bot: creates pairs, launches and settles live rounds |
| `FDMrRo7wzefbWL9mTW8aB37HR7kUttMUF5ynerf4kHP6` | Faucet: test SOL and the test-USDC reserve |
| `DTZF7WEKUw1oCrgbYvL5KGnPKfzeS6U8aE3fvSUDrtHD` | Developer CLI wallet |

Nine browser test wallets are listed under `test` in the same file, each with what it was used for.

## Latest count

Read from devnet on 2026-12-07 at 18:38 UTC.

| | Count |
| --- | --- |
| Pairs | 71 |
| pm-AMM markets opened | 219 |
| Liquidity seeded into those markets | 53,670 test USDC |
| Swaps, team and bots | 32 (12 keeper, 20 team test wallets) |
| Volume, team and bots | 1,633 test USDC |
| Fees paid to the pm-AMM | 32.67 test USDC |
| **Swaps from outside wallets** | **1 (1 wallet, 9.04 test USDC)** |

The markets and liquidity are the resolver bot opening a live round every 30 minutes, three markets per round. They show what Sequitur brings to PREDICT, not user demand. The one-tap trial went live on 2026-12-06; the first outside wallet traded on 2026-12-07.

## Run it yourself

From the repository root, with a devnet RPC URL:

```
cd app
NEXT_PUBLIC_CLUSTER=devnet NEXT_PUBLIC_SOLANA_RPC=<devnet RPC URL> npx tsx ../video/scripts/traction.mts
```

It prints the counts and writes `video/data/traction.json`, which also lists every outside wallet with its swap count and first and last trade time. It reads only public chain data and needs no keys.

## Limits

- Devnet test USDC has no value. Mainnet is not deployed.
- Swap counts come from transaction history, so they depend on the RPC returning complete history for each market.
- The team list is self-reported. The memo rule and the public timestamps let anyone check it: a new wallet that trades seconds after a team faucet payment, during a team test, is worth a question.
