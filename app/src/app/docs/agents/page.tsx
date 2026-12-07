import type { Metadata } from "next";
import { CLUSTER } from "../../../lib/config";
import { B, C, Callout, DocArticle, H2, OL, P, Pre, Stages, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "AI agents (MCP)" };

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://onsequitur.vercel.app").replace(/\/$/, "");
const MCP_URL = `${SITE}/api/mcp`;

/** A tool name that never breaks across lines. */
function Tool({ children }: { children: string }) {
  return <code className="whitespace-nowrap border border-line bg-raised/70 px-[5px] py-px font-mono text-[0.86em] text-fg">{children}</code>;
}

export default function Agents() {
  return (
    <DocArticle
      href="/docs/agents"
      title="AI agents"
      accent="(MCP)."
      lead={
        <>
          <strong>Sequitur runs a Model Context Protocol server at <C>/api/mcp</C>.</strong> An agent such as Claude, Codex,
          Cursor, Grok, Antigravity or your own can list the markets, price a trade against the live pools and prepare it. The trade itself still needs a
          person: it executes only when they open the link the agent gives them and sign with their own wallet.
        </>
      }
    >
      <H2 id="connect">Connect</H2>
      <P>
        The server speaks Streamable HTTP, needs no key and keeps no session, so any MCP client can use the URL directly:
      </P>
      <Pre label="MCP server">{MCP_URL}</Pre>
      <Table
        min={560}
        head={["Client", "How"]}
        rows={[
          ["Claude Code", <C key="1">{`claude mcp add --transport http sequitur ${MCP_URL}`}</C>],
          ["Claude (web and desktop)", "Settings, Connectors, Add custom connector, then paste the URL"],
          ["Codex (OpenAI)", <C key="c">{`codex mcp add sequitur --url ${MCP_URL}`}</C>],
          ["Grok (xAI API)", <C key="x">{`"tools": [{ "type": "mcp", "server_label": "sequitur", "server_url": "${MCP_URL}" }]`}</C>],
          ["Antigravity (Google)", <C key="g">{`{ "mcpServers": { "sequitur": { "serverUrl": "${MCP_URL}" } } }`}</C>],
          ["Cursor, Windsurf, others", <C key="3">{`{ "mcpServers": { "sequitur": { "url": "${MCP_URL}" } } }`}</C>],
        ]}
      />
      <P>Then ask in plain words, for example:</P>
      <Pre label="Prompt">{`What's the live round on Sequitur?
Quote me $5 on B YES if A happens.
If the price impact is fine, prepare it for my wallet <address>.`}</Pre>

      <H2 id="tools">Tools</H2>
      <P>All six tools only read chain state. None of them holds a key, signs or sends a transaction, and each is marked read-only for the client.</P>
      <Table
        min={640}
        head={["Tool", "What it returns"]}
        rows={[
          [<Tool key="1">list_markets</Tool>, "Pairs with P(A), P(B if A), P(B if not A), the lift between them, branch depth and time left. Filter by status or text."],
          [<Tool key="2">get_market</Tool>, "One pair in full: every pool, its expiry and resolution, the escrow accounts, and whether A settles from Pyth or by its creator."],
          [<Tool key="3">get_live_round</Tool>, "The short Pyth-settled round open now, the others still open, recent results and current Pyth prices."],
          [<Tool key="4">quote_trade</Tool>, "Payout if right, refund if the condition fails, fee, price impact, and the ticket's impact level with the largest stake that needs no warning."],
          [<Tool key="5">prepare_trade</Tool>, "A link that opens the trade ticket filled in. With a wallet address it also simulates the trade for that wallet and returns the unsigned transaction."],
          [<Tool key="6">get_positions</Tool>, "A wallet's positions: tokens per pair, value at current prices and what it can claim now."],
        ]}
      />

      <H2 id="human-in-the-loop">The person signs</H2>
      <P>
        Sequitur never holds anyone&apos;s keys, so a person stays in the loop because of how the app is built, not because
        of a setting:
      </P>
      <Stages
        items={[
          { title: "The agent quotes", body: <>It calls <C>quote_trade</C> and reads the same numbers the ticket shows, including the price-impact level.</> },
          { title: "The agent prepares", body: <><C>prepare_trade</C> returns <C>approve_url</C>, for example <C>/markets/63?world=yes&amp;side=yes&amp;amount=5</C>. Nothing has moved yet.</> },
          { title: "The person reviews", body: <>The link opens the ticket with the world, side and stake filled in. The price-impact guard applies as for any order: a warning, a required confirmation, or a refusal.</> },
          { title: "The person signs", body: <>Only their wallet signature sends the split and the swap. They can change the stake or close the page instead.</> },
        ]}
      />
      <Callout label="What the agent is told">
        The server&apos;s instructions tell the agent that nothing is traded until the person signs, never to report a trade as
        placed before they confirm it, and to suggest a smaller stake when the impact level is <C>caution</C> or <C>confirm</C>.
        <C>prepare_trade</C> refuses orders at <C>blocked</C>, which cannot profit even if right.
      </Callout>

      <H2 id="unsigned">Unsigned transactions</H2>
      <P>
        Given <C>wallet</C>, <C>prepare_trade</C> builds the trade for that address, simulates it and returns
        <C>unsigned_transaction_base64</C>. The simulation catches a short USDC balance or a wallet with no SOL for fees
        before anyone opens the link. The transaction is meant for a wallet the person controls; its blockhash expires in
        about a minute, so prepare it again if it goes stale.
      </P>

      <H2 id="limits">Limits</H2>
      <UL>
        <li>
          <B>Network.</B> The server reads the cluster this deployment runs on ({CLUSTER}).{" "}
          {CLUSTER === "mainnet" ? "Trades use real USDC." : "Trades use test USDC; new wallets get it from the faucet in the app."}
        </li>
        <li><B>No accounts.</B> There is no sign-in, so <C>get_positions</C> works for any public address, as a block explorer does.</li>
        <li><B>No claims or closes.</B> Settling and closing a position happen on its page in the app. An agent can say what is claimable and link there.</li>
        <li><B>Freshness.</B> Market lists are cached for five seconds and live rounds for four. Quotes use pool state at the moment of the call.</li>
      </UL>

      <H2 id="code">Code</H2>
      <OL>
        <li><C>app/src/lib/agent-tools.ts</C>: the tools, built on the same quote, price-impact and trade-building code as the ticket.</li>
        <li><C>app/src/app/api/mcp/route.ts</C>: the Streamable HTTP endpoint, one stateless server per request.</li>
        <li><C>app/src/components/TradeTicket.tsx</C>: reads <C>world</C>, <C>side</C> and <C>amount</C> from the link.</li>
      </OL>
    </DocArticle>
  );
}
