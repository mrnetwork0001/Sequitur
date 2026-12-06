import type { Metadata } from "next";
import { MarketDetail } from "../../../../components/MarketDetail";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: /^\d+$/.test(id) ? `Pair #${id} · Sequitur` : "Market · Sequitur" };
}

export default async function MarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MarketDetail pairId={Number(id)} />;
}
