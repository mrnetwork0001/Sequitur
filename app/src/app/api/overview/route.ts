import { NextRequest, NextResponse } from "next/server";
import { getClusterOverview } from "../../../lib/solana-server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get("wallet") || undefined;
  const overview = await getClusterOverview(true, wallet);
  return NextResponse.json(overview);
}
