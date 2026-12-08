"use client";

// Live rounds in the UI: the landing card and ticker, and the in-app banner.
// A round is a short Pyth-settled pair the resolver bot keeps open, so a new
// visitor can place a trade and see it settle within minutes.

import Link from "next/link";
import type { ReactNode } from "react";
import { conditionHolds, type FeedSymbol } from "../lib/bots";
import { pct } from "../lib/format";
import { clockTime, countdown, shortCondition, type Round, type RoundCondition, type RoundsPayload } from "../lib/rounds";
import { ChevronMark } from "./glyphs";
import { cx } from "./ui";

/** Opens the round and, off mainnet, connects a test wallet with test USDC if none is connected. */
export const tryHref = (pairId: number) => `/markets/${pairId}?try=1`;

const fmtPrice = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: v >= 1000 ? 0 : 2, maximumFractionDigits: v >= 1000 ? 0 : 3 })}`;

const ago = (s: number) => (s < 90 ? `${Math.max(0, s)}s ago` : s < 5400 ? `${Math.round(s / 60)}m ago` : `${Math.round(s / 3600)}h ago`);

function priceOf(prices: RoundsPayload["prices"], feed: FeedSymbol) {
  return prices[feed] ?? null;
}

function CondRow({ tag, c, prices, now, tone }: { tag: string; c: RoundCondition; prices: RoundsPayload["prices"]; now: number; tone: "a" | "b" }) {
  const p = priceOf(prices, c.feed);
  const holds = p ? conditionHolds(c, p.price) : null;
  return (
    <div className="grid grid-cols-[38px_minmax(0,1fr)_auto] items-baseline gap-x-2">
      <span className={cx("font-mono text-[10px] tracking-[0.14em]", tone === "a" ? "text-world-a" : "text-faint")}>{tag}</span>
      <span className={cx("truncate text-[14.5px]", tone === "a" ? "text-fg" : "text-muted")}>{shortCondition(c)}</span>
      {p && (
        <span className="text-right font-mono text-[11px] tabular-nums">
          <span className="text-muted">{fmtPrice(p.price)}</span>{" "}
          <span className={holds ? "text-yes" : "text-no"}>{holds ? "YES" : "NO"}</span>
        </span>
      )}
      {p && (
        <span className="col-start-2 col-end-4 truncate font-mono text-[10px] tracking-[0.06em] text-faint">
          Pyth · {ago(now - p.publishTime)} · {holds ? "YES" : "NO"} if it ended now
        </span>
      )}
    </div>
  );
}

function ResultTag({ r }: { r: Round }) {
  const side = (w: number) => (w === 1 ? "YES" : w === 2 ? "NO" : "…");
  return (
    <span className="whitespace-nowrap font-mono text-[10px] tracking-[0.08em] text-faint">
      #{r.pairId} <span className={r.aWon === 1 ? "text-world-a" : r.aWon === 2 ? "text-world-n" : ""}>A {side(r.aWon)}</span>
      {" · "}
      <span className={r.bWon === 1 ? "text-yes" : r.bWon === 2 ? "text-no" : ""}>B {side(r.bWon)}</span>
    </span>
  );
}

/** The landing card: countdown, both conditions against the live Pyth price, odds, one-tap try. */
export function LiveRoundCard({ data, now, className }: { data: RoundsPayload | null; now: number | null; className?: string }) {
  if (!data?.enabled || now === null) return null;
  const r = data.live;
  const total = r ? Math.max(1, r.endA - r.startTs) : 1;
  const left = r ? Math.max(0, r.endA - now) : 0;
  const settleMin = r ? Math.max(1, Math.round((r.endB - now) / 60)) : 0;
  return (
    <div className={cx("plate relative border border-line-strong bg-sheet/95 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.55)] backdrop-blur-sm", className)}>
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="kicker flex items-center gap-2 text-fg">
          <span className={cx("inline-block h-1.5 w-1.5", r ? "blink bg-yes" : "bg-line-strong")} />
          {r ? `Live round #${r.pairId}` : "Live rounds"}
        </span>
        <span className="kicker">Settles from Pyth</span>
      </div>

      {r ? (
        <>
          <div className="flex items-end justify-between gap-4 px-4 pt-4">
            <div>
              <div className="text-[48px] font-light leading-none tracking-[-0.04em] tabular-nums">{countdown(left)}</div>
              <div className="mt-1.5 text-[11.5px] text-faint">left to trade · A closes {clockTime(r.endA)}</div>
            </div>
            <div className="pb-1 text-right">
              <div className="kicker">Result in</div>
              <div className="mt-1 font-mono text-[13px] text-fg">~{settleMin} min</div>
            </div>
          </div>
          <div className="mx-4 mt-3 h-[2px] bg-line-strong" aria-hidden>
            <div className="h-full bg-world-a transition-[width] duration-1000 ease-linear" style={{ width: `${(100 * (total - left)) / total}%` }} />
          </div>

          <div className="space-y-2.5 px-4 py-3.5">
            <CondRow tag="IF" c={r.a} prices={data.prices} now={now} tone="a" />
            <CondRow tag="THEN" c={r.b} prices={data.prices} now={now} tone="b" />
          </div>

          <div className="grid grid-cols-3 border-t border-line">
            {(
              [
                ["P(A)", r.pA, "text-fg"],
                ["B if A", r.pBA, "text-world-a"],
                ["B if not A", r.pBNA, "text-world-n"],
              ] as const
            ).map(([k, v, c], i) => (
              <div key={k} className={cx("px-4 py-2.5", i < 2 && "border-r border-line")}>
                <div className="kicker">{k}</div>
                <div className={cx("mt-1 text-[18px] font-light tabular-nums", c)}>{pct(v)}</div>
              </div>
            ))}
          </div>

          <div className="border-t border-line p-4">
            <Link
              href={tryHref(r.pairId)}
              className="group flex h-11 w-full items-center justify-between bg-paper px-4 text-[14px] font-medium text-ink transition-opacity hover:opacity-90"
            >
              Try this round, free
              <ChevronMark className="transition-transform group-hover:translate-x-0.5" />
            </Link>
            <p className="mt-2 text-[11.5px] leading-snug text-faint">
              One tap gives you a test wallet and test USDC. No install, no sign-up, nothing real at stake.
            </p>
          </div>
        </>
      ) : (
        <div className="px-4 py-6">
          <div className="text-[15px] text-fg">The next round is opening.</div>
          <p className="mt-1 text-[12.5px] text-muted">A new round opens when the last one is about to close. This card updates by itself.</p>
        </div>
      )}

      {data.recent.length > 0 && (
        <div className="flex items-center gap-3 overflow-hidden border-t border-line px-4 py-2">
          <span className="kicker shrink-0">Last</span>
          <span className="flex min-w-0 gap-3 overflow-hidden">
            {data.recent.slice(0, 2).map((x) => (
              <ResultTag key={x.pairId} r={x} />
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

/** One line at the top of the landing page. */
export function LiveTicker({ data, now }: { data: RoundsPayload | null; now: number | null }) {
  const r = data?.live;
  if (!r || now === null) return null;
  return (
    <Link
      href={tryHref(r.pairId)}
      className="group flex h-9 items-center gap-3 border border-line bg-sheet/80 px-3 font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted backdrop-blur-sm transition-colors hover:border-line-strong hover:text-fg"
    >
      <span className="blink inline-block h-1.5 w-1.5 shrink-0 bg-yes" />
      <span className="shrink-0 text-fg">Live round</span>
      <span className="min-w-0 truncate normal-case tracking-[0.02em] max-sm:hidden">
        If {shortCondition(r.a)}, then {shortCondition(r.b)}
      </span>
      <span className="ml-auto shrink-0 tabular-nums text-fg">{countdown(r.endA - now)}</span>
      <span className="flex shrink-0 items-center gap-1 text-world-a">
        Try free <ChevronMark />
      </span>
    </Link>
  );
}

/** In-app strip above the markets list and on Today. */
export function LiveRoundBanner({ data, now, connected, className, children }: { data: RoundsPayload | null; now: number | null; connected: boolean; className?: string; children?: ReactNode }) {
  const r = data?.live;
  if (!r || now === null) return null;
  return (
    <Link
      href={connected ? `/markets/${r.pairId}` : tryHref(r.pairId)}
      data-tour="live-round"
      className={cx(
        "press group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border border-line-strong bg-sheet px-4 py-3 transition-colors hover:border-muted",
        className
      )}
    >
      <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-fg">
        <span className="blink inline-block h-1.5 w-1.5 bg-yes" /> Live #{r.pairId}
      </span>
      <span className="min-w-0 truncate text-[13.5px] text-muted">
        <span className="text-world-a">If</span> <span className="text-fg">{shortCondition(r.a)}</span>, then {shortCondition(r.b)}
      </span>
      <span className="row-span-2 flex items-center gap-3 self-center">
        <span className="text-right">
          <span className="block text-[20px] font-light leading-none tabular-nums">{countdown(r.endA - now)}</span>
          <span className="block font-mono text-[9.5px] uppercase tracking-[0.12em] text-faint">to trade</span>
        </span>
        <ChevronMark className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg" />
      </span>
      <span className="col-start-2 text-[11.5px] text-faint">
        Settles from Pyth about {Math.max(1, Math.round((r.endB - now) / 60))} min from now · {connected ? "trade it now" : "try it with a free test wallet"}
        {children}
      </span>
    </Link>
  );
}
