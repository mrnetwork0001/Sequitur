import type { Metadata } from "next";
import { KEEPER_THRESHOLD } from "../../../lib/bots";
import { SWAP_FEE_BPS } from "../../../lib/config";
import { DEVNET } from "../../../components/docs/facts";
import { A, Addr, B, C, Callout, DocArticle, H2, P, Stages, Table } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "How it works" };

// Pair #5 on devnet, read from the chain on 6 Dec 2026 (all times UTC).
const TRADER = "3EnndvycPp1ybciVemdyfQoHdDzwGJrQ6uqvdNj9kiiB";
const TX = {
  create: "aQrWsBEeddmERrocf9ovLSZ8Zx9XhgWuu7W8LxVQYkHbSC1Y7HfTuDRjwt2bGXoQdJGr1AKAKTbf3coLuvECivN",
  seed: "41c3rFcvUuTyeNtM5GxT5pkffFY3bYc1TqH2YcS84zGdVAHAuSZsrdZE9tUVvJww9uwGsTxGYA77kjzNK7cLKF8Z",
  link: "2ikCUpLGdjAtwYcsoERvhpimQp9jJLJCH2EmkrFDdC7jcjPAVmDZm9uT57rz3Ap6EZrYp9gixxCbVrXemCUL57b9",
  feature: "3ofvEGLPyP1BZnQtg6f75KnLPs4hLZFFUM9rwp6TiGVyEDNQtp5YH9KntWbfwGfGjSxWqAzHudas2B9aDauaQzoo",
  trade: "36BnJjPfMDECgAryJRN9uLQujGxrWn15Qvauu79bi33E7STrDVPe1SSrosb2cToMmWBA95RayWnZWvhrt6YfqP55",
  fix: "5UiwaoiJhQ5rjK4ZHY6CtSJYc22Zq9xA3zpE1HV7abn3ZhCyoDppMvEnvJybPwxQRXANYm5WyUTWU2aPPagneS6i",
  resA: "2n51M2wfuDFqRjo1fdzqPH2wXK8BrNksWeqY9yQBDei95UThfXijVao1D44CLqXPwBNUsgAL4CuTz1jNfr1euLtV",
  resB: "5JH4gPLQ1mNy5D2aa57YXJFyUKzvsynicoVTo2VxhonSo71xceN8mHA7yb6yywSMRMei6djryMgxmCdmeM9f5iWw",
  resBA: "4cGn8CuhnE9wJWocRfuJ7ZXz1eRaz1yK6Ec4D7QxEhzNPg3JAVsmJaWxFxCnY9YHNk8kM9XCzFp5TQrZPw8pMrrV",
  resBNA: "4GUy5P38MUZDXpiVkv4Nf7r4uxza3LGwJf6o3YMeD94o9fWD9Lt7rrdeNU8eZJMvKctcRr7ust68e5kFuiyiK9dS",
};

