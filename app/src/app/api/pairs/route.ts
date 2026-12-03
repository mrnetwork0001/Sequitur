import { NextRequest, NextResponse } from "next/server";
import {
  createFullConditionalPair,
  ensureSeeded,
  formatSolanaError,
} from "../../../lib/solana-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const eventATitle = String(body.eventATitle || "").trim();
    const eventBTitle = String(body.eventBTitle || "").trim();
    const category = String(body.category || "Macro").trim();
    const pABps = Math.min(9000, Math.max(1000, Math.round(Number(body.pAPct || 50) * 100)));
    const pBGivenABps = Math.min(
      9000,
      Math.max(1000, Math.round(Number(body.pBGivenAPct || 70) * 100))
    );
    const pBGivenNotABps = Math.min(
      9000,
      Math.max(1000, Math.round(Number(body.pBGivenNotAPct || 30) * 100))
    );
    const pBBps =
      body.pBPct !== undefined && body.pBPct !== null && body.pBPct !== ""
        ? Math.min(9000, Math.max(1000, Math.round(Number(body.pBPct) * 100)))
        : null;
    const liquidityUsdc = Math.min(20000, Math.max(200, Number(body.liquidityUsdc || 1500)));
    const expirySeconds = Math.max(15, Number(body.expirySeconds || 7 * 86400));

    if (!eventATitle || !eventBTitle) {
      return NextResponse.json(
        { error: "Both Event A and Target B descriptions are required" },
        { status: 400 }
      );
    }

    const res = await createFullConditionalPair({
      eventATitle,
      eventBTitle,
      category,
      pABps,
      pBGivenABps,
      pBGivenNotABps,
      pBBps,
      liquidityUsdc,
      expirySeconds,
      isDynamic: Boolean(body.isDynamic),
    });

    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const message = formatSolanaError(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
