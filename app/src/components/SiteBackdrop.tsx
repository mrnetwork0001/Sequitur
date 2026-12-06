"use client";

// The hero's drafting field behind every page: grid ticks that warm up under
// the pointer, and stakes that fork into two worlds and resolve. One fixed,
// viewport-sized canvas; page content sits above it at z-[1].

import { useEffect, useState } from "react";
import { ForkField, type ForkMark } from "./ForkField";

export function SiteBackdrop({
  marks,
  quiet,
  minX = 0,
  dimAfter,
  narrowThreads,
}: {
  marks?: ForkMark[];
  /** App and docs: fewer threads, a little softer. */
  quiet?: boolean;
  minX?: number;
  /** Soften the field once the page has scrolled this far (px), so threads don't fight body text. */
  dimAfter?: number;
  /** Threads on phones (default 2; 0 keeps only the grid). */
  narrowThreads?: number;
}) {
  const [dim, setDim] = useState(false);
  useEffect(() => {
    if (dimAfter === undefined) return;
    const on = () => setDim(window.scrollY > dimAfter);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [dimAfter]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
      <ForkField
        marks={marks}
        maxThreads={quiet ? 3 : 4}
        minX={minX}
        narrowThreads={narrowThreads}
        // Faint: the forks are atmosphere, never louder than the text over them.
        threadOpacity={dim || quiet ? 0.3 : 0.5}
        className="h-full w-full"
      />
    </div>
  );
}
