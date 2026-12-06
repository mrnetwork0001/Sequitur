import type { Metadata } from "next";
import { PYTH_FEEDS, conditionTitle } from "../../../lib/bots";
import { SCRIPT } from "../../../components/docs/facts";
import { A, B, C, Callout, DocArticle, H2, H3, P, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Launching a pair" };

const FEEDS = Object.keys(PYTH_FEEDS).join(", ");
const minutes = SCRIPT.launchMinSeconds / 60;

export default function Launch() {
  return (
    <DocArticle
      href="/docs/launch"
      title="Launching"
      accent="a pair."
      lead={
        <>
          <strong>Launch creates every market of a pair from your wallet, registers the escrow and seeds the liquidity, in five to seven wallet approvals that resume if you stop halfway.</strong>{" "}
          Market A can be a new PREDICT market, an existing one, or a Pyth price condition that the resolver bot creates and settles.
        </>
      }
    >
      <H2 id="form">The form</H2>
      <H3>Condition · A</H3>
      <Table
        min={600}
        head={["Mode", "What you fill in", "Who resolves A"]}
        rows={[
          ["Create new market", "Title, trading end, opening P(A) and liquidity in USDC.", "You, from the market page after it ends."],
          ["Use existing PREDICT market", "The market’s address. The app checks it exists, is collateralised by USDC and is unresolved, then fills in its name and end.", "Whoever created that market."],
          ["Pyth price condition", <>Feed ({FEEDS}), above or below, strike (with a link to fill in the live Pyth price), expiry and opening P(A). The title is generated, for example “{conditionTitle({ feed: "SOL/USD", op: ">", strike: 250 })}”.</>, "The resolver bot, from Pyth’s on-chain price."],
        ]}
      />
      <P>
        The Pyth option only appears when <C>GET /api/oracle/condition</C> reports a resolver key on the server and a non-mainnet cluster. On hosted deployments that means setting <C>SEQUITUR_KEY_RESOLVER</C>.
      </P>
      <H3>Outcome · B</H3>
      <P>
        Title, trading end, P(B if A), P(B if not A) and branch liquidity. Branch liquidity is escrowed once and seeds both branch markets, B|A in cA_YES and B|¬A in cA_NO. A checkbox, on by default, also lists B on its own in USDC with its own opening price and liquidity, so the direct price can be compared with the blend and the keeper has something to hold coherent.
      </P>
      <H3>Checks before the button enables</H3>
      <UL>
        <li>Titles up to 96 bytes (the program’s limit), category from a fixed list.</li>
        <li>Every market runs at least {minutes} minutes, PREDICT’s minimum, plus a 30 second margin; B ends no earlier than A.</li>
        <li>Every opening probability between 1% and 99%.</li>
        <li>At least 10 USDC of liquidity per market you seed, and enough USDC in the wallet for the total.</li>
      </UL>
      <P>
        The summary shows the USDC total, an account rent figure of about 0.12 SOL (a fixed estimate written into the page, not computed), and the number of approvals. Off mainnet, <B>Fill quick test pair</B> fills a pair whose A ends in 8 minutes and B in 9, with 100 USDC per market, so you can watch settlement end to end.
      </P>

      <H2 id="steps">The steps</H2>
      <P>
        <C>launchSteps</C> in <C>app/src/lib/flows.ts</C> builds the list; each step is one transaction and one approval.
      </P>
      <Table
        min={560}
        head={["Step", "Instructions", "When"]}
        rows={[
          ["Create Market A on PREDICT", "initialize_market, deposit_liquidity", "New market mode only"],
          ["Register the pair", "sequitur::create_pair", "Always"],
          ["Escrow seed USDC", "split, plus cA token accounts for you and for PREDICT’s protocol fee wallet", "Always"],
          ["Create B for A = YES", "initialize_market in cA_YES, named “IF YES · …”, deposit_liquidity", "Always"],
          ["Create B for A = NO", "initialize_market in cA_NO, named “IF NO · …”, deposit_liquidity", "Always"],
          ["Create standalone B", "initialize_market in USDC, deposit_liquidity", "If listed on its own"],
          ["Link the markets", "sequitur::link_markets", "Always"],
        ]}
      />
      <P>
        Progress is saved in the browser under <C>sequitur:launch:&lt;cluster&gt;:&lt;wallet&gt;</C> after every confirmed step. Coming back shows the list with <B>Resume</B> and <B>Discard</B>; finishing clears it and opens the new pair’s page. If the registry is not initialised on the cluster yet, the page offers <B>Initialize registry</B> instead, and that wallet becomes the admin.
      </P>

      <H2 id="pyth">Pyth conditions</H2>
      <P>
        Choosing a Pyth condition adds one server call before the wallet steps. <C>POST /api/oracle/condition</C> has the resolver key create Market A with the generated title and seed it with {SCRIPT.oracleSeedDevnet} test USDC on devnet ({SCRIPT.oracleSeedLocal} on localnet). Expiry must be at least 5 minutes and at most 30 days away. The form then continues as if you had picked that market as an existing A, so your wallet signs the rest. See the <A href="/docs/api#oracle">API page</A> for the contract and the <A href="/docs/autopilot#resolver">Autopilot page</A> for how it settles.
      </P>

      <H2 id="after">After launch: creator tools</H2>
      <P>
        On the market page, <B>Creator tools</B> lists the markets your wallet may resolve now (you are the authority and trading has ended): resolve A, and resolve the B markets together. <B>Withdraw liquidity</B> recovers your liquidity from every market in the pair. The app offers it once every market in the pair has resolved, through <C>claim_lp_residuals</C> then <C>claim_winnings</C>, because PREDICT blocks normal withdrawals once a market resolves. Liquidity paid out in cA tokens is redeemed afterwards through the normal claims.
      </P>

      <Callout label="What you are taking on" tone="warn">
        <UL>
          <li>You resolve every market you create. The program requires both branch markets to have the pair creator as authority, so with a new A you answer A and B; traders see you named as resolver.</li>
          <li>Seeded liquidity is market-making capital and can lose value as prices move.</li>
          <li>Pyth conditions depend on this deployment’s resolver bot running. If it stops, those markets stay unresolved until it runs again.</li>
        </UL>
      </Callout>
    </DocArticle>
  );
}
