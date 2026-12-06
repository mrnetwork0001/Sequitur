import type { Metadata } from "next";
import { MoreView } from "../../../components/mobile/MoreView";

export const metadata: Metadata = { title: "More · Sequitur" };

export default function MorePage() {
  return <MoreView />;
}
