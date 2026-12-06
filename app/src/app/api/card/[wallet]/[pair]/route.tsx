// PNG share card for a wallet's result on one pair. Data comes from the chain, never the URL.
import { ImageResponse } from "next/og";
import { loadCardCached, parseCardParams } from "../../../../../lib/card";
import { CARD_H, CARD_W, cardFonts, renderCardElement } from "../../../../../lib/card-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ wallet: string; pair: string }> }) {
  const raw = await params;
  const parsed = parseCardParams(raw.wallet, raw.pair.replace(/\.png$/, ""));
  if (!parsed) return new Response("Bad card address", { status: 400 });
  const url = new URL(request.url);
  const theme = url.searchParams.get("theme") === "light" ? "light" : "dark";
  try {
    const card = await loadCardCached(parsed.wallet, parsed.pairId, url.searchParams.get("v") ?? "");
    if (url.searchParams.get("format") === "json") {
      return Response.json(card, { status: card ? 200 : 404, headers: { "Cache-Control": "public, max-age=15, s-maxage=30" } });
    }
    if (!card) return new Response("No trades by this wallet on this pair", { status: 404 });
    const [element, fonts] = await Promise.all([renderCardElement(card, theme), cardFonts()]);
    return new ImageResponse(element, {
      width: CARD_W,
      height: CARD_H,
      fonts,
      headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (e) {
    console.error("card", e);
    return new Response("Could not build the card", { status: 502 });
  }
}
