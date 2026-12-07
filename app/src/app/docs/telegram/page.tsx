import type { Metadata } from "next";
import { A, B, C, Callout, DocArticle, H2, OL, P, Stages, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Telegram bot and Mini App" };

export default function Telegram() {
  return (
    <DocArticle
      href="/docs/telegram"
      title="Telegram"
      accent="bot and Mini App."
      lead={
        <>
          <strong>Sequitur runs inside Telegram: a bot that posts the live round, markets and alerts, and a Mini App that is the full app.</strong>{" "}
          Inside Telegram there is no wallet extension, so the Mini App signs through the Solflare mobile app, using Solflare&apos;s
          documented deeplinks. Keys stay in Solflare; Sequitur never sees them.
        </>
      }
    >
      <H2 id="bot">The bot</H2>
      <P>
        It holds no Solana key and reads no RPC. Its data comes from the app&apos;s own <C>/api/rounds</C> and the MCP server
        (<C>/api/mcp</C>, see <A href="/docs/agents">AI agents</A>), the same endpoints any agent uses.
      </P>
      <Table
        min={560}
        head={["Command", "What it does"]}
        rows={[
          [<C key="1">/round</C>, "The live round: both conditions, the odds, Pyth prices and time left, with one-tap $5 trades that open the Mini App filled in"],
          [<C key="2">/markets</C>, "Open markets with P(A), P(B if A), P(B if not A) and the lift"],
          [<C key="3">/alerts</C>, "Posts every new live round and its result in this chat (on or off)"],
          [<C key="4">/watch &lt;address&gt;</C>, "Tells you when a position's condition resolves or has something to collect. Public address only; up to three per chat"],
          [<C key="5">/positions</C>, "Watched wallets' positions, value now and what can be collected"],
        ]}
      />

      <H2 id="mini-app">The Mini App</H2>
      <P>
        Telegram opens <C>/tg</C>, which reads Telegram&apos;s start parameter and hands over to the regular app pages: markets,
        the trade ticket, portfolio and claims all work as on the web. Inside Telegram the wallet list has three ways in:
      </P>
      <UL>
        <li><B>Solflare app.</B> Connects and signs through the Solflare mobile app, then returns to Telegram.</li>
        <li><B>Test wallet.</B> A free devnet wallet kept in the Mini App&apos;s storage, as on the web.</li>
        <li><B>Open Sequitur inside Solflare.</B> Solflare&apos;s browse link opens the app in Solflare&apos;s own browser, where it connects as usual.</li>
      </UL>

      <H2 id="signing">How signing works</H2>
      <Stages
        items={[
          { title: "Tap, then open Solflare", body: <>The app asks the server for a Solflare link (<C>/api/tg/solflare</C>) and shows a sheet; Telegram only opens outside links from a tap.</> },
          { title: "Approve in Solflare", body: <>Connect runs on the cluster this deployment uses. A trade is sent as <C>signAndSendTransaction</C>: Solflare signs and submits it.</> },
          { title: "Back to Telegram", body: <>Solflare opens <C>/tg/return</C> in the phone&apos;s browser. It decrypts the answer and sends the person to <C>t.me/&lt;bot&gt;?startapp=&lt;token&gt;</C>, which reopens the Mini App.</> },
          { title: "The app confirms", body: <>If the Mini App was still open, it has already found the transaction: it watches the chain for one from this wallet with the blockhash it sent for signing. Otherwise it reads the signature from the token.</> },
        ]}
      />
      <Callout label="Nothing is stored">
        Solflare encrypts its answer to a key the app picks per request. The server derives that key from a secret and a random
        request id (HMAC-SHA-256), so it can decrypt the answer later without keeping any state: the request id travels in the
        links. Encryption follows Solflare&apos;s own sample app: x25519, NaCl box with a 24-byte nonce, base58.
      </Callout>

      <H2 id="what-travels">What travels where</H2>
      <Table
        min={560}
        head={["Item", "Where it goes", "Why it is safe to carry"]}
        rows={[
          ["Wallet address", "Start token, browser storage", "Public"],
          ["Solflare session", "Start token, browser storage", "Signed by the wallet; Solflare still asks for approval of every transaction"],
          ["Transaction signature", "Start token", "Public once sent"],
          ["Unsigned transaction", "Encrypted inside the Solflare link", "Holds no key; only the wallet can sign it"],
        ]}
      />

      <H2 id="setup">Setting it up</H2>
      <OL>
        <li>Create the bot with @BotFather and keep the token secret.</li>
        <li>In @BotFather, Bot Settings, Configure Mini App: enable it with the URL <C>https://&lt;your app&gt;/tg?bot=&lt;bot username&gt;</C>. The return link <C>t.me/&lt;bot&gt;?startapp=</C> needs this main Mini App.</li>
        <li>Run the bot: <C>TELEGRAM_BOT_TOKEN=… npx tsx scripts/tg-bot.mts</C> (optional <C>SEQUITUR_APP_URL</C>, <C>TG_STATE_FILE</C>). It sets its commands and menu button itself. <C>--preview</C> prints its messages without Telegram.</li>
        <li>The relay needs a server secret: <C>TG_RELAY_SECRET</C>, or it derives one from the resolver or faucet key the deployment already holds.</li>
      </OL>

      <H2 id="limits">Limits</H2>
      <UL>
        <li>Each signature is a trip to the Solflare app and back. The first trade takes two: connect, then sign.</li>
        <li>Solflare&apos;s documentation does not cover Telegram&apos;s in-app browser. How each phone hands the links between Telegram, the browser and Solflare can differ between iOS and Android.</li>
        <li>The connect token is about 320 characters, inside Telegram&apos;s start-parameter limit.</li>
        <li>Devnet with test USDC, as everywhere in this build.</li>
      </UL>
    </DocArticle>
  );
}
