import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import { artSrc } from "../lib/art";
import { THEME_SCRIPT } from "../lib/theme";
import { CLUSTER } from "../lib/config";
import { MainnetBar, MainnetWarning } from "../components/NetworkSwitch";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"], style: ["italic"], weight: ["400"] });

const OG = artSrc("sequitur-og");
const SITE = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Sequitur · Conditional markets on PREDICT",
  openGraph: {
    title: "Sequitur · Conditional markets on PREDICT",
    description: "Trade B in the world where A happens. If A doesn't happen, your stake comes back in full.",
    ...(OG ? { images: [{ url: OG, width: 1200, height: 630 }] } : {}),
  },
  twitter: { card: OG ? "summary_large_image" : "summary", ...(OG ? { images: [OG] } : {}) },
  description:
    "Trade B in the world where A happens. If A doesn't happen, your stake comes back in full. Conditional markets on the PREDICT pm-AMM, Solana.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} h-full`}
      style={CLUSTER === "mainnet" ? ({ "--net-bar": "28px" } as React.CSSProperties) : undefined}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full pt-[var(--net-bar,0px)] font-sans">
        <MainnetBar />
        {children}
        <MainnetWarning />
      </body>
    </html>
  );
}
