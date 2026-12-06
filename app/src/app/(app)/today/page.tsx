import type { Metadata } from "next";
import { TodayView } from "../../../components/mobile/TodayView";

export const metadata: Metadata = { title: "Today · Sequitur" };

export default function TodayPage() {
  return <TodayView />;
}
