import type { Metadata } from "next";
import { IMPACT_CAUTION_PP, IMPACT_CONFIRM_PP } from "../../../lib/flows";
import { ROOM_CAUTION_PCT, ROOM_CONFIRM_PCT } from "../../../components/docs/facts";
import { A, B, C, Callout, DocArticle, H2, P, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Price-impact guard" };

export default function PriceImpact() {
  return (
    <DocArticle
      href="/docs/price-impact"
      title="Price-impact"
      accent="guard."
      lead={
        <>
          <strong>The ticket measures how far your own order moves the price, warns on a large move, demands an explicit confirmation on a very large one, and refuses an order that cannot make money even if you are right.</strong>{" "}
          Slippage tolerance does not cover this: it only protects against the price moving between the quote and the fill. On a thin pool the order itself is the problem.
        </>
      }
    >
      <H2 id="levels">The four levels</H2>
      <P>
        <C>impactLevel</C> in <C>app/src/lib/flows.ts</C> looks at two numbers for the side you are buying: the move in percentage points, and the share of the remaining distance to 100% that the order uses up. The second catches a move like 91% to 100%, which is only 9 points but leaves nothing to win.
      </P>
      <Table
        min={640}
        head={["Level", "When", "What the ticket does"]}
        rows={[
          ["ok", `Under ${IMPACT_CAUTION_PP} pts and under ${ROOM_CAUTION_PCT}% of the room`, "Nothing extra. Price impact shows in grey."],
          ["caution", `${IMPACT_CAUTION_PP} pts or more, or ${ROOM_CAUTION_PCT}% of the room or more`, "An amber box, “Large order for this pool”, with the move, the pool’s size and your average price. The buy button stays enabled."],
          ["confirm", `${IMPACT_CONFIRM_PP} pts or more, or ${ROOM_CONFIRM_PCT}% of the room or more`, "A red box, “Your order moves this market”, spelling out the gain if right against −100% if wrong. The button is disabled until you tick “I understand this order moves the price … and I lose … if B is …”, then reads Buy anyway."],
          ["blocked", "The shares you would get are no more than the USDC you pay", "“Even a win loses money”. The button reads “This order can’t profit” and stays disabled."],
        ]}
      />
      <P>
        The confirmation is tied to the exact world, side and amount. Change any of them and the box has to be ticked again. When an order is above <B>ok</B>, the box also offers <B>Use $X instead · a size this pool can take</B>: <C>maxCalmStake</C> binary-searches whole cents up to your stake for the largest amount that stays at <B>ok</B>, using the same quote function as the ticket. If trading closes within the hour, the box says so.
      </P>

      <H2 id="close">The same rule on the way out</H2>
      <P>
        Closing a position sells shares back to the pools. <C>quoteClose</C> applies the same point and room thresholds to each sale, measured downwards, and the position panel asks for the same kind of confirmation before it lets a large close go through (<B>Close anyway</B>). There is no blocked level for sales.
      </P>

      <H2 id="why">Why devnet needs it</H2>
      <P>
        Devnet pools are small. The faucet hands out 1,000 test USDC per wallet per hour, and <C>seed-oracle.mts</C> seeds devnet pairs at 5% of the localnet amounts, so a branch pool can hold 60 test USDC. In the <A href="/docs/how-it-works#one-trade">real trade on pair #5</A>, a 500 USDC order paid an average of $0.937 for NO shares that opened at 36%. The ticket also starts at a 10 USDC stake on devnet instead of 100.
      </P>

      <Callout label="Scope">
        <UL>
          <li>The guard lives in the app’s ticket and position panel. Neither the Sequitur program nor PREDICT limits price impact: any wallet or script that signs a swap directly gets whatever the pool gives.</li>
          <li>Quotes are computed in the browser from the pool state at quote time, with the app’s port of PREDICT’s pm-AMM math. The end-to-end test checks an on-chain fill against the quote to within 0.2%.</li>
        </UL>
      </Callout>
    </DocArticle>
  );
}