export default function HowItWorks() {
  return (
    <DocArticle
      href="/docs/how-it-works"
      title="How it"
      accent="works."
      lead={
        <>
          <strong>A trade splits your USDC into two conditional tokens, spends one on B in the world you picked, and keeps the other as a refund for the world you didn’t.</strong>{" "}
          Both steps happen in one transaction. When Market A resolves, one of the two tokens becomes redeemable for USDC 1:1 and the other is worth nothing.
        </>
      }
    >
      <H2 id="loop">The loop</H2>
      <Stages
        items={[
          {
            title: "Split",
            body: (
              <>
                <C>sequitur::split(N)</C> moves N USDC into the pair’s vault and mints N cA_YES and N cA_NO to you. Only while A is unresolved.
              </>
            ),
          },
          {
            title: "Trade one half",
            body: (
              <>
                In the same transaction, <C>pm_amm::swap</C> spends the N cA tokens of your world on the B market for that world: B|A takes cA_YES, B|¬A takes cA_NO. PREDICT charges its {SWAP_FEE_BPS / 100}% fee on this leg.
              </>
            ),
          },
          {
            title: "Keep the other half",
            body: <>The N tokens of the other world stay in your wallet untouched. They pay no fee and carry no price risk: they are the refund.</>,
          },
          {
            title: "Settle",
            body: (
              <>
                After A resolves, <C>sequitur::redeem</C> burns the winning cA token for USDC 1:1. B shares in the world that happened pay 1 cA each once B resolves, and that cA redeems the same way.
              </>
            ),
          },
        ]}
      />
      <P>
        A pair is three or four PREDICT markets: <B>A</B> in USDC, <B>B|A</B> in cA_YES, <B>B|¬A</B> in cA_NO, and optionally a standalone <B>B</B> in USDC. With all four, the direct B price can be checked against the blend the others imply, P(A)·P(B|A) + (1 − P(A))·P(B|¬A). The coherence keeper trades the direct market back to that blend when the gap reaches {(KEEPER_THRESHOLD * 100).toFixed(1)} pp.
      </P>

      <H2 id="one-trade">The life of one trade</H2>
      <P>
        This is a real trade on devnet, pair #5: <B>IF SOL/USD above $56 at expiry, THEN BTC/USD above $42,650 at expiry.</B> The pair was created by <C>app/scripts/seed-oracle.mts</C>, which makes the resolver bot the authority of every market, so the bots settled all of it. Times are UTC, 5 to 6 December 2026, read back from the chain.
      </P>
      <Table
        min={640}
        head={["Time", "What happened", "Transaction"]}
        rows={[
          ["23:36:57", <>The resolver wallet registers pair #5 with the escrow (<C>create_pair</C>) on a fresh Pyth-condition Market A.</>, <Addr key="1" kind="tx" short value={TX.create} />],
          ["23:36:58", <>It splits 60 test USDC into 60 cA_YES + 60 cA_NO to seed both branch markets (the devnet seed is 5% of the localnet one).</>, <Addr key="2" kind="tx" short value={TX.seed} />],
          ["23:37:03", <><C>link_markets</C> records B|A, B|¬A and the standalone B. Trading opens: B|A at 64% YES, B|¬A at 39%, P(A) at 52%.</>, <Addr key="3" kind="tx" short value={TX.link} />],
          ["23:37:04", <>The registry admin features the pair (<C>set_featured</C>).</>, <Addr key="4" kind="tx" short value={TX.feature} />],
          [
            "23:47:47",
            <>
              Wallet <Addr value={TRADER} short /> buys <B>B NO in the world where A happens</B> for 500 test USDC. One transaction, split then swap, 730,093 compute units. The wallet’s balances change by −500 USDC, +500 cA_NO (the refund leg) and +533.642309 B|A NO shares, an average fill of $0.937 a share.
            </>,
            <Addr key="5" kind="tx" short value={TX.trade} />,
          ],
          [
            "23:48:20",
            <>
              33 seconds later the keeper sees the direct B market sitting 21.02 pp above the new blend, buys 26.42 USDC of NO on it, and logs the gap closing to 0.00 pp in a memo: <C>{`{"k":"fix","p":5,"g0":2102,"g1":0,"act":"buy_no","amt":26419912}`}</C>
            </>,
            <Addr key="6" kind="tx" short value={TX.fix} />,
          ],
          [
            "23:57:08",
            <>
              Market A closed at 23:56:55. Pyth published SOL/USD at $56.535919 at 23:57:00; the resolver reads it, resolves A <B>YES</B> and writes the price, publish time and price account into the same transaction.
            </>,
            <Addr key="7" kind="tx" short value={TX.resA} />,
          ],
          [
            "00:01:33 to 00:01:37",
            <>
              The B markets closed at 23:59:55. With BTC/USD at $42,983.915663 (published 00:00:32), the resolver settles the direct B, B|A and B|¬A, all <B>YES</B>, in three transactions.
            </>,
            <span key="8" className="flex flex-col gap-1">
              <Addr kind="tx" short value={TX.resB} />
              <Addr kind="tx" short value={TX.resBA} />
              <Addr kind="tx" short value={TX.resBNA} />
            </span>,
          ],
        ]}
      />
      <P>
        A happened and B happened, so the trader was in the right world on the wrong side. The 500 cA_NO are the losing escrow token and the 533.64 NO shares lost on B|A: the position is worth nothing, and its public card reads <A href={`/card/${TRADER}/5`}>Settled, −$500.00</A>. Had BTC finished at or below the strike, the NO shares would have paid 533.64 cA_YES, redeemable for $533.64. Had SOL finished at or below $56, the 500 cA_NO would have redeemed for exactly 500 USDC, the full stake.
      </P>
      <Callout label="What this trade also shows" tone="warn">
        <p>
          Each branch pool on this pair was seeded with 60 test USDC, and a single 500 USDC order bought NO at an average $0.937 a share against an opening NO price of 36%. That is the case the <A href="/docs/price-impact">price-impact guard</A> exists for: the ticket today puts an order like this behind an explicit confirmation, and offers the largest size the pool can take without a warning.
        </p>
      </Callout>

      <H2 id="at-a-glance">The app at a glance</H2>
      <Table
        min={600}
        head={["Area", "What it holds"]}
        rows={[
          [<A key="m" href="/markets">/markets</A>, "Every pair with P(A), B|A, B|¬A, lift, liquidity, time to close and status, filtered as Open, Resolving, Settled or All. Pairs from creators outside NEXT_PUBLIC_TRUSTED_CREATORS sit behind a Show unverified toggle when that variable is set."],
          [<C key="d">/markets/&lt;id&gt;</C>, "B in each world, the joint outcome matrix, lift over time from the keeper’s snapshots, the coherence keeper band and feed, the Pyth oracle panel for resolver-owned markets, the trade ticket, your position with claims and close, creator tools, and the three or four underlying PREDICT accounts with their resolvers."],
          [<A key="p" href="/portfolio">/portfolio</A>, "Positions across all pairs at pool prices, P&L per position and over time, claimable payouts with Claim all, closed positions, and a Card button per pair."],
          [<A key="l" href="/launch">/launch</A>, "The launch form for a new pair, with a resumable step list once it starts."],
          [<C key="c">/card/&lt;wallet&gt;/&lt;pair&gt;</C>, "A public page for one wallet’s result on one pair; its preview image is the card itself."],
          ["Header", "Cluster badge, wallet USDC and SOL, Get test USDC (off mainnet), theme toggle and wallet button."],
        ]}
      />
      <P>
        The faucet, test wallet and quick test pair exist only when <C>NEXT_PUBLIC_CLUSTER</C> is not <C>mainnet</C> (<C>DEMO_FEATURES</C> in <C>app/src/lib/config.ts</C>). The test USDC on devnet is PREDICT’s mock mint <Addr value={DEVNET.usdc} short />.
      </P>
    </DocArticle>
  );
}
