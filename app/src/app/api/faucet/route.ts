import { NextRequest, NextResponse } from "next/server";
import { ensureSeeded, mintFaucetUsdc } from "../../../lib/solana-server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => ({}));
    const amountUsdc = Math.min(25_000, Math.max(100, Number(body.amountUsdc || 5000)));
    const targetAddress =
      typeof body.targetAddress === "string" && body.targetAddress.trim()
        ? body.targetAddress.trim()
        : undefined;
    const res = await mintFaucetUsdc(amountUsdc, targetAddress);
    return NextResponse.json({ ok: true, ...res });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Faucet failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
