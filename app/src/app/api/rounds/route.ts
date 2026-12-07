// Live rounds for the landing page and the app (see lib/rounds-feed).
import { NextResponse } from "next/server";
import { loadRounds } from "../../../lib/rounds-feed";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await loadRounds(), { headers: { "cache-control": "public, max-age=3" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
