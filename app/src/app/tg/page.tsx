import type { Metadata } from "next";
import { TgEntry } from "../../components/tg/TgEntry";

export const metadata: Metadata = { title: "Sequitur", robots: { index: false } };

export default function TelegramEntry() {
  return <TgEntry />;
}
