import { NextRequest, NextResponse } from "next/server";
import {
  executeConditionalTrade,
  formatSolanaError,
} from "../../../lib/solana-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const pairId = Number(body.pairId);
    const mode = body.mode === "parlay" ? "parlay" : "if_then";
    const amountUsdc = Number(body.amountUsdc);
    const conditionYes = Boolean(body.conditionYes);
    const targetBYes = Boolean(body.targetBYes);
    const minSharesOut = Number(body.minSharesOut) || 0;

    if (!Number.isFinite(pairId) || pairId <= 0) {
      return NextResponse.json({ error: "Invalid pairId" }, { status: 400 });
    }
    if (!Number.isFinite(amountUsdc) || amountUsdc <= 0 || amountUsdc > 10_000) {
      return NextResponse.json(
        { error: "Amount must be between $1 and $10,000 USDC" },
        { status: 400 }
      );
    }

    const result = await executeConditionalTrade({
      pairId,
      mode,
      amountUsdc,
      conditionYes,
      targetBYes,
      minSharesOut,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = formatSolanaError(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
