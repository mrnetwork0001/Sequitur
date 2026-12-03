import { NextRequest, NextResponse } from "next/server";
import {
  ensureSeeded,
  formatSolanaError,
  resolveSandboxPair,
  runLiveSettlementDemo,
  setupWalletSandbox,
} from "../../../lib/solana-server";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json().catch(() => ({}));
    const scenario = body.scenario === "win_both" ? "win_both" : "auto_refund";

    // Wallet-driven flow: the connected wallet signs the trade and the claim.
    if (body.action === "setup") {
      if (typeof body.wallet !== "string" || !body.wallet) {
        return NextResponse.json({ error: "wallet is required" }, { status: 400 });
      }
      return NextResponse.json({ ok: true, ...(await setupWalletSandbox(body.wallet)) });
    }
    if (body.action === "resolve") {
      const pairId = Number(body.pairId);
      if (!Number.isFinite(pairId) || pairId <= 0) {
        return NextResponse.json({ error: "Invalid pairId" }, { status: 400 });
      }
      return NextResponse.json({ ok: true, ...(await resolveSandboxPair(pairId, scenario)) });
    }

    // Server demo-wallet flow (no wallet connected): runs every step itself.
    const result = await runLiveSettlementDemo(scenario);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = formatSolanaError(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
