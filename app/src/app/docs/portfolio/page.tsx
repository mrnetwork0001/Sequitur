import type { Metadata } from "next";
import { SCRIPT } from "../../../components/docs/facts";
import { A, C, Callout, DocArticle, H2, P, Pre, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Portfolio and P&L" };

export default function Portfolio() {
  return (
    <DocArticle
      href="/docs/portfolio"
      title="Portfolio and"
      accent="P&L."
      lead={
        <>
          <strong>The portfolio values every position at current pool prices and rebuilds your P&amp;L from your wallet’s own transactions, with no server and no sign-up.</strong>{" "}
          Cost comes from the token balances each transaction recorded before and after; history is priced with the coherence keeper’s on-chain price snapshots.
        </>
      }
    >
      <H2 id="what">What the page shows</H2>
      <Table
        min={560}
        head={["Part", "What it holds"]}
        rows={[
          ["Position value", "Sum of every open position, marked to market."],
          ["Total P&L", "Value now plus USDC taken out minus USDC put in, across every pair the wallet traded."],
          ["Invested, Cashed out", "USDC put in, and USDC received from sells, merges, redeems and claims."],
          ["Claimable now", "Settlements available right now. Merges of matched escrow are left out, because they convert value rather than pay it."],
          ["P&L chart", "P&L over time with 1D, 1W and All ranges and a marker per trade."],
          ["Positions table", "Per pair: holdings by leg (tagged Redeemable or Expired after settlement), invested, value, P&L with percentage, claimable, and Claim, Unlock, Card and Open buttons."],
          ["Closed positions", "Pairs the wallet traded and fully exited, with in, out and P&L, and a Card button."],
          ["Claim all", "Every settlement in one run of wallet approvals."],
        ]}
      />

      <H2 id="value">How a position is valued</H2>
      <P>
        <C>markToMarket</C> in <C>app/src/lib/pairs.ts</C> prices each leg at the spot probability of it paying out. Branch shares are worth their branch price times the chance their world happens:
      </P>
      <Pre>{`value = cA_YES · P(A)  +  cA_NO · (1 − P(A))
      + (B|A YES · P(B|A)  +  B|A NO · (1 − P(B|A)))  · P(A)
      + (B|¬A YES · P(B|¬A) + B|¬A NO · (1 − P(B|¬A))) · (1 − P(A))`}</Pre>
      <P>Resolved markets price at 0 or 1, so a settled position is worth exactly what it pays.</P>

      <H2 id="pnl">How P&amp;L is rebuilt</H2>
      <P>
        <C>loadWalletEvents</C> in <C>app/src/lib/pnl.ts</C> reads the wallet’s last {SCRIPT.walletHistory} successful transactions, 25 at a time. For each one it takes the wallet’s token balances before and after, maps every mint to a pair and a leg (cA_YES, cA_NO, and the YES and NO shares of both branches), and records the USDC change. A transaction that touches nothing in a known pair is skipped.
      </P>
      <P>
        <C>computePnl</C> then walks backwards from today’s balances through those events to get the holdings after every trade, and values them at the keeper’s price snapshot in force at each moment. At a trade’s own timestamp it carries the P&amp;L across from just before, because the only snapshot on record is the one taken before the trade and would draw a jump that never happened.
      </P>

      <Callout label="What the numbers are not" tone="warn">
        <UL>
          <li>Mark-to-market is the spot price, not what a sale would fetch. In a thin pool, selling can return much less; the position panel shows an estimate of what closing returns now next to the marked value.</li>
          <li>History covers the wallet’s last {SCRIPT.walletHistory} transactions. Older trades fall out of cost and P&amp;L.</li>
          <li>Between keeper snapshots (about every two minutes on devnet) the curve is flat. If the keeper is not running there are no new snapshots, and past points fall back to the earliest snapshot the app has, or to today’s prices. The app reads only the keeper’s last {SCRIPT.botLogKeeper} transactions.</li>
          <li>If one transaction ever touched two pairs, its USDC change would be attributed to the first.</li>
        </UL>
      </Callout>
      <P>
        The same functions build the numbers on <A href="/docs/share-cards">share cards</A>, on the server, so a card and the portfolio agree.
      </P>
    </DocArticle>
  );
}
