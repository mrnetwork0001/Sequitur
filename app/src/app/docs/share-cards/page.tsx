import type { Metadata } from "next";
import { CARD_H, CARD_W } from "../../../lib/card-image";
import { KIND_COPY, type CardKind } from "../../../lib/card-shared";
import { SCRIPT } from "../../../components/docs/facts";
import { A, B, C, Callout, DocArticle, H2, P, Table, UL } from "../../../components/docs/prose";

export const metadata: Metadata = { title: "Share cards" };

const MEANING: Record<CardKind, string> = {
  open: "Still trading, marked at the pool price.",
  awaiting: "Trading has ended and the market hasn’t settled; still marked at the last pool price.",
  closed: "The wallet sold out before settlement.",
  won: "Settled with P&L of zero or more.",
  lost: "Settled with a loss.",
  refunded: "A went the other way and the escrow returned the stake.",
};

const EXAMPLE = "/card/3EnndvycPp1ybciVemdyfQoHdDzwGJrQ6uqvdNj9kiiB/5";

export default function ShareCards() {
  return (
    <DocArticle
      href="/docs/share-cards"
      title="Share"
      accent="cards."
      lead={
        <>
          <strong>A share card is one wallet’s result on one pair, drawn as a {CARD_W}×{CARD_H} image with its own public page, and every number on it is read from the chain on the server.</strong>{" "}
          The URL carries only the wallet and the pair, so a card cannot claim a result that did not happen.
        </>
      }
    >
      <H2 id="where">Where to get one</H2>
      <UL>
        <li>After a trade, the transaction window offers <B>View card</B>.</li>
        <li>On the portfolio, every traded pair, open or closed, has a <B>Card</B> button.</li>
        <li>
          Anyone can open <C>/card/&lt;wallet&gt;/&lt;pair id&gt;</C>, for example <A href={EXAMPLE}>the losing trade from How it works</A>.
        </li>
      </UL>
      <P>
        The card window offers <B>Post on X</B> (an intent link with a one-line summary and the card’s page URL), <B>Copy image</B> where the browser supports writing images to the clipboard, <B>Download PNG</B> and <B>Copy link</B>. The image follows the current theme.
      </P>

      <H2 id="kinds">What a card can say</H2>
      <P>The kicker and figure come from <C>KIND_COPY</C> in <C>app/src/lib/card-shared.ts</C>, shared by the image, the window and the page.</P>
      <Table
        min={620}
        head={["Kind", "Kicker on the card", "Figure", "Meaning"]}
        rows={(Object.keys(KIND_COPY) as CardKind[]).map((k) => [<C key={k}>{k}</C>, KIND_COPY[k].kicker, KIND_COPY[k].figure, MEANING[k]])}
      />

      <H2 id="built">How it is built</H2>
      <P>
        <C>loadCard</C> in <C>app/src/lib/card.ts</C> loads the pair, the wallet’s transactions and token balances, and the keeper’s snapshots, then runs the same <C>computePnl</C> as the portfolio. The position shown is the leg the wallet bought most of, preferring B shares over escrow tokens. Entry is the average fill (USDC paid per share bought), which includes the trade’s own price impact. The image is rendered by <C>next/og</C> in <C>app/src/lib/card-image.tsx</C> with fonts and a backdrop read from disk, which <C>next.config.ts</C> ships with the route.
      </P>
      <P>
        Results are cached in the server process for {SCRIPT.cardCacheSeconds} seconds per wallet, pair and <C>v</C>. The app passes the first 16 characters of the latest signature as <C>v</C> right after a trade, so the new card includes it. The full HTTP contract is on the <A href="/docs/api#card">API page</A>.
      </P>
      <P>
        The card page sets Open Graph and X metadata with the card as a large image. Those URLs are absolute only if the deployment knows its own origin: set <C>NEXT_PUBLIC_SITE_URL</C>, or the app falls back to <C>https://$VERCEL_URL</C> and then <C>http://localhost:3000</C> (<C>app/src/app/layout.tsx</C>).
      </P>

      <Callout label="Caveats">
        <UL>
          <li>Open and awaiting cards are marked at the pool price, which can differ from what a sale would fetch. The card window says so.</li>
          <li>On devnet the post text ends with “(devnet, test funds)” and the card page shows a warning that the funds are test tokens.</li>
          <li>A wallet with no trades on the pair gets a 404.</li>
        </UL>
      </Callout>
    </DocArticle>
  );
}
