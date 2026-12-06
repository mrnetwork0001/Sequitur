// Public page for one trade card. Its preview image (Open Graph / X) is the card itself.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "../../../../components/Logo";
import { ShareActions } from "../../../../components/ShareCard";
import { ThemeToggle } from "../../../../components/ThemeToggle";
import { ButtonLink } from "../../../../components/ui";
import { cardImagePath, cardText, KIND_COPY, loadCardCached, parseCardParams, signedMoney, type CardData } from "../../../../lib/card";

type Params = Promise<{ wallet: string; pair: string }>;

async function load(params: Params): Promise<CardData | null> {
  const raw = await params;
  const parsed = parseCardParams(raw.wallet, raw.pair);
  if (!parsed) return null;
  return loadCardCached(parsed.wallet, parsed.pairId).catch(() => null);
}

function headline(c: CardData) {
  return c.kind === "refunded" ? "Stake returned in full" : `${signedMoney(c.pnl)} on pair #${c.pairId}`;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const c = await load(params);
  if (!c) return { title: "Sequitur · Trade card" };
  const title = `${headline(c)} · Sequitur`;
  const image = { url: cardImagePath(c.wallet, c.pairId), width: 1200, height: 630, alt: cardText(c) };
  return {
    title,
    description: cardText(c),
    openGraph: { title, description: cardText(c), images: [image] },
    twitter: { card: "summary_large_image", title, description: cardText(c), images: [image.url] },
  };
}

export default async function CardPage({ params }: { params: Params }) {
  const c = await load(params);
  if (!c) notFound();
  const tone = c.kind === "refunded" ? "text-world-n" : c.pnl >= 0 ? "text-yes" : "text-no";

  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="mx-auto flex max-w-[1080px] items-center justify-between px-6 py-5">
        <Logo />
        <ThemeToggle />
      </header>
      <main className="mx-auto max-w-[1080px] px-6 pb-20 pt-6">
        <div className="kicker">Trade card · pair #{c.pairId}</div>
        <h1 className="display mt-3 text-[40px] leading-[1.05]">
          <span className={tone}>{c.kind === "refunded" ? "Stake returned" : signedMoney(c.pnl)}</span>{" "}
          <span className="serif-i text-world-a">{KIND_COPY[c.kind].tail}</span>
        </h1>

        <div className="mt-8 border border-line bg-panel p-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG */}
          <img src={cardImagePath(c.wallet, c.pairId)} alt={cardText(c)} width={1200} height={630} className="only-dark block h-auto w-full" />
          {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG */}
          <img src={cardImagePath(c.wallet, c.pairId, { theme: "light" })} alt={cardText(c)} width={1200} height={630} className="only-light block h-auto w-full" />
        </div>

        <ShareActions wallet={c.wallet} pairId={c.pairId} card={c} className="mt-5" />

        <div className="mt-12 grid gap-8 border-t border-line pt-8 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="max-w-[560px] space-y-3 text-[14px] leading-relaxed text-muted">
            <p>
              Every figure on this card is read from Solana: the wallet’s own transactions for what went in and came out, its token
              balances for what it still holds, and the pool prices for what that is worth.
              {c.kind === "open" && " The position is still open, so it is marked at the current pool price and will move until it settles."}
              {c.kind === "awaiting" && " Trading has ended and the market is waiting to settle, so the figure is marked at the last pool price until the result is in."}
            </p>
            <p>
              Sequitur markets are conditional: you trade B in the world where A happens. If A doesn’t happen, the escrow returns the stake in full.
            </p>
            {c.cluster !== "mainnet" && <p className="text-warn">This card is from {c.cluster}. The funds are test tokens with no value.</p>}
          </div>
          <div className="flex flex-col gap-2">
            <ButtonLink href={`/markets/${c.pairId}`} variant="primary">Open pair #{c.pairId}</ButtonLink>
            <ButtonLink href="/markets">Browse markets</ButtonLink>
            <Link href="/" className="u-link mt-2 text-[12.5px] text-muted">How conditional markets work</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
