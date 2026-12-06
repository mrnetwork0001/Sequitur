import type { Metadata } from "next";
import { MEMO_PROGRAM_ID, PYTH_FEEDS, pythPriceAccount, type FeedSymbol } from "../../lib/bots";
import { PREDICT_PROGRAM_ID, SEQUITUR_PROGRAM_ID, SWAP_FEE_BPS } from "../../lib/config";
import { DEVNET, version } from "../../components/docs/facts";
import { DOC_ORDER } from "../../components/docs/nav";
import { A, Addr, B, C, Callout, DocArticle, H2, KV, OL, P, UL } from "../../components/docs/prose";

// The layout's title template does not apply to a page in its own segment.
export const metadata: Metadata = { title: { absolute: "Welcome · Sequitur Docs" } };

const FEEDS = Object.keys(PYTH_FEEDS) as FeedSymbol[];

const READING: [string, string][] = [
  ["/docs/how-it-works", "the loop in four steps, then one real devnet trade followed from split to settlement"],
  ["/docs/trading", "what the single transaction contains and why the refund is exactly the stake"],
  ["/docs/price-impact", "why the ticket warns or refuses on the thin devnet pools"],
  ["/docs/autopilot", "the two bots, what they are allowed to do, and the memo log you can audit"],
  ["/docs/limits", "a plain list of what is real, what is test money and what is not done yet"],
  ["/docs/self-hosting", "env vars, the SBPF v3 devnet build and the things that will bite you"],
];

