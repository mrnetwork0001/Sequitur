import type { Metadata } from "next";
import { SWAP_FEE_BPS } from "../../../lib/config";
import { A, B, C, Callout, DocArticle, H2, H3, P, Pre, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Trading and the refund" };

const fee = `${SWAP_FEE_BPS / 100}%`;

export default function Trading() {
  return (
    <DocArticle
      href="/docs/trading"
      title="Trading and"
      accent="the refund."
      lead={
        <>
          <strong>You pick a world and a side, sign one transaction, and hold two things afterwards: B shares in your world and an untouched refund token for the other.</strong>{" "}
          The refund is exact because the escrow mints one of each conditional token per dollar and redeems the winner 1:1; the fee and the price risk sit only on the half you traded.
        </>
      }
    >
      <H2 id="ticket">The trade ticket</H2>
      <P>The ticket is on every open pair’s page (<C>app/src/components/TradeTicket.tsx</C>). Its controls and quote lines:</P>
      <Table
        min={620}
        head={["Control or line", "What it does"]}
        rows={[
          ["Your world", "If A happens (trades B|A with cA_YES) or If A doesn’t (trades B|¬A with cA_NO)."],
          ["Your view on B", "B Yes or B No, each labelled with the current price in that world."],
          ["Stake", "USDC to commit. Starts at 10 on devnet, where pools are small, and 100 elsewhere. The balance link fills your whole wallet balance."],
          ["Avg price / share, Shares", "From the app’s port of PREDICT’s pm-AMM math (lib/pm-math.ts), including the fee."],
          ["Pays if A …, B …", "Shares paid out at $1 each if both your world and your side happen, with the gain over your stake."],
          ["If A …, B (other side)", "Minus the full stake: your shares expire and your refund token is the losing one."],
          ["If A (other world)", "Your stake, refunded."],
          [`PREDICT fee (${fee})`, "Taken by PREDICT on the traded leg."],
          ["Price impact", <>Price before and after your order in points; drives the <A key="g" href="/docs/price-impact">price-impact guard</A>.</>],
          ["Max slippage", "0.5%, 1.0% (default) or 2.0%. Sets the minimum shares the swap must return, so the transaction fails rather than filling worse."],
        ]}
      />

      <H2 id="payoffs">What each outcome pays</H2>
      <P>For a stake of N USDC on “B = YES, if A happens” that bought S shares:</P>
      <Table
        min={520}
        head={["A", "B", "You receive"]}
        rows={[
          ["happens", "YES", "S cA_YES from the B shares, redeemed 1:1 for S USDC. Your N cA_NO are worthless."],
          ["happens", "NO", "Nothing. The shares expire and the cA_NO are worthless."],
          ["doesn’t happen", "either", "N cA_NO redeem 1:1 for N USDC: the whole stake. The B|A shares are denominated in cA_YES, which is now worthless."],
        ]}
      />
      <P>The mirror image holds for the world where A doesn’t happen: you trade cA_NO on B|¬A and keep cA_YES as the refund.</P>

      <H2 id="what-you-sign">What you sign</H2>
      <P>
        <C>buildTrade</C> in <C>app/src/lib/flows.ts</C> returns one step with three groups of instructions, which the wallet signs once:
      </P>
      <Pre label="one transaction">{`createAssociatedTokenAccountIdempotent  ×n   only for token accounts you don't have yet
sequitur::split(amount)                      USDC -> vault, mint cA_YES + cA_NO to you
pm_amm::swap(direction, amount, minOutput)   your world's cA -> B YES or B NO shares
                                             minOutput = quoted shares - slippage`}</Pre>
      <P>
        Before the wallet sees it, the transaction is simulated once to size the compute budget and to turn program errors into readable messages (<C>app/src/lib/tx.ts</C>). On mainnet a priority fee of 50,000 micro-lamports per compute unit is added by default; on other clusters it is 0 unless <C>NEXT_PUBLIC_PRIORITY_FEE_MICROLAMPORTS</C> is set.
      </P>

      <H2 id="exits">Exits and claims</H2>
      <H3>Close before A resolves</H3>
      <P>
        <B>Close position</B> on the market page (<C>buildClosePosition</C>) redeems matched YES + NO shares in each branch, sells the rest back to the pool with a 1% slippage limit, then merges matched cA_YES + cA_NO into USDC. It is offered only while A is unresolved and the pair is open. The panel shows what closing returns now against the marked value (<C>quoteClose</C>), and a sale that moves a pool past the same thresholds as the buy-side guard needs an explicit confirmation (<B>Close anyway</B>).
      </P>
      <H3>Unlock matched escrow</H3>
      <P>
        Equal amounts of cA_YES and cA_NO are worth exactly $1 a pair in every outcome, so <C>merge</C> turns them back into USDC at any time. The app offers this as <B>Unlock</B> before A resolves.
      </P>
      <H3>Settle after A resolves</H3>
      <P>
        <C>buildClaims</C> builds one settlement: if the branch for the world that happened has resolved, it claims the winning shares (paid in that world’s cA token) and redeems everything for USDC; if B has not resolved yet, your B position stays open until it does, and a pure refund is offered as <B>Redeem refund</B>. Portfolio sums these into <B>Claim all</B>.
      </P>

      <H2 id="program">The escrow program</H2>
      <P>
        <C>programs/sequitur</C> has seven instructions. It sets no prices and holds no pools; everything it reads about markets comes from PREDICT’s own <C>Market</C> accounts.
      </P>
      <Table
        min={620}
        head={["Instruction", "Who", "What"]}
        rows={[
          [<C key="1">initialize_registry</C>, "anyone, once", "Creates the registry; the signer becomes admin."],
          [<C key="2">create_pair</C>, "anyone", "Registers a pair on an unresolved Market A whose collateral is the pair’s collateral mint; creates the cA_YES and cA_NO mints and the vault. Titles up to 96 bytes, category up to 24."],
          [<C key="3">link_markets</C>, "pair creator, once", "Records B|A (must be collateralised by cA_YES), B|¬A (by cA_NO) and an optional standalone B (by USDC). Both branch markets must have the pair creator as their authority, so one party answers “did B happen” in both worlds."],
          [<C key="4">split</C>, "anyone", "Locks N collateral and mints N cA_YES + N cA_NO. Fails once A has resolved."],
          [<C key="5">merge</C>, "anyone", "Burns N of each and releases N collateral. Allowed at any time."],
          [<C key="6">redeem</C>, "anyone", "After A resolves, burns the winning token for collateral 1:1. The losing token is rejected."],
          [<C key="7">set_featured</C>, "registry admin", "Features or unfeatures a pair in the app. Never touches funds."],
        ]}
      />
      <P>
        <B>The invariant.</B> Before A resolves, the vault holds as much collateral as there are cA_YES, and as there are cA_NO. After A resolves, it holds the supply of the winning token. The program keeps this by construction: every mint is paired with a deposit of the same amount and every payout with a burn of the same amount, and <C>merge</C> and <C>redeem</C> check that the vault holds at least what they pay. The end-to-end test (<C>app/scripts/e2e-lifecycle.mts</C>) asserts the equality at every step of a full lifecycle against the real PREDICT binary.
      </P>

      <Callout label="The honest caveats">
        <UL>
          <li>The refund is the stake in USDC. Solana network fees and the rent for new token accounts are not refunded.</li>
          <li>Being in the right world is not enough: B still has to resolve, and branch markets are resolved by the pair’s creator unless the resolver bot created them.</li>
          <li>Branch pools are denominated in cA tokens, so a branch’s liquidity is only worth anything in its own world.</li>
        </UL>
      </Callout>
    </DocArticle>
  );
}
