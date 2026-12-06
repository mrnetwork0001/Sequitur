import type { Metadata } from "next";
import { DocsShell } from "../../components/docs/DocsShell";

export const metadata: Metadata = {
  title: { template: "%s · Sequitur Docs", default: "Sequitur Docs" },
  description: "How Sequitur works: conditional markets on the PREDICT pm-AMM, the escrow refund, the bots, the API and how to run it.",
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsShell>{children}</DocsShell>;
}