export default function DocsHome() {
  return (
    <DocArticle
      href="/docs"
      title="Welcome to"
      accent="Sequitur."
      lead={
        <>
          <strong>Sequitur is a conditional prediction market on Solana: you trade event B in the world where event A happens, and if A doesn’t happen your stake comes back in full.</strong>{" "}
          Every price and every trade runs on the official PREDICT pm-AMM. Sequitur adds one small escrow program that turns USDC into two conditional tokens, one for each world, and pays out the right one once A resolves.
        </>
      }
    >
      <H2 id="why">Why it exists</H2>
      <P>
        A market on A and a market on B give you two numbers. Neither tells you whether A moves B, or by how much, and that relationship is usually what a decision depends on. Sequitur lists B twice: once as a PREDICT market that only lives in the world where A happens (B|A) and once for the world where it doesn’t (B|¬A). The difference between the two prices, the <B>lift</B>, is the market’s price for how much A moves B. Because each branch is collateralised by its own world’s token, a bet on one world never pays for the other.
      </P>
      <UL>
        <li>
          <B>PREDICT</B> - prices and runs every market on its pm-AMM, with a {SWAP_FEE_BPS / 100}% swap fee.
        </li>
        <li>
          <B>The Sequitur escrow</B> - locks USDC 1:1 into cA_YES and cA_NO, and redeems the winning one 1:1 after A resolves.
        </li>
        <li>
          <B>Autopilot</B> - two bots run by this deployment: a keeper that holds each standalone B market at the blend the branches imply, and a resolver that settles price conditions from Pyth and, on test clusters, keeps a short live round open.
        </li>
      </UL>

      <H2 id="where">Where everything lives</H2>
      <P>Routes are relative to the app’s own origin. Accounts link to Solana Explorer on devnet, where this deployment runs.</P>
      <KV
        rows={[
          ["Landing page", <A key="l" href="/">/</A>],
          ["All pairs", <A key="m" href="/markets">/markets</A>],
          ["One pair (trade, position, creator tools)", <><C>/markets/&lt;pair id&gt;</C>, for example <A href="/markets/1">/markets/1</A></>],
          ["Portfolio", <A key="p" href="/portfolio">/portfolio</A>],
          ["Launch a pair", <A key="la" href="/launch">/launch</A>],
          ["Public trade card", <C key="c">/card/&lt;wallet&gt;/&lt;pair id&gt;</C>],
          ["Card image and JSON", <><C>/api/card/&lt;wallet&gt;/&lt;pair id&gt;</C> with <C>?theme=light</C>, <C>?format=json</C>, <C>?v=</C></>],
          ["Test-funds faucet", <><C>POST /api/faucet</C> (also the header’s Get test USDC button)</>],
          ["Pyth prices", <A key="py" href="/api/pyth">GET /api/pyth</A>],
          ["Bot addresses", <A key="b" href="/api/bots">GET /api/bots</A>],
          ["Live rounds", <A key="r" href="/api/rounds">GET /api/rounds</A>],
          ["Phone home and menu", <><C>/today</C> and <C>/more</C> (phones only; wider windows go to <C>/markets</C>)</>],
          ["These docs", <A key="d" href="/docs">/docs</A>],
          ["Pyth condition status", <A key="o" href="/api/oracle/condition">GET /api/oracle/condition</A>],
          ["Open the app", <><C>/app</C> sends phones (900px wide or less) to <C>/today</C> and wider windows to <C>/markets</C></>],
          ["Sequitur escrow program", <Addr key="s" value={SEQUITUR_PROGRAM_ID.toBase58()} />],
          ["PREDICT pm-AMM program", <Addr key="pr" value={PREDICT_PROGRAM_ID.toBase58()} />],
          ["Test USDC (PREDICT devnet mock)", <Addr key="u" value={DEVNET.usdc} />],
          ["Coherence keeper bot", <Addr key="k" value={DEVNET.keeper} />],
          ["Pyth resolver bot", <Addr key="r" value={DEVNET.resolver} />],
          ["Deployer, upgrade authority and registry admin", <Addr key="d" value={DEVNET.deployer} />],
          ["Faucet gas wallet", <Addr key="f" value={DEVNET.faucet} />],
          ...FEEDS.map((f): [string, React.ReactNode] => [`Pyth ${f} price account`, <Addr key={f} value={pythPriceAccount(f).toBase58()} />]),
          ["SPL Memo program (bot log)", <Addr key="memo" value={MEMO_PROGRAM_ID.toBase58()} />],
          ["Source", <><C>programs/sequitur</C> (escrow), <C>app/</C> (Next.js app, bots, scripts), <C>scripts/</C> (localnet, deploy)</>],
        ]}
      />

      <H2 id="stack">The stack, in one paragraph</H2>
      <P>
        The escrow is an Anchor 0.31.1 program (<C>programs/sequitur</C>) that reads PREDICT’s <C>Market</C> accounts through <C>declare_program!(pm_amm)</C> and the official IDL. The app is Next.js {version("next")} on the App Router with Turbopack, React {version("react")} and Tailwind CSS {version("tailwindcss")}; wallets connect through <C>@solana/wallet-adapter</C> (Phantom and Solflare, plus a browser-saved test wallet off mainnet), transactions are built with <C>@solana/web3.js</C> {version("@solana/web3.js")} and <C>@coral-xyz/anchor</C> {version("@coral-xyz/anchor")} against the bundled IDLs in <C>app/src/idl</C>, and charts use <C>lightweight-charts</C> {version("lightweight-charts")}. Every pair, price, position and bot record the browser shows is read straight from the Solana RPC. Besides serving pages, the server adds six API routes: the faucet, Pyth price reads, bot addresses, live rounds, creating Pyth conditions with the resolver key, and drawing share cards. Server keys live in a keys folder outside the app (<C>.devnet-keys/</C> at the repo root on devnet, or <C>SEQUITUR_KEYS_DIR</C>), or as <C>SEQUITUR_KEY_&lt;NAME&gt;</C> env vars on hosts without a disk. The keeper and resolver are a separate long-running Node process, <C>npm run bots</C>, which also launches the live rounds.
      </P>

      <H2 id="reading-order">Reading order</H2>
      <OL>
        {READING.map(([href, why]) => (
          <li key={href}>
            <A href={href}>{DOC_ORDER.find((d) => d.href === href)?.title}</A> - {why}.
          </li>
        ))}
      </OL>

      <Callout label="Before you trade" tone="warn">
        <p>
          This deployment runs on Solana devnet with PREDICT’s mock USDC, which has no value. The escrow program has not had an external audit. Most markets are resolved by the wallet that created them; Pyth-resolved markets are settled by a bot run by this deployment. Nothing here is financial advice.
        </p>
      </Callout>
    </DocArticle>
  );
}
