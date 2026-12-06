import type { Metadata } from "next";
import { KEEPER_THRESHOLD, MEMO_PROGRAM_ID, PYTH_FEEDS } from "../../../lib/bots";
import { DEVNET, SCRIPT } from "../../../components/docs/facts";
import { A, Addr, B, C, Callout, DocArticle, H2, H3, P, Pre, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Autopilot" };

const band = (KEEPER_THRESHOLD * 100).toFixed(1);
const graceMin = SCRIPT.pythGraceSeconds / 60;

// Read from the bot wallets' signatures on devnet, 5 to 6 Dec 2026 (UTC).
const RECEIPTS: [string, string, string][] = [
  ["23:48:20", "fix", "5UiwaoiJhQ5rjK4ZHY6CtSJYc22Zq9xA3zpE1HV7abn3ZhCyoDppMvEnvJybPwxQRXANYm5WyUTWU2aPPagneS6i"],
  ["23:48:43", "fix", "3mtALCvgFmATTWdwe1CcEwuDKjs2yJ4NuGbQXUvUZA1ZxGgn4KYWn7MGSFdAsWYDBc5UMKy2JxAP1noj3haJGAHX"],
  ["23:57:08", "res", "2n51M2wfuDFqRjo1fdzqPH2wXK8BrNksWeqY9yQBDei95UThfXijVao1D44CLqXPwBNUsgAL4CuTz1jNfr1euLtV"],
  ["00:03:21", "fix", "xB1f2w2Yn2oFU4yu16pjBtpaaerQAnHEXQbuTJBd5QBEG1yFzbfpEeQ6MAaVvpRwvDtaaG8r8JwqygQBDDqjNmE"],
  ["00:03:44", "fix", "3dikZxRoM2M18ZSKTWgkyNkPLcFj2MRqSZrKUSQ3Hm5RJLn8FgbMDg5E8MNMNmBguvAzUjnXSg5uPXie8nKxbyBk"],
  ["00:16:11", "obs", "312C59DViGqUqEp2WLGhME8rdNqiMkBhzdRoWCJs5sMUV45NoTbLGTeuDYWFirWACBtygt23zE8khR2yVZFYBJBW"],
];
const MEMO_TEXT: Record<string, string> = {
  "5UiwaoiJ": "pair #5: gap +21.02 pp to 0.00 pp, bought NO with 26.42 USDC",
  "3mtALCvg": "pair #6: gap +19.85 pp to 0.00 pp, bought NO with 34.55 USDC",
  "2n51M2wf": "SOL/USD above $56 resolved YES at Pyth $56.535919",
  "xB1f2w2Y": "pair #6: gap −17.37 pp to −1.57 pp, sold 36.99 NO shares",
  "3dikZxRo": "pair #6: gap −1.57 pp to 0.00 pp, bought YES with 1.66 USDC",
  "312C59DV": "price snapshot of the five open pairs",
};

export default function Autopilot() {
  return (
    <DocArticle
      href="/docs/autopilot"
      title="The"
      accent="autopilot."
      lead={
        <>
          <strong>Two bots run alongside the app: a coherence keeper that trades each standalone B market back to the price the branch markets imply, and a resolver that settles price conditions from Pyth. On test clusters the same process also keeps a short live round open.</strong>{" "}
          Neither touches user funds. Each writes what it did, and why, into an SPL Memo inside the same transaction, and the app reads that log back from the chain.
        </>
      }
    >
      <H2 id="keeper">The coherence keeper</H2>
      <P>
        When a pair also lists B on its own, its price should equal the blend P(A)·P(B|A) + P(¬A)·P(B|¬A). Every {SCRIPT.keeperSeconds} seconds the keeper (<C>app/scripts/bots.mts</C>) loads every open pair that has a tradable standalone B and compares the two. When the gap reaches {band} pp (<C>KEEPER_THRESHOLD</C> in <C>app/src/lib/bots.ts</C>):
      </P>
      <UL>
        <li>If it already holds shares of the side that should get cheaper, it sells those first; otherwise it buys the other side.</li>
        <li>It sizes the trade by bisection on the app’s own quote function, looking for the smallest amount that lands the price on the blend, capped at {SCRIPT.maxFixElse} USDC per fix on devnet ({SCRIPT.maxFixLocal} on localnet).</li>
        <li>It sends the swap with a {SCRIPT.keeperSlippageBps / 100}% slippage limit and a <C>fix</C> memo holding the gap before and after.</li>
      </UL>
      <P>
        Every {SCRIPT.obsSecondsElse / 60} minutes on devnet ({SCRIPT.obsSecondsLocal} seconds on localnet), and right after any fix, it also posts an <C>obs</C> memo with the prices of up to {SCRIPT.obsMaxPairs} open pairs. On devnet the snapshots landed 124 to 125 seconds apart on 6 December 2026. These snapshots are the history behind the lift chart, the portfolio P&amp;L curve and share cards.
      </P>

      <H2 id="resolver">The Pyth resolver</H2>
      <P>
        Every {SCRIPT.resolverSeconds} seconds the resolver loads the PREDICT markets it is the authority of. For each unresolved one past its end whose name parses as a price condition (“SOL/USD above $X at expiry”, feeds {Object.keys(PYTH_FEEDS).join(", ")}), it reads Pyth’s <C>PriceUpdateV2</C> account for that feed:
      </P>
      <UL>
        <li>If the price in the account was published at or after the market’s end, it resolves YES or NO by comparing it with the strike.</li>
        <li>If not, it waits. After a {graceMin}-minute grace period (<C>PYTH_GRACE_SECONDS</C>) it uses the latest price anyway and marks the record stale (<C>st: 1</C>), which the app shows as “latest after grace period”.</li>
      </UL>
      <P>
        The resolution and a <C>res</C> memo with the feed, strike, price, publish time and price account go into one transaction. Note what “at or after expiry” means in practice: the resolver uses whatever the account holds when it checks, so it is the latest update at that moment, which is the first one after expiry only if no newer update has landed in between. In the <A href="/docs/how-it-works#one-trade">pair #5 example</A> the price was published 5 seconds after A closed and used 8 seconds after that.
      </P>

      <H2 id="rounds">Live rounds</H2>
      <P>
        A third loop keeps a short round open at all times, so a new visitor can trade something that settles within minutes. Each round is an ordinary pair launched by the resolver with category <C>Live round</C>: A is “SOL/USD above (the live price) at expiry”, B the same for another feed a minute later, priced 50% / 60% / 40% to start, with no standalone B market (so the keeper leaves it alone). Only feeds that published in the last five minutes are used, because the round settles on the feed’s next update. When the newest open round has 75 seconds left, the next one launches.
      </P>
      <UL>
        <li>PREDICT refuses markets shorter than five minutes, so A closes six minutes after launch at the fastest.</li>
        <li>Every launch locks rent in three PREDICT markets and the pair (about 0.09 SOL on devnet) that is never returned. The pace follows the resolver’s SOL: back to back above 5 SOL (<C>ROUND_FAST_SOL</C>), 30-minute rounds below it (<C>ROUND_SLOW_MINUTES</C>), paused under 0.3 SOL (<C>ROUND_MIN_SOL</C>).</li>
        <li>After a round settles, the bot withdraws its seed liquidity and redeems the winning escrow tokens back to USDC.</li>
        <li><C>ROUNDS=off</C> turns the loop off; it is off on mainnet unless set.</li>
      </UL>

      <H2 id="memos">The memo log</H2>
      <P>
        Each memo is the text <C>sequitur:</C> followed by JSON, sent through the SPL Memo program <Addr value={MEMO_PROGRAM_ID.toBase58()} short />. The app reads the keeper’s last {SCRIPT.botLogKeeper} and the resolver’s last {SCRIPT.botLogResolver} transactions every {SCRIPT.botLogPollSeconds} seconds while the tab is visible (<C>app/src/hooks/useBotLog.ts</C>).
      </P>
      <Table
        min={620}
        head={["Record", "Fields", "Written by"]}
        rows={[
          [<C key="f">fix</C>, <><C>p</C> pair id, <C>g0</C> and <C>g1</C> gap before and after in basis points of probability (100 = 1 pp), <C>act</C> one of buy_yes, buy_no, sell_yes, sell_no, <C>amt</C> raw units in</>, "keeper"],
          [<C key="o">obs</C>, <><C>o</C>: rows of [pair id, P(A), P(B|A), P(B|¬A), P(B) or −1], all in basis points</>, "keeper"],
          [<C key="r">res</C>, <><C>m</C> market, <C>f</C> feed, <C>op</C> and <C>strike</C>, <C>px</C> price used, <C>t</C> its publish time, <C>acc</C> Pyth account read, <C>side</C>, optional <C>st</C></>, "resolver"],
        ]}
      />
      <Pre label="a real fix memo, pair #5">{`sequitur:{"k":"fix","p":5,"g0":2102,"g1":0,"act":"buy_no","amt":26419912}`}</Pre>
      <H3>Receipts from devnet</H3>
      <P>
        Keeper <Addr value={DEVNET.keeper} short />, resolver <Addr value={DEVNET.resolver} short />. A selection, times UTC:
      </P>
      <Table
        min={600}
        head={["Time", "Record", "What it says", "Transaction"]}
        rows={RECEIPTS.map(([t, k, sig]) => [t, <C key={sig}>{k}</C>, MEMO_TEXT[sig.slice(0, 8)], <Addr key={`a${sig}`} kind="tx" short value={sig} />])}
      />
      <P>
        The 00:03:21 fix shows a gap closing in two steps: the keeper first sold the NO shares it held from earlier fixes, which moved the price most of the way and left −1.57 pp, and the next tick, 23 seconds later, bought YES to close the rest.
      </P>

      <H2 id="in-the-app">Where it shows in the app</H2>
      <UL>
        <li>Market page: <B>Lift over time</B> from the snapshots, <B>Coherence keeper</B> with the live gap against the ±{band} pp band and the last five keeper and resolver entries for the pair, and <B>Pyth oracle</B> for resolver-owned markets with the live price and what each would resolve to.</li>
        <li>Landing page: the autopilot section, and a ledger strip that reads KEEPER LIVE when the last snapshot is under 15 minutes old.</li>
        <li>Portfolio and share cards: P&amp;L history priced at the snapshots.</li>
        <li>Live rounds: the landing hero card and ticker, the banner on Markets and the Today card on phones.</li>
      </UL>

      <H2 id="running">Running the bots</H2>
      <Pre>{`npm run bots                                    # from the repo root; same as:
cd app && npx tsx scripts/bots.mts              # cluster and RPC from NEXT_PUBLIC_* env`}</Pre>
      <P>
        On start it loads <C>keeper.json</C> and <C>resolver.json</C> from the keys folder, creating them if missing, tops them up (devnet: a 0.2 SOL airdrop attempt and PREDICT’s USDC faucet when low; localnet: SOL and minted USDC) and prints the two addresses to set as <C>NEXT_PUBLIC_KEEPER_ADDRESS</C> and <C>NEXT_PUBLIC_RESOLVER_ADDRESS</C>. It refuses to start on mainnet unless <C>BOTS_MAINNET=yes</C>, because the keeper trades real USDC there. Intervals and caps are env vars, listed on the <A href="/docs/self-hosting#env">self-hosting page</A>. <C>npm run seed:oracle</C> creates two Pyth-condition demo pairs owned by the resolver, one expiring in 12 minutes (<C>ORACLE_MINUTES</C>) so you can watch it settle.
      </P>

      <Callout label="The limits" tone="warn">
        <UL>
          <li>The bots are run by this deployment on the operator’s machine. The keeper trades its own test USDC; the resolver is the authority on the markets it created, which means it alone can resolve them.</li>
          <li>The {band} pp band is a trigger, not a guarantee. Between ticks a trade can open any gap (21.02 pp on pair #5), and one fix may not close a large one (buys are capped, sells are limited to the inventory the keeper holds).</li>
          <li>Pairs without a standalone B market have nothing for the keeper to do.</li>
          <li>If the process stops, nothing settles Pyth conditions and no snapshots are posted. The app keeps working; the charts go flat and the landing strip shows KEEPER IDLE.</li>
        </UL>
      </Callout>
    </DocArticle>
  );
}
