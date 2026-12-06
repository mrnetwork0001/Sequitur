import type { Metadata } from "next";
import { KEEPER_THRESHOLD } from "../../../lib/bots";
import { SWAP_FEE_BPS } from "../../../lib/config";
import { DEVNET, SCRIPT } from "../../../components/docs/facts";
import { A, Addr, B, C, DocArticle, H2, H3, P, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Limits and FAQ" };

const Tag = ({ children, tone }: { children: string; tone: "real" | "test" | "preview" }) => (
  <span
    className={
      "inline-flex h-[18px] items-center whitespace-nowrap px-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] ring-1 ring-inset " +
      (tone === "real" ? "text-yes ring-yes/45" : tone === "test" ? "text-warn ring-warn/45" : "text-world-n ring-world-n/50")
    }
  >
    {children}
  </span>
);

const FAQ: [string, React.ReactNode][] = [
  [
    "Is the refund really 100%?",
    <>Of the stake, yes. The refund leg is the half of your split that was never traded, so it pays no fee and has no price risk; if your world doesn’t happen it redeems 1:1. Network fees and token-account rent are separate.</>,
  ],
  [
    "Who decides the outcomes?",
    <>Each PREDICT market’s authority. Market A decides which conditional token redeems; the branch markets decide B and must have the pair creator as authority. Markets the resolver bot created settle from Pyth. The market page names the resolver of every market.</>,
  ],
  [
    "What does a trade cost?",
    <>PREDICT’s {SWAP_FEE_BPS / 100}% fee on the traded leg, the price impact of your order, and Solana network fees, plus rent the first time you hold a new token. The ticket shows the fee and impact before you sign.</>,
  ],
  [
    "Can I get out before anything resolves?",
    <>Yes. Close position on the market page sells your shares back and merges matched escrow into USDC, while A is unresolved and the pair is open. In a thin pool that can return much less than the marked value; the panel shows the estimate first.</>,
  ],
  [
    "Does the app hold my keys or funds?",
    <>No. Every trade, claim and launch step is built in your browser and signed by your wallet. Two exceptions: a Pyth condition for Market A is created by the server with the resolver key, and the optional test wallet is a key this page creates and keeps in this browser. Funds sit in PREDICT pools, in the pair’s vault or in your wallet. The server holds only the bot and faucet keys.</>,
  ],
  [
    "Is lift proof that A causes B?",
    <>No. Lift is P(B|A) − P(B|¬A), the market’s price for how much A moves B. It is a price, not evidence of cause.</>,
  ],
];

export default function Limits() {
  return (
    <DocArticle
      href="/docs/limits"
      title="Limits and"
      accent="FAQ."
      lead={
        <>
          <strong>This deployment is real code on a real chain with test money: the programs, pools, trades and bot actions all happen on Solana devnet, and the USDC has no value.</strong>{" "}
          This page labels what is real, what is test and what is an estimate, so the real parts can be checked.
        </>
      }
    >
      <H2 id="real-or-preview">Real or preview</H2>
      <Table
        min={700}
        head={["Thing", "Status", "Detail"]}
        rows={[
          ["Programs and markets", <Tag key="1" tone="real">Real, devnet</Tag>, "The Sequitur escrow and the official PREDICT pm-AMM, deployed on devnet. Every pair, price and position is read from the chain."],
          ["USDC", <Tag key="2" tone="test">Test token</Tag>, <>PREDICT’s devnet mock mint <Addr value={DEVNET.usdc} short />. No value.</>],
          ["Faucet", <Tag key="3" tone="test">Test funds</Tag>, "Real devnet transfers of test tokens. USDC comes from PREDICT’s faucet, 1,000 per wallet per hour; SOL from a devnet airdrop or this deployment’s faucet wallet."],
          ["Test wallet", <Tag key="4" tone="test">Test only</Tag>, <>A keypair saved in this browser’s localStorage (<C>app/src/lib/test-wallet.ts</C>), offered only off mainnet. It survives refreshes and disconnects; clearing site data loses it, and any script on this origin could read it, which is why it never exists on mainnet.</>],
          ["Live rounds", <Tag key="9" tone="test">Run by this deployment</Tag>, "Short Pyth-settled pairs the resolver bot launches and seeds with its own test USDC. How often they open depends on the resolver’s SOL; with too little, they pause."],
          ["Pool depth", <Tag key="5" tone="real">Real, thin</Tag>, "Real PREDICT pools seeded with small amounts of test USDC, so orders move prices a lot."],
          ["Portfolio value", <Tag key="6" tone="preview">Estimate</Tag>, "Marked at spot pool prices, not at what a sale would fetch."],
          ["P&L history", <Tag key="7" tone="preview">Derived</Tag>, `Rebuilt from the wallet’s last ${SCRIPT.walletHistory} transactions and priced at keeper snapshots taken about every two minutes.`],
          ["Share cards", <Tag key="8" tone="real">From chain</Tag>, `Computed on the server from the wallet’s transactions and balances; cached for ${SCRIPT.cardCacheSeconds} seconds.`],
          ["Keeper and resolver", <Tag key="9" tone="real">Run by this deployment</Tag>, "Bots on the operator’s machine, trading their own test USDC and resolving only markets they created. Every action carries an on-chain memo."],
          ["Pyth prices", <Tag key="10" tone="real">Devnet accounts</Tag>, "Read from Pyth PriceUpdateV2 accounts on devnet and used as they are. Localnet reads mainnet."],
          ["Keeper band", <Tag key="11" tone="preview">Target</Tag>, `The keeper acts at a ${(KEEPER_THRESHOLD * 100).toFixed(1)} pp gap on each ${SCRIPT.keeperSeconds}-second tick. Gaps can be wider in between, or after one capped fix.`],
          ["Account rent on Launch", <Tag key="12" tone="preview">Fixed estimate</Tag>, "The ≈ 0.12 SOL on the launch summary is written into the page, not computed."],
          ["Illustrations", <Tag key="13" tone="preview">Generated art</Tag>, "Images in app/public/art are generated illustrations, not data."],
          ["Audit", <Tag key="14" tone="test">None</Tag>, "The escrow has end-to-end tests against the real PREDICT binary but no external audit."],
        ]}
      />

      <H2 id="data">Keys and your data</H2>
      <UL>
        <li>There is no database and no account. The browser’s local storage holds the theme, an unfinished launch (<C>sequitur:launch:&lt;cluster&gt;:&lt;wallet&gt;</C>), the wallet adapter’s note of which wallet you last picked and, if you used it, the test wallet’s secret key (<C>sequitur:test-wallet:&lt;cluster&gt;</C>). Session storage briefly holds <C>sequitur:try</C> while a one-tap try connects.</li>
        <li>The server holds the bot and faucet keypairs, in the keys folder or <C>SEQUITUR_KEY_&lt;NAME&gt;</C> env vars. No route returns them.</li>
        <li>Everything you do is public on the chain, like any Solana transaction. A share card can be built for any wallet and pair by anyone who knows both.</li>
      </UL>

      <H2 id="known">Known limitations</H2>
      <UL>
        <li>Most markets are resolved by the wallet that created them. Check the resolver on the market page before trading.</li>
        <li>Branch liquidity is denominated in cA tokens, so its value depends on A’s outcome as well as B’s.</li>
        <li>PREDICT blocks normal liquidity withdrawals once a market resolves; LPs recover through <C>claim_lp_residuals</C> and <C>claim_winnings</C>, which Withdraw liquidity runs.</li>
        <li>The price-impact guard is in the app only; the programs accept any order a wallet signs.</li>
        <li>The HTTP routes have no authentication or rate limiting; see <A href="/docs/api#oracle">the API page</A>.</li>
        <li><C>scripts/deploy.sh</C> does not build or deploy the SBPF v3 program devnet now requires; see <A href="/docs/self-hosting#program">Self-hosting</A>.</li>
        <li>The app reads only the keeper’s last {SCRIPT.botLogKeeper} and the resolver’s last {SCRIPT.botLogResolver} transactions, so old fixes and snapshots drop out of the feeds and charts.</li>
      </UL>

      <H2 id="faq">FAQ</H2>
      {FAQ.map(([q, a]) => (
        <div key={q}>
          <H3>{q}</H3>
          <P>{a}</P>
        </div>
      ))}
      <P className="mt-10">
        Still unsure? The <A href="/docs/how-it-works#one-trade">life of one trade</A> follows a real position, including a loss, through every transaction. <B>Every claim on these pages can be checked against the code or the chain.</B>
      </P>
    </DocArticle>
  );
}
