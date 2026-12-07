// Builds Solflare deeplinks for the Telegram Mini App (see lib/tg/relay).
//   POST { op: "connect", bot }                                   -> { url, rid }
//   POST { op: "sign", bot, rid, spk, session, tx (base64) }      -> { url }
import { NextResponse } from "next/server";
import { cleanBot, connectLink, relayAvailable, signLink } from "../../../../lib/tg/relay";

export const dynamic = "force-dynamic";

function origin(req: Request) {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, "");
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export async function POST(req: Request) {
  if (!relayAvailable()) {
    return NextResponse.json({ error: "Telegram signing is not set up on this server" }, { status: 503 });
  }
  try {
    const b = await req.json();
    const bot = cleanBot(b.bot);
    if (b.op === "connect") return NextResponse.json(connectLink(origin(req), bot));
    if (b.op === "sign") {
      const tx = Buffer.from(String(b.tx ?? ""), "base64");
      if (tx.length < 64 || tx.length > 1232) throw new Error("Bad transaction");
      if (typeof b.session !== "string" || typeof b.spk !== "string") throw new Error("Not connected");
      const url = signLink(origin(req), bot, { rid: b.rid, solflarePublicKey: b.spk, session: b.session, transaction: tx });
      return NextResponse.json({ url });
    }
    throw new Error("Unknown op");
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Bad request" }, { status: 400 });
  }
}
