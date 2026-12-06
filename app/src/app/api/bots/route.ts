// Public addresses of the keeper and resolver bots, so the app can read their
// on-chain log. From NEXT_PUBLIC_* env when set, else from the keys folder.
import { NextResponse } from "next/server";
import { BOT_ENV } from "../../../lib/bots";
import { loadServerKey } from "../../../lib/server-keys";

export const dynamic = "force-dynamic";

export async function GET() {
  const keeper = BOT_ENV.keeper ?? loadServerKey("keeper")?.publicKey ?? null;
  const resolver = BOT_ENV.resolver ?? loadServerKey("resolver")?.publicKey ?? null;
  return NextResponse.json({ keeper: keeper?.toBase58() ?? null, resolver: resolver?.toBase58() ?? null });
}
