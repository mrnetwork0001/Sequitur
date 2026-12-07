import type { Metadata } from "next";
import { PYTH_FEEDS } from "../../../lib/bots";
import { SCRIPT } from "../../../components/docs/facts";
import { A, B, C, Callout, DocArticle, H2, Method, P, Pre, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "HTTP API" };

const FEEDS = Object.keys(PYTH_FEEDS);

function Route({ method, path }: { method: "GET" | "POST"; path: string }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-2.5 border border-line bg-panel px-4 py-2.5">
      <Method>{method}</Method>
      <code className="font-mono text-[13px] text-fg [overflow-wrap:anywhere]">{path}</code>
    </div>
  );
}

export default function Api() {
  return (
    <DocArticle
      href="/docs/api"
      title="HTTP"
      accent="API."
      lead={
        <>
          <strong>The app has eight server routes, all under <C>/api</C>, and none of them needs authentication or touches user funds.</strong>{" "}
          Everything else the browser shows comes straight from the Solana RPC. Responses are JSON unless noted; the examples below are real responses from the devnet deployment.
        </>
      }
    >
      <Table
        min={600}
        head={["Route", "Method", "Purpose"]}
        rows={[
          [<C key="1">/api/faucet</C>, "POST", "Test SOL and USDC for a wallet (never on mainnet)"],
          [<C key="2">/api/pyth</C>, "GET", "Current Pyth prices, read server-side"],
          [<C key="6">/api/rounds</C>, "GET", "The live round to show now, other open rounds, recent results and their Pyth prices"],
          [<C key="3">/api/bots</C>, "GET", "Keeper and resolver addresses, so the browser can read their memo log"],
          [<C key="4">/api/oracle/condition</C>, "GET, POST", "Status of, and creation of, Pyth-resolved Market A"],
          [<C key="5">/api/card/&lt;wallet&gt;/&lt;pair&gt;</C>, "GET", "Share card PNG, or its data as JSON"],
          [<C key="7">/api/mcp</C>, "POST", <>MCP server for AI agents (see <A href="/docs/agents">AI agents</A>)</>],
          [<C key="8">/api/tg/solflare</C>, "POST", <>Solflare deeplinks for the Telegram Mini App (see <A href="/docs/telegram">Telegram</A>)</>],
        ]}
      />

      <H2 id="faucet">Faucet</H2>
      <Route method="POST" path="/api/faucet" />
      <P>Body <C>{`{ "wallet": "<base58 address>" }`}</C>. What it does depends on the cluster:</P>
      <UL>
        <li>
          <B>devnet</B>: requests a 1 SOL airdrop; if that fails and the server has a <C>faucet</C> key, sends {SCRIPT.gasSol} SOL from it to wallets holding under 0.01 SOL. Then it forwards the wallet to PREDICT’s devnet faucet (<C>https://pm-amm-devnet.vercel.app/api/faucet</C>), which allows one request per wallet per hour.
        </li>
        <li>
          <B>localnet</B>: airdrops 2 SOL and mints {SCRIPT.localFaucetUsdc.toLocaleString("en-US")} USDC with the local mint authority from <C>scripts/localnet.sh</C>.
        </li>
        <li>
          <B>mainnet</B>: <C>404</C> <C>{`{ "error": "No faucet on mainnet" }`}</C>.
        </li>
      </UL>
      <Table
        min={520}
        head={["Status", "Body"]}
        rows={[
          ["200", <C key="a">{`{ "ok": true, "usdc": <amount>, "airdrop": "1 SOL" | "0.02 SOL" | "already funded" | null, "signature": "…" }`}</C>],
          ["400", <C key="b">{`{ "error": "Pass a valid wallet address" }`}</C>],
          ["PREDICT’s status, or 502", <><C>{`{ "error": "<reason>. The PREDICT devnet faucet allows one request per wallet per hour.", "airdrop": … }`}</C></>],
          ["500 (localnet)", "Missing mint authority file, or the mint transaction failed"],
        ]}
      />

      <H2 id="pyth">Pyth prices</H2>
      <Route method="GET" path="/api/pyth?feeds=SOL/USD,BTC/USD" />
      <P>
        Reads the <C>PriceUpdateV2</C> accounts for {FEEDS.join(", ")} (shard 0) in one RPC call, because public RPCs reject many browser origins. Omit <C>feeds</C> for all three. The server caches the read for {SCRIPT.pythCacheSeconds} seconds and shares one in-flight request; responses carry <C>Cache-Control: public, max-age=5</C>. On an RPC error it answers <C>502</C> with the error and the last cached prices.
      </P>
      <Pre label="response">{`{"prices":[{"feed":"SOL/USD","account":"7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE",
  "price":56.945001160000004,"conf":0.01999884,"publishTime":1796516234}]}`}</Pre>

      <H2 id="rounds">Live rounds</H2>
      <Route method="GET" path="/api/rounds" />
      <P>
        Reads the newest 24 pairs (one registry read and one batched fetch, not every pair), keeps the ones the resolver created with category <C>Live round</C>, and returns the open round with at least 45 seconds left as <C>live</C>, the other open rounds as <C>upcoming</C>, the last five closed ones as <C>recent</C>, and the Pyth prices they settle on. Cached for 4 seconds; <C>enabled</C> is false when the server knows no resolver address. The landing card, the Markets banner and Today read it every 5 seconds.
      </P>
      <Pre label="example response (localnet, trimmed)">{`{"now":1796517256,"enabled":true,
 "live":{"pairId":8,"a":{"feed":"SOL/USD","op":">","strike":57.32,"title":"SOL/USD above $57.32 at expiry"},
  "b":{"feed":"BTC/USD","op":">","strike":42938,"title":"BTC/USD above $42,938 at expiry"},
  "startTs":1796517234,"endA":1796517594,"endB":1796517654,"pA":0.5,"pBA":0.6,"pBNA":0.4,
  "phase":"open","aWon":0,"bWon":0,"depth":1076},
 "upcoming":[],"recent":[],"prices":{"SOL/USD":{"price":57.3177,"publishTime":1796517233}}}`}</Pre>

      <H2 id="bots">Bot addresses</H2>
      <Route method="GET" path="/api/bots" />
      <P>
        Returns the public keys from <C>NEXT_PUBLIC_KEEPER_ADDRESS</C> and <C>NEXT_PUBLIC_RESOLVER_ADDRESS</C>, falling back to the server’s keys; <C>null</C> for any it cannot find. The browser calls it only when the env vars are missing.
      </P>
      <Pre label="response">{`{"keeper":"DJmKTVYBdgN2QXCnopfHR7YNRTBMHLdNj2q87PchHNXQ",
 "resolver":"CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz"}`}</Pre>

      <H2 id="oracle">Pyth conditions</H2>
      <Route method="GET" path="/api/oracle/condition" />
      <P>
        <C>available</C> is false on mainnet; <C>resolver</C> is null when the server has no resolver key. The Launch page shows the Pyth option only when both are set. <C>seed</C> is the raw USDC the resolver puts into each new market.
      </P>
      <Pre label="response">{`{"feeds":["SOL/USD","BTC/USD","ETH/USD"],"resolver":"CMPaoH34F3m3o3wECPrU7NaGGnK7qB3FZd7xBwTcDfbz",
 "seed":50000000,"available":true}`}</Pre>
      <Route method="POST" path="/api/oracle/condition" />
      <P>Creates a PREDICT market with the resolver as authority, named after the condition, and seeds it from the resolver’s own test USDC.</P>
      <Table
        min={560}
        head={["Field", "Rule"]}
        rows={[
          [<C key="f">feed</C>, FEEDS.join(", ")],
          [<C key="o">op</C>, <><C>&quot;&gt;&quot;</C> or <C>&quot;&lt;&quot;</C> (anything else means above)</>],
          [<C key="s">strike</C>, "Positive number, USD"],
          [<C key="e">endTs</C>, "Unix seconds, at least 5 minutes and at most 30 days from now (PREDICT’s limit)"],
          [<C key="p">priceBps</C>, "Opening P(A), 100 to 9900"],
        ]}
      />
      <Table
        min={520}
        head={["Status", "Body"]}
        rows={[
          ["200", <C key="a">{`{ "market": "…", "name": "SOL/USD above $250 at expiry", "endTs": …, "signature": "…", "resolver": "…" }`}</C>],
          ["400", "The first rule that failed, as { error }"],
          ["404", "Mainnet"],
          ["503", "No resolver key on the server, or the resolver holds less than the seed"],
          ["500", "The transaction failed"],
        ]}
      />

      <H2 id="card">Share card</H2>
      <Route method="GET" path="/api/card/<wallet>/<pair id>[.png]?theme=light&format=json&v=<sig prefix>" />
      <Table
        min={560}
        head={["Parameter", "Effect"]}
        rows={[
          [<C key="t">theme=light</C>, "Light card; anything else is dark"],
          [<C key="f">format=json</C>, <>The card data instead of the image (the shape is <C>CardData</C> in <C>app/src/lib/card-shared.ts</C>)</>],
          [<C key="v">v</C>, <>Cache key; the app passes the first 16 characters of the latest signature so a card requested right after a trade includes it. Results are cached for {SCRIPT.cardCacheSeconds} seconds per wallet, pair and <C>v</C>.</>],
        ]}
      />
      <Table
        min={520}
        head={["Status", "Body"]}
        rows={[
          ["200", <>PNG, 1200×630, <C key="c">Cache-Control: public, max-age=30, s-maxage=60, stale-while-revalidate=300</C>; or JSON with <C>max-age=15, s-maxage=30</C></>],
          ["400", "Bad card address (invalid wallet, or a pair id that is not 1 to 9 digits)"],
          ["404", "No trades by this wallet on this pair (JSON: null)"],
          ["502", "Could not build the card"],
        ]}
      />
      <Pre label="format=json, trimmed">{`{"wallet":"3EnndvycPp1ybciVemdyfQoHdDzwGJrQ6uqvdNj9kiiB","pairId":5,"cluster":"devnet",
 "eventA":"SOL/USD above $56 at expiry","eventB":"BTC/USD above $42,650 at expiry",
 "kind":"lost","leg":"bANo","world":"a","aOutcome":"yes","cost":500,"received":0,
 "value":0,"pnl":-500,"pEntry":0.9369571931748762,"pNow":0,"series":[…],…}`}</Pre>
      <P>
        The page at <C>/card/&lt;wallet&gt;/&lt;pair id&gt;</C> renders the same data with this image as its Open Graph and X preview. See <A href="/docs/share-cards">Share cards</A>.
      </P>

      <Callout label="Security limits" tone="warn">
        <UL>
          <li>None of the routes has authentication or rate limiting of its own. Anyone can call <C>POST /api/oracle/condition</C>, and each call spends {SCRIPT.oracleSeedDevnet} of the resolver’s test USDC on devnet; it answers 503 once the resolver runs low.</li>
          <li>The faucet and the condition route refuse to run on mainnet. The faucet’s SOL fallback spends the deployment’s own faucet wallet.</li>
          <li>No route accepts or returns a secret. Server keys are read from the keys folder or <C>SEQUITUR_KEY_&lt;NAME&gt;</C> and never leave the server.</li>
        </UL>
      </Callout>
    </DocArticle>
  );
}
