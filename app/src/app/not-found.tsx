import type { Metadata } from "next";
import Link from "next/link";
import { ForkGlyph } from "../components/Logo";

export const metadata: Metadata = { title: "Not found · Sequitur" };

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg px-6 text-center text-fg">
      <Link href="/" className="flex items-center gap-2 text-[15px] font-medium tracking-[-0.02em]">
        <ForkGlyph />
        <span>Sequitur</span>
      </Link>
      <div className="mt-12 font-mono text-[10.5px] uppercase tracking-[0.2em] text-faint">404 · No such page</div>
      <h1 className="display mt-5 text-[clamp(2.4rem,6vw,4rem)] leading-none">
        This branch <span className="serif-i text-world-a">doesn’t exist.</span>
      </h1>
      <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted">
        The address may be mistyped, or the page has moved. Nothing was lost: your positions are where you left them.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <Link href="/markets" className="inline-flex h-11 items-center bg-paper px-5 text-[14px] font-medium text-ink transition-opacity hover:opacity-90">
          Browse markets
        </Link>
        <Link href="/" className="inline-flex h-11 items-center border border-line-strong px-5 text-[14px] text-fg transition-colors hover:border-muted">
          Home
        </Link>
        <Link href="/docs" className="inline-flex h-11 items-center border border-line-strong px-5 text-[14px] text-fg transition-colors hover:border-muted">
          Docs
        </Link>
      </div>
    </main>
  );
}
