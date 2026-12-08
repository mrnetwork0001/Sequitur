"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CLUSTER, PREDICT_PROGRAM_ID, SEQUITUR_PROGRAM_ID, USDC_MINT, explorerAddress } from "../lib/config";
import { duration, pct, pp, shortAddr, timeAgo, usd } from "../lib/format";
import { secondsToClose, type PairView } from "../lib/pairs";
import { type ForkMark } from "./ForkField";
import { SiteBackdrop } from "./SiteBackdrop";
import { ForkGlyph, Logo } from "./Logo";
import { Kicker, Reveal, Words } from "./Reveal";
import { WorldMosaic } from "./WorldMosaic";
import { BUILT_ON } from "./landing/BrandMarks";
import { BOT_ENV } from "../lib/bots";
import { useBotLog } from "../hooks/useBotLog";
import { HeroPlate } from "./landing/HeroPlate";
import { EXAMPLE_WORLDS, PayoffLab, WorldsLab, worldsOf, type Worlds } from "./landing/Labs";
import { MechanismFigure } from "./landing/MechanismFigure";
import { useLivePairs } from "./landing/useLivePairs";
import { useRounds } from "../hooks/useRounds";
import { LiveRoundCard, LiveTicker, tryHref } from "./LiveRound";
import { AutopilotSection } from "./landing/AutopilotSection";
import { AgentsPill, AgentsSection } from "./landing/AgentsSection";
import { Art } from "./Art";
import type { ArtName } from "../lib/art";
import { ThemeToggle } from "./ThemeToggle";
import { cx } from "./ui";
import { HEADER_SECTIONS } from "./site-nav";

const CLUSTER_NAME = { localnet: "Localnet", devnet: "Devnet", mainnet: "Mainnet" }[CLUSTER];


const wrap = "wrap";

/* ------------------------------------------------------------------ chrome */

function PaperLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cx(
        "group inline-flex h-11 items-center gap-2 bg-paper px-5 text-[14px] font-medium text-ink transition-colors hover:opacity-90",
        className
      )}
    >
      {children}
    </Link>
  );
}

function LineLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cx("inline-flex h-11 items-center gap-2 border border-line-strong px-5 text-[14px] text-fg transition-colors hover:border-muted", className)}
    >
      {children}
    </Link>
  );
}

const SECTIONS = [
  ["#agents", "AI agents"],
  ["#mechanism", "Mechanism"],
  ["#worlds", "Two worlds"],
  ["#payoffs", "Payoffs"],
  ["#markets", "Live pairs"],
  ["#autopilot", "Autopilot"],
  ["#escrow", "Escrow"],
  ["#faq", "FAQ"],
] as const;

const noopSub = () => () => {};

/** Phone menu: a left drawer with the section links and the app CTA pinned at the bottom. */
function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const mounted = useSyncExternalStore(noopSub, () => true, () => false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!mounted) return null;
  // Portalled: the header's backdrop blur would otherwise trap a fixed drawer inside it.
  return createPortal(
    <div className="lg:hidden">
      <button
        type="button"
        aria-label="Close menu"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        className={cx("fixed inset-0 z-[60] bg-bg/70 backdrop-blur-[3px] transition-opacity duration-200", open ? "opacity-100" : "pointer-events-none opacity-0")}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        aria-hidden={!open}
        className={cx(
          "safe-bottom fixed inset-y-0 left-0 z-[61] flex h-[100dvh] w-[min(88vw,320px)] flex-col border-r border-line-strong bg-panel transition-transform duration-[250ms] ease-[cubic-bezier(.2,.7,.2,1)]",
          open ? "translate-x-0 shadow-[20px_0_60px_rgb(0_0_0/0.45)]" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <Logo />
          <button type="button" onClick={onClose} className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint hover:text-fg">
            Close
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          {SECTIONS.map(([h, l], i) => (
            <a key={h} href={h} onClick={onClose} tabIndex={open ? 0 : -1} className="press flex min-h-[48px] items-center gap-4 px-3 text-[15px] text-fg">
              <span className="w-5 font-mono text-[10.5px] text-faint">{String(i + 1).padStart(2, "0")}</span>
              {l}
            </a>
          ))}
          <Link href="/docs" onClick={onClose} tabIndex={open ? 0 : -1} className="press flex min-h-[48px] items-center gap-4 px-3 text-[15px] text-fg">
            <span className="w-5 font-mono text-[10.5px] text-faint">{String(SECTIONS.length + 1).padStart(2, "0")}</span>
            Docs
          </Link>
          <Link href="/markets" onClick={onClose} tabIndex={open ? 0 : -1} className="press flex min-h-[48px] items-center gap-4 px-3 text-[15px] text-fg">
            <span className="w-5 font-mono text-[10.5px] text-faint">{String(SECTIONS.length + 2).padStart(2, "0")}</span>
            Markets
          </Link>
        </nav>
        <div className="flex items-center gap-2 border-t border-line p-4">
          <Link href="/app" onClick={onClose} tabIndex={open ? 0 : -1} className="press inline-flex h-12 flex-1 items-center justify-center bg-paper text-[14px] font-medium text-ink">
            Open the app
          </Link>
          <ThemeToggle className="h-12 w-12" />
        </div>
      </div>
    </div>,
    document.body
  );
}

function Burger({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-label={open ? "Close menu" : "Open menu"}
      className="ml-auto inline-flex h-9 w-9 flex-col items-center justify-center gap-[4.5px] border border-line-strong text-fg lg:hidden"
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cx(
            "h-px w-4 bg-current transition-[transform,opacity] duration-200",
            open && i === 0 && "translate-y-[5.5px] rotate-45",
            open && i === 1 && "opacity-0",
            open && i === 2 && "-translate-y-[5.5px] -rotate-45"
          )}
        />
      ))}
    </button>
  );
}

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header
      className={cx(
        "fixed inset-x-0 top-[var(--net-bar,0px)] z-50 border-b transition-colors duration-300",
        scrolled ? "border-line bg-bg/85 backdrop-blur-md" : "border-transparent"
      )}
    >
      <div className="wrap-head flex h-16 items-center gap-7">
        <Logo />
        <nav className="ml-auto hidden items-center gap-8 text-[13px] text-muted lg:flex">
          {HEADER_SECTIONS.map(([h, l]) => (
            <a key={h} href={h} className="u-link hover:text-fg">
              {l}
            </a>
          ))}
          <Link href="/docs" className="u-link hover:text-fg">
            Docs
          </Link>
          <Link href="/markets" className="u-link text-fg">
            Markets
          </Link>
        </nav>
        <ThemeToggle className="max-lg:ml-auto max-lg:hidden" />
        <Burger open={menu} onClick={() => setMenu((m) => !m)} />
      </div>
      <MobileMenu open={menu} onClose={closeMenu} />
    </header>
  );
}

function SectionHead({ id, no, kicker, title, accent, lead, children }: {
  id: string;
  no: string;
  kicker: string;
  title: string;
  accent?: string;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  const words = title.split(" ").length;
  return (
    <Reveal className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end" id={`${id}-head`}>
      <div>
        <Kicker no={no}>{kicker}</Kicker>
        <h2 className="display mt-6 text-[clamp(2.2rem,4.6vw,4rem)]">
          <Words text={title} />
          {accent && (
            <>
              {" "}
              <span className="rw">
                <span className="serif-i text-world-a" style={{ "--w": words } as CSSProperties}>
                  {accent}
                </span>
              </span>
            </>
          )}
        </h2>
      </div>
      {(lead || children) && (
        <div className="rv text-[15px] leading-relaxed text-muted" style={{ "--d": 3 } as CSSProperties}>
          {lead}
          {children}
        </div>
      )}
    </Reveal>
  );
}

/* ------------------------------------------------------------------ hero */

function Hero({ live, rounds }: { live: ReturnType<typeof useLivePairs>; rounds: ReturnType<typeof useRounds> }) {
  const round = rounds.data?.live ?? null;

  return (
    <section className="relative isolate overflow-hidden pt-16">
      <div className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-[62%] bg-gradient-to-r from-bg via-bg/80 to-transparent max-lg:w-full max-lg:via-bg/70" />
      <div className={cx(wrap, "grid grid-cols-[minmax(0,1fr)] gap-14 pb-20 pt-2 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center lg:pb-28 lg:pt-4")}>
        <Reveal className="in">
          <div className="mb-8 max-w-[34rem] empty:hidden">
            <LiveTicker data={rounds.data} now={rounds.now} />
          </div>
          <div className="rv-kicker kicker in">
            <span>Conditional markets · Solana · on the PREDICT pm-AMM</span>
            <i aria-hidden />
          </div>
          <h1 className="display mt-8 text-[clamp(3rem,7vw,6.4rem)]">
            <span className="block">
              <Words text="If" />{" "}
              <span className="rw">
                <span className="text-world-a" style={{ "--w": 1 } as CSSProperties}>A,</span>
              </span>{" "}
              <Words text="then B." start={2} />
            </span>
            <span className="block text-muted">
              <Words text="Trade" start={4} />{" "}
              <span className="rw">
                <span className="serif-i text-fg" style={{ "--w": 5 } as CSSProperties}>what follows.</span>
              </span>
            </span>
          </h1>
          <p className="rv mt-8 max-w-[34rem] text-[17px] leading-relaxed text-muted" style={{ "--d": 4 } as CSSProperties}>
            Sequitur prices one event in two worlds: the one where A happens and the one where it doesn’t. Pick a world and a side.
            If your world never arrives, your stake comes back in full, from an on-chain escrow. A keeper bot nudges pairs back
            toward consistent prices, and a resolver bot settles price conditions from Pyth.
          </p>
          <div className="rv mt-10 flex flex-wrap gap-3" style={{ "--d": 6 } as CSSProperties}>
            {round ? (
              <>
                <PaperLink href={`${tryHref(round.pairId)}&tour=1`}>Try a live round, free</PaperLink>
                <LineLink href="/markets">Browse markets</LineLink>
              </>
            ) : (
              <>
                <PaperLink href="/markets">Browse markets</PaperLink>
                <LineLink href="#mechanism">How a trade splits</LineLink>
              </>
            )}
          </div>
          <div className="rv mt-6" style={{ "--d": 7 } as CSSProperties}>
            <AgentsPill />
          </div>
          <div className="rv mt-12 grid max-w-[40rem] grid-cols-2 gap-y-6 border-t border-line pt-6 sm:grid-cols-4" style={{ "--d": 8 } as CSSProperties}>
            {[
              ["100%", "refund if your condition fails"],
              ["1 tx", "split + swap, signed once"],
              ["1.5 pp", "gap at which the keeper steps in"],
              ["Pyth", "settles price conditions at expiry"],
            ].map(([n, l]) => (
              <div key={n}>
                <div className="text-[28px] font-light tracking-[-0.03em]">{n}</div>
                <div className="mt-1 max-w-[10rem] text-[12px] leading-snug text-faint">{l}</div>
              </div>
            ))}
          </div>
        </Reveal>
        <div className="relative">
          {round ? (
            // A round is live: its card in front, the hero figure behind it as a dimmed backdrop (desktop only).
            <div className="relative lg:pl-12 lg:pt-14">
              <div aria-hidden className="pointer-events-none absolute -right-4 -top-4 hidden w-[84%] origin-top-right scale-[0.86] opacity-55 [mask-image:linear-gradient(to_bottom,#000_35%,transparent_80%)] lg:block">
                <HeroPlate view={live.hero} loading={false} />
              </div>
              <LiveRoundCard data={rounds.data} now={rounds.now} className="z-10 lg:max-w-[430px]" />
            </div>
          ) : (
            <HeroPlate view={live.hero} loading={live.views === null && !live.error} />
          )}
        </div>
      </div>
    </section>
  );
}

function LedgerStrip({ live }: { live: ReturnType<typeof useLivePairs> }) {
  const log = useBotLog();
  const lastObs = log.events.find((e) => e.record.k === "obs")?.time ?? null;
  const keeperLive = lastObs !== null && log.updatedAt / 1000 - lastObs < 15 * 60;
  const cells: [string, string, string?][] = [
    ["Pairs open", live.views ? String(live.open.length) : "…", `of ${live.views?.length ?? "…"} on ${CLUSTER}`],
    ["USDC split to date", live.views ? usd(live.escrowed, { compact: true }) : "…", "cumulative, all pairs"],
    ["Branch liquidity", live.views ? usd(live.depth, { compact: true }) : "…", "both worlds, marked to market"],
    [
      "Strongest lift",
      live.strongest ? pp(live.strongest.causality!.lift, 0) : live.views ? "—" : "…",
      live.strongest ? `pair #${live.strongest.pair.pairId}` : "",
    ],
  ];
  return (
    <section className="border-y border-line bg-sheet/60">
      <div className={cx(wrap, "grid grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]")}>
        {cells.map(([k, v, s], i) => (
          <div key={k} className={cx("py-5 pr-4", i > 0 && "lg:border-l lg:border-line lg:pl-6", i % 2 === 1 && "max-lg:border-l max-lg:border-line max-lg:pl-5")}>
            <div className="kicker">{k}</div>
            <div className="mt-1.5 text-[26px] font-light tabular-nums tracking-[-0.02em]">{v}</div>
            <div className="text-[11.5px] text-faint">{s}</div>
          </div>
        ))}
        <div className="col-span-2 flex items-center border-t border-line py-4 font-mono text-[10.5px] tracking-[0.1em] text-faint lg:col-span-1 lg:border-l lg:border-t-0 lg:pl-6">
          {live.error ? (
            <span className="text-no">RPC UNREACHABLE</span>
          ) : (
            <span className="flex flex-col gap-1.5">
              <span className="flex items-center gap-2">
                <span className="blink h-1.5 w-1.5 bg-world-a" /> READ FROM CHAIN · 30S
              </span>
              {log.ready && (log.addresses.keeper || log.addresses.resolver) && (
                <a href="#autopilot" className="flex items-center gap-2 hover:text-fg">
                  <span className={cx("h-1.5 w-1.5", keeperLive ? "bg-yes" : "bg-line-strong")} />
                  {keeperLive ? `KEEPER LIVE · ${timeAgo(lastObs!).toUpperCase()}` : "KEEPER IDLE"}
                </a>
              )}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

function BuiltOn() {
  return (
    <div className={cx(wrap, "flex flex-wrap items-center gap-x-9 gap-y-4 py-7")}>
      <span className="kicker">Built on</span>
      {BUILT_ON.map((b) => (
        <a
          key={b.name}
          href={b.href}
          target="_blank"
          rel="noreferrer"
          className="group flex items-center gap-2.5 text-[14px] text-muted transition-colors hover:text-fg"
        >
          {b.mark("h-[22px] w-[22px] shrink-0 opacity-90 transition-opacity group-hover:opacity-100")}
          <span>{b.name}</span>
        </a>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ 01 gap */

function Gap() {
  const rows = [
    {
      tag: "Invisible link",
      title: "Two markets can’t show a relationship.",
      body: "A market on A and a market on B give you two numbers. Neither tells you whether A moves B, or by how much. The relationship, which is usually what a decision depends on, has no price.",
    },
    {
      tag: "Dead capital",
      title: "Conditional bets usually waste capital.",
      body: "To bet “B, but only if A”, you buy both and hope, or you lock money in a position that loses when the condition fails. Either way you pay for the worlds you didn’t believe in.",
    },
    {
      tag: "No counterfactual",
      title: "Nobody trades the other world.",
      body: "What happens to B if A doesn’t happen is often the question that matters most. Without a market for that world, the answer is guesswork.",
    },
  ];
  return (
    <section id="gap" className="scroll-mt-20 py-28">
      <div className={wrap}>
        <SectionHead
          id="gap"
          no="01"
          kicker="The gap"
          title="Markets price events. Decisions run on"
          accent="consequences."
          lead="A forecast is rarely useful by itself. What you need to know is what follows from it. Prediction markets price each event alone and leave the links between events unpriced."
        />
        <Reveal className="mt-16 grid gap-px border border-line bg-line md:grid-cols-3">
          {rows.map((r, i) => (
            <div key={r.tag} className="rv bg-bg p-7" style={{ "--d": i } as CSSProperties}>
              <div className="flex items-center gap-2">
                <span className="h-[9px] w-[9px] border border-no" aria-hidden />
                <span className="kicker">{r.tag}</span>
              </div>
              <h3 className="mt-6 text-[21px] font-light leading-snug tracking-[-0.02em]">{r.title}</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">{r.body}</p>
            </div>
          ))}
        </Reveal>
        <Reveal className="mt-12 grid gap-6 border-l border-world-a pl-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <p className="rv max-w-3xl text-[22px] font-light leading-snug tracking-[-0.015em] text-fg">
            Sequitur makes the condition part of the market. Every pair prices B in{" "}
            <span className="serif-i text-world-a">both</span> worlds, and the world that doesn’t happen is refunded.
          </p>
          <span className="rv kicker" style={{ "--d": 2 } as CSSProperties}>
            sequitur, lat. “it follows”
          </span>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 02 mechanism */

function Mechanism() {
  return (
    <section id="mechanism" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead
          id="mechanism"
          no="02"
          kicker="The mechanism"
          title="Split the stake, trade one half,"
          accent="keep the other."
          lead={
            <>
              A small escrow program turns USDC into two conditional tokens, one per world. Each world has its own B market on PREDICT,
              using that world’s token as collateral. Sequitur sets no prices and holds no pools: every price comes from PREDICT.
            </>
          }
        />
        <div className="mt-16">
          <MechanismFigure />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 03 worlds */

function WorldsSection({ worlds, setWorlds, presets }: { worlds: Worlds; setWorlds: (w: Worlds) => void; presets: PairView[] }) {
  return (
    <section id="worlds" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead
          id="worlds"
          no="03"
          kicker="Two worlds"
          title="One question, priced on both sides of"
          accent="a condition."
          lead={
            <>
              Three markets fix the picture: P(A), P(B|A) and P(B|¬A). The sheet below splits by P(A), and each world fills to its own
              B price. The shaded area is the implied P(B). The step between the two fills is the{" "}
              <span className="text-fg">lift</span>, the market’s estimate of how much A moves B.
            </>
          }
        />
        <Reveal className="rv mt-16">
          <WorldsLab worlds={worlds} setWorlds={setWorlds} presets={presets} />
        </Reveal>
        <Reveal className="mt-6 grid gap-px border border-line bg-line md:grid-cols-3">
          {[
            ["Lift", "P(B|A) − P(B|¬A), in percentage points. Positive: A makes B more likely. Negative: less likely. Near zero: the worlds agree."],
            ["Implied P(B)", "The conditional prices blended by P(A). It is what B “should” cost given the other three markets."],
            ["Arbitrage check", "A pair can link a standalone B market. When its price drifts from the implied P(B), the gap is shown, and the keeper or any trader can close it."],
          ].map(([k, v], i) => (
            <div key={k} className="rv bg-bg p-6" style={{ "--d": i } as CSSProperties}>
              <div className="text-[15px] text-fg">{k}</div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{v}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 04 payoffs */

function Payoffs({ worlds }: { worlds: Worlds }) {
  return (
    <section id="payoffs" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead
          id="payoffs"
          no="04"
          kicker="Payoffs"
          title="You only lose when your world happens"
          accent="and you’re wrong."
          lead="Pick a world and a side. The tree shows every way the stake can end: one leaf pays, one expires, and one is the refund. Prices come from the section above, so move a slider and come back."
        />
        <Reveal className="rv mt-16">
          <PayoffLab worlds={worlds} />
        </Reveal>
        <Reveal className="mt-6 overflow-x-auto border border-line">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="kicker border-b border-line">
                <th className="px-5 py-3 font-normal">A resolves</th>
                <th className="px-5 py-3 font-normal">B resolves</th>
                <th className="px-5 py-3 font-normal">Trade on “B | A”</th>
                <th className="px-5 py-3 font-normal">Trade on “B | ¬A”</th>
              </tr>
            </thead>
            <tbody className="text-muted">
              {[
                ["YES", "YES", "B-YES shares pay $1 each, in cA_YES → USDC", "cA_YES refund redeems 1:1"],
                ["YES", "NO", "B-NO shares pay; B-YES expire", "cA_YES refund redeems 1:1"],
                ["NO", "YES", "cA_NO refund redeems 1:1", "B-YES shares pay $1 each, in cA_NO → USDC"],
                ["NO", "NO", "cA_NO refund redeems 1:1", "B-NO shares pay; B-YES expire"],
              ].map((r, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td className={cx("px-5 py-3 font-mono text-[12px]", r[0] === "YES" ? "text-world-a" : "text-world-n")}>{r[0]}</td>
                  <td className="px-5 py-3 font-mono text-[12px] text-fg">{r[1]}</td>
                  <td className={cx("px-5 py-3", r[2].includes("refund") && "text-fg")}>{r[2]}</td>
                  <td className={cx("px-5 py-3", r[3].includes("refund") && "text-fg")}>{r[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 05 live */

function LiveCard({ v, i }: { v: PairView; i: number }) {
  const c = v.causality!;
  return (
    <Link
      href={`/markets/${v.pair.pairId}`}
      className="rv group flex flex-col border border-line bg-sheet/70 transition-colors hover:border-line-strong hover:bg-sheet"
      style={{ "--d": i } as CSSProperties}
    >
      <div className="flex items-center justify-between border-b border-line px-5 py-2.5">
        <span className="kicker">
          #{v.pair.pairId} · {v.pair.category || "Pair"}
        </span>
        <span className="font-mono text-[10.5px] text-faint">closes {duration(secondsToClose(v))}</span>
      </div>
      <div className="flex-1 px-5 pt-4">
        <div className="text-[15px] leading-snug text-fg">
          <span className="font-mono text-[10.5px] tracking-[0.12em] text-world-a">IF </span>
          {v.pair.eventATitle}
        </div>
        <div className="mt-1 text-[14px] leading-snug text-muted">
          <span className="font-mono text-[10.5px] tracking-[0.12em] text-faint">THEN </span>
          {v.pair.eventBTitle}
        </div>
      </div>
      <div className="px-3 pt-3">
        <WorldMosaic pA={c.pA} pBA={c.pBGivenA} pBNA={c.pBGivenNotA} height={150} compact />
      </div>
      <div className="grid grid-cols-3 border-t border-line text-[12px]">
        <div className="px-5 py-3">
          <div className="kicker">Lift</div>
          <div className="serif-i mt-0.5 text-[19px] text-fg">{pp(c.lift, 1)}</div>
        </div>
        <div className="border-l border-line px-4 py-3">
          <div className="kicker">P(A)</div>
          <div className="mt-1 text-[15px] font-light tabular-nums text-fg">{pct(c.pA)}</div>
        </div>
        <div className="flex items-end justify-between border-l border-line px-4 py-3">
          <div>
            <div className="kicker">Depth</div>
            <div className="mt-1 text-[15px] font-light tabular-nums text-fg">{usd(v.depth, { compact: true })}</div>
          </div>
        </div>
      </div>
    </Link>
  );
}

function LivePairs({ live }: { live: ReturnType<typeof useLivePairs> }) {
  return (
    <section id="markets" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead
          id="markets"
          no="05"
          kicker={`Live pairs · ${CLUSTER_NAME}`}
          title="Read straight from the chain, not"
          accent="from a database."
          lead={
            <>
              These cards are built in your browser from the Sequitur and PREDICT accounts on {CLUSTER_NAME.toLowerCase()}. Nothing
              here is cached or curated by a server.{" "}
              <Link href="/markets" className="u-link text-fg">
                All markets
              </Link>
            </>
          }
        />
        <Reveal className="mt-16 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {live.views === null && !live.error &&
            Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-[380px] animate-pulse border border-line bg-sheet/60" />)}
          {live.open.slice(0, 6).map((v, i) => (
            <LiveCard key={v.pair.pairId} v={v} i={i} />
          ))}
          {(live.error || (live.views !== null && live.open.length === 0)) && (
            <div className="col-span-full border border-dashed border-line-strong p-10 text-center">
              <div className="text-[17px] font-light">{live.error ? `Can’t reach the ${CLUSTER_NAME.toLowerCase()} RPC right now.` : "No open pairs yet."}</div>
              <p className="mx-auto mt-2 max-w-md text-[13.5px] text-muted">
                {live.error ? "The app reads the chain directly. Try again shortly." : "Launch the first one: the app creates and seeds all of its markets from your wallet."}
              </p>
              <div className="mt-5 flex justify-center">
                <LineLink href="/launch">Launch a pair</LineLink>
              </div>
            </div>
          )}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 06 escrow */

const INSTRUCTIONS: [string, string, string][] = [
  ["initialize_registry", "anyone, once", "Creates the registry. The signer becomes admin."],
  ["create_pair", "anyone", "Registers a pair on an unresolved USDC Market A. Creates the cA_YES / cA_NO mints and the vault."],
  ["link_markets", "pair creator, once", "Records B|A (cA_YES collateral), B|¬A (cA_NO) and an optional standalone B. Both branch markets must be resolved by the creator."],
  ["split", "anyone", "Locks N USDC and mints N cA_YES + N cA_NO. Only while A is unresolved."],
  ["merge", "anyone", "Burns N of each and returns N USDC. Any time."],
  ["redeem", "anyone", "After A resolves, burns the winning token for USDC 1:1."],
  ["set_featured", "admin", "Curates the verified listing."],
];

// The figure states the invariant symbolically: the only on-chain total the app reads is
// cumulative (it never falls on merge or redeem), so it is not shown as a balance.
function EscrowFigure() {
  const amount = "N";
  return (
    <Reveal className="plate border border-line-strong bg-sheet/80">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="kicker">Fig. 3 · The vault</span>
        <span className="kicker text-muted">per pair</span>
      </div>
      <svg viewBox="0 0 520 250" className="h-auto w-full" aria-hidden>
        {/* vault */}
        <rect x="190" y="70" width="140" height="120" fill="none" stroke="var(--color-fg)" strokeOpacity="0.7" />
        <rect x="196" y="76" width="128" height="108" fill="var(--color-fg)" fillOpacity="0.04" />
        <text x="260" y="62" textAnchor="middle" fontSize="9" fill="var(--color-faint)" fontFamily="var(--font-mono)" letterSpacing="0.12em">VAULT · PDA</text>
        <text x="260" y="128" textAnchor="middle" fontSize="22" fill="var(--color-fg)" fontWeight="300">{amount}</text>
        <text x="260" y="148" textAnchor="middle" fontSize="9.5" fill="var(--color-muted)" fontFamily="var(--font-mono)">USDC</text>
        {/* supplies */}
        <path className="draw" style={{ "--len": 120 } as CSSProperties} d="M190 110 H90" stroke="var(--color-world-a)" />
        <path className="draw" style={{ "--len": 120, "--d": 1 } as CSSProperties} d="M330 110 H430" stroke="var(--color-world-n)" strokeDasharray="5 4" />
        <rect x="18" y="86" width="72" height="48" fill="var(--color-world-a)" fillOpacity="0.08" stroke="var(--color-world-a)" />
        <text x="54" y="105" textAnchor="middle" fontSize="9" fill="var(--color-world-a)" fontFamily="var(--font-mono)">cA_YES</text>
        <text x="54" y="122" textAnchor="middle" fontSize="11" fill="var(--color-fg)" fontFamily="var(--font-mono)">{amount}</text>
        <rect x="430" y="86" width="72" height="48" fill="none" stroke="var(--color-world-n)" strokeDasharray="5 4" />
        <text x="466" y="105" textAnchor="middle" fontSize="9" fill="var(--color-world-n)" fontFamily="var(--font-mono)">cA_NO</text>
        <text x="466" y="122" textAnchor="middle" fontSize="11" fill="var(--color-fg)" fontFamily="var(--font-mono)">{amount}</text>
        <text x="140" y="101" textAnchor="middle" fontSize="13" fill="var(--color-fg)">=</text>
        <text x="380" y="101" textAnchor="middle" fontSize="13" fill="var(--color-fg)">=</text>
        {/* after */}
        <line x1="18" x2="502" y1="214" y2="214" stroke="var(--color-line)" />
        <text x="18" y="236" fontSize="10" fill="var(--color-faint)" fontFamily="var(--font-mono)">AFTER A RESOLVES</text>
        <text x="502" y="236" textAnchor="end" fontSize="10" fill="var(--color-muted)" fontFamily="var(--font-mono)">vault = supply of the winning token</text>
      </svg>
    </Reveal>
  );
}

function Escrow() {
  return (
    <section id="escrow" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead
          id="escrow"
          no="07"
          kicker="The escrow invariant"
          title="Every token is backed by a dollar in"
          accent="the vault."
          lead="The escrow does one job: every cA token it mints is backed by a USDC deposit, and every payout burns the tokens it pays for. Before A resolves, the vault holds exactly as much USDC as there are cA_YES, and as there are cA_NO. After A resolves, it holds exactly the winning supply."
        />
        <div className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-6">
            <EscrowFigure />
            <Reveal className="rv border border-line p-5 font-mono text-[12.5px] leading-[1.9]">
              <div className="text-faint">{"// invariant, kept by construction, asserted in the e2e test"}</div>
              <div>
                <span className="text-muted">before A:</span> vault <span className="text-faint">==</span>{" "}
                <span className="text-world-a">supply(cA_YES)</span> <span className="text-faint">==</span>{" "}
                <span className="text-world-n">supply(cA_NO)</span>
              </div>
              <div>
                <span className="text-muted">after A: </span> vault <span className="text-faint">==</span> supply(winner)
              </div>
            </Reveal>
          </div>
          <Reveal className="min-w-0">
            <div className="overflow-x-auto border border-line">
              <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="kicker border-b border-line">
                    <th className="px-4 py-3 font-normal">Instruction</th>
                    <th className="px-4 py-3 font-normal">Who</th>
                    <th className="px-4 py-3 font-normal">What it does</th>
                  </tr>
                </thead>
                <tbody>
                  {INSTRUCTIONS.map(([n, w, d], i) => (
                    <tr key={n} className="rv border-b border-line last:border-0" style={{ "--d": i } as CSSProperties}>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-fg">{n}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-faint">{w}</td>
                      <td className="px-4 py-3 leading-relaxed text-muted">{d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-6 grid gap-px border border-line bg-line sm:grid-cols-3">
              {[
                ["Sets no prices", "All pricing and trading is PREDICT’s official pm-AMM."],
                ["Holds no pools", "Liquidity sits in PREDICT markets, owned by their LPs."],
                ["Runs no oracle", "Market A’s own resolution decides which token redeems."],
              ].map(([k, v]) => (
                <div key={k} className="bg-bg p-5">
                  <div className="flex items-center gap-2 text-[14px] text-fg">
                    <ForkGlyph size={14} /> {k}
                  </div>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 border border-line">
              {[
                ["Sequitur program", SEQUITUR_PROGRAM_ID.toBase58()],
                ["PREDICT pm-AMM", PREDICT_PROGRAM_ID.toBase58()],
                [`USDC · ${CLUSTER}`, USDC_MINT.toBase58()],
              ].map(([k, a]) => (
                <a
                  key={k}
                  href={explorerAddress(a)}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-center justify-between gap-4 border-b border-line px-4 py-3 last:border-0 hover:bg-sheet"
                >
                  <span className="text-[13px] text-muted">{k}</span>
                  <span className="flex items-center gap-2 font-mono text-[12px] text-fg">
                    <span className="hidden md:inline">{a}</span>
                    <span className="md:hidden">{shortAddr(a, 6)}</span>
                  </span>
                </a>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 07 uses */

function Uses() {
  const items = [
    {
      art: "use-traders" as ArtName,
      who: "Traders",
      line: "Take a view on a consequence without paying for the condition.",
      body: "Think B follows from A but have no edge on A itself? Trade B in A’s world. If A fails, the stake returns and you’ve lost only time. Your portfolio rebuilds P&L from your wallet’s own transactions, and every result has a share card.",
      href: "/markets",
      cta: "Browse markets",
    },
    {
      art: "use-hedgers" as ArtName,
      who: "Hedgers",
      line: "Cover the scenario you’re actually exposed to.",
      body: "Hedge “B, if A” exactly, instead of buying B outright and over-paying for the worlds you don’t care about.",
      href: "/markets",
      cta: "Find a pair",
    },
    {
      art: "use-analysts" as ArtName,
      who: "Analysts",
      line: "Read the market’s view of cause and effect.",
      body: "Lift and implied P(B) are live, on-chain numbers, with history from the keeper’s on-chain snapshots. Compare worlds, watch them move on news, and check them against the direct market.",
      href: "#worlds",
      cta: "Explore two worlds",
    },
    {
      art: "use-creators" as ArtName,
      who: "Creators",
      line: "List a question that depends on another one.",
      body: "Launch a pair on any USDC market on PREDICT, create Market A too, or make A a Pyth price condition the resolver bot settles. The app creates and seeds every market from your wallet, and resumes if you stop halfway.",
      href: "/launch",
      cta: "Launch a pair",
    },
  ];
  return (
    <section id="uses" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead id="uses" no="08" kicker="Who it’s for" title="Built for anyone whose question starts with" accent="“if”." />
        <Reveal className="mt-16 grid gap-px border border-line bg-line md:grid-cols-2">
          {items.map((it, i) => (
            <div key={it.who} className="rv group flex flex-col bg-bg p-7 transition-colors hover:bg-sheet" style={{ "--d": i } as CSSProperties}>
              <Art name={it.art} className="seq-art-soft -mx-2 -mt-2 mb-6 aspect-[3/2] w-[calc(100%+1rem)] object-contain transition-transform duration-700 group-hover:scale-[1.02]" />
              <div className="flex items-baseline justify-between">
                <span className="kicker text-world-a">{it.who}</span>
                <span className="font-mono text-[10.5px] text-faint">0{i + 1}</span>
              </div>
              <h3 className="mt-5 text-[22px] font-light leading-snug tracking-[-0.02em]">{it.line}</h3>
              <p className="mt-3 flex-1 text-[14px] leading-relaxed text-muted">{it.body}</p>
              <Link href={it.href} className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-fg">
                <span className="u-link">{it.cta}</span>
              </Link>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ 08 honest */

function Honest() {
  const items = [
    ["Check who resolves.", "Each PREDICT market is resolved by its creator. Pairs marked Pyth-resolved are settled by a bot from Pyth’s on-chain price, with the price account and transaction posted on the market page. Every market page lists its resolvers; check who resolves before you trade."],
    ["Branch liquidity is in cA tokens.", "LPs in the branch markets hold cA_YES or cA_NO, so the value of that liquidity depends on A’s outcome as well as B’s."],
    ["Withdrawals change after resolution.", "PREDICT blocks normal liquidity withdrawals once a market resolves. LPs recover through claim_lp_residuals and claim_winnings, which the app runs for you."],
    ["The bots are run by this deployment.", "The keeper trades its own USDC and the Pyth resolver is the authority on the markets it creates. The resolver also launches the short live rounds and seeds them with its own test USDC. Neither touches user funds, and every action is posted on-chain with its reason, but they run on the operator’s infrastructure."],
    ["Not audited.", "Sequitur’s escrow is small and covered by end-to-end tests against the real PREDICT binary, but it has not had an external audit."],
    [
      CLUSTER === "mainnet" ? "Real funds." : "Test funds.",
      CLUSTER === "mainnet"
        ? "This deployment runs on Solana mainnet with real USDC. Prediction markets can lose you money."
        : `This deployment runs on ${CLUSTER_NAME.toLowerCase()} with test tokens that have no value. Nothing here is real money.`,
    ],
  ];
  return (
    <section id="honest" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <SectionHeadStack />
          <Reveal className="border-t border-line">
            {items.map(([k, v], i) => (
              <div key={k} className="rv grid gap-2 border-b border-line py-5 sm:grid-cols-[220px_minmax(0,1fr)]" style={{ "--d": i } as CSSProperties}>
                <div className="text-[15px] text-fg">{k}</div>
                <p className="text-[14px] leading-relaxed text-muted">{v}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function SectionHeadStack() {
  return (
    <Reveal>
      <Kicker no="09">Risks and trust</Kicker>
      <h2 className="display mt-6 text-[clamp(2.2rem,4.6vw,4rem)]">
        <Words text="What to know" />{" "}
        <span className="rw">
          <span className="serif-i text-world-a" style={{ "--w": 3 } as CSSProperties}>
            first.
          </span>
        </span>
      </h2>
      <p className="rv mt-6 max-w-md text-[15px] leading-relaxed text-muted" style={{ "--d": 3 } as CSSProperties}>
        The refund removes one risk: being right about B in a world that never arrived. It doesn’t remove the others.
      </p>
    </Reveal>
  );
}

/* ------------------------------------------------------------------ 09 faq */

const FAQ: [string, ReactNode][] = [
  ["Is the refund really 100%?", "Yes, of the stake. The refund leg is the half of your split that was never traded, so it pays no fee and has no price risk. If your world doesn’t happen, it redeems 1:1 for the USDC you put in. Network fees for the transactions are separate."],
  ["Who sets the prices?", "PREDICT’s official pm-AMM. Sequitur only escrows USDC and mints the conditional tokens that the branch markets use as collateral. It has no pricing logic of its own. The keeper bot trades on PREDICT like any user, only to pull a direct B market back to the blend its branch markets imply."],
  ["Who decides the outcomes?", "Each PREDICT market’s creator resolves it. Market A decides which conditional token redeems; the branch markets decide B. Price conditions such as “SOL/USD above $X” can be Pyth-resolved: a resolver bot settles them from the first Pyth price it reads that was published after expiry (after 20 minutes without one it uses the latest price and flags it stale) and posts the evidence. The market page names every resolver."],
  ["What does a trade cost?", "PREDICT’s 2% fee on the traded leg, price impact from the pool, and Solana network fees. The ticket shows the fee and the price impact before you sign, and your slippage limit caps the fill."],
  ["Can I exit before anything resolves?", "Yes. Close a position from the market page: it sells your B shares back to the pool and merges matched cA_YES + cA_NO into USDC."],
  ["What is lift, exactly?", "P(B|A) − P(B|¬A), from the two branch markets. It is the market’s price for how much A moves B. It is a price, not a proof of cause."],
  ["Can Market A be any PREDICT market?", "Any unresolved USDC market on PREDICT. A creator can build a pair on an existing market or create Market A as part of the launch."],
  ["What does the coherence keeper do?", "When a pair also lists B on its own, its price should match the implied blend P(A)·P(B|A) + P(¬A)·P(B|¬A). A keeper bot checks every open pair that has a direct B market about every 20 seconds and trades it back toward the blend when the gap passes 1.5 pp, within a per-fix cap, then posts the before and after gap on-chain. Each market page shows the latest fixes with links."],
  ["Does the app hold my keys or funds?", "No. Every trade, claim and launch step is built in your browser and signed by your wallet. Two exceptions: a Pyth price condition for Market A is created on the server with the resolver key so the bot can settle it, and live rounds are launched by the resolver bot with its own funds. Off mainnet, the optional test wallet is a key this page creates and keeps in your browser’s storage. Funds sit in PREDICT markets, in the Sequitur vault, or in your wallet."],
  ["What is a live round?", "A short pair the resolver bot launches and settles from Pyth, so you can see a whole trade, from stake to payout or refund, in minutes. PREDICT markets must run at least five minutes, so a round cannot be shorter. How often rounds open depends on the SOL the bot holds. Test clusters only."],
  ["Do I need a wallet to try it?", "Not on devnet. The test wallet is a key saved in this browser and filled with test USDC from the faucet in one tap. It has no value and never exists on mainnet."],
  ["What stops me overpaying in a thin pool?", <>The ticket measures how far your own order moves the price. It warns at 5 pp, asks for an explicit confirmation at 15 pp, refuses an order that cannot profit even if it wins, and offers the largest size the pool can take calmly. Closing a position gets the same check. <Link className="u-link text-fg" href="/docs/price-impact">How the guard works</Link>.</>],
  ["Can I show a result?", "Every position has a share card: an image and a public link, drawn on the server from chain data only. The link carries just a wallet and a pair, so a card cannot claim a trade that did not happen."],
];

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Reveal>
            <Kicker no="10">Questions</Kicker>
            <h2 className="display mt-6 text-[clamp(2.2rem,4.6vw,4rem)]">
              <Words text="The short" />{" "}
              <span className="rw">
                <span className="serif-i text-world-a" style={{ "--w": 2 } as CSSProperties}>
                  answers.
                </span>
              </span>
            </h2>
          </Reveal>
          <Reveal className="border-t border-line">
            {FAQ.map(([q, a], i) => (
              <details key={q} className="rv group border-b border-line" style={{ "--d": i } as CSSProperties}>
                <summary className="flex items-center justify-between gap-6 py-5 text-[16px] font-light text-fg hover:text-fg">
                  {q}
                  <span className="faq-plus font-mono text-[18px] text-faint group-open:text-world-a">+</span>
                </summary>
                <p className="max-w-2xl pb-6 text-[14px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ cta + footer */

function Closing() {
  return (
    <section className="relative isolate overflow-hidden border-t border-line">
      <Art name="closing-horizon" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-80 [mask-image:linear-gradient(to_right,transparent,#000_45%)]" />
      <Reveal className={cx(wrap, "py-32")}>
        <Kicker>Begin</Kicker>
        <h2 className="display mt-6 max-w-4xl text-[clamp(2.6rem,6vw,5.4rem)]">
          <Words text="Pick a world." />{" "}
          <span className="rw">
            <span className="serif-i text-world-a" style={{ "--w": 3 } as CSSProperties}>
              The rest follows.
            </span>
          </span>
        </h2>
        <div className="rv mt-10 flex flex-wrap gap-3" style={{ "--d": 4 } as CSSProperties}>
          <PaperLink href="/markets">Open the markets</PaperLink>
          <LineLink href="/launch">Launch a pair</LineLink>
          <LineLink href="/portfolio" className="border-transparent text-muted hover:border-line-strong">
            Your portfolio
          </LineLink>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className={cx(wrap, "grid gap-10 py-14 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]")}>
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-faint">
            Conditional markets on the PREDICT pm-AMM. One escrow program, two worlds, every price on-chain, kept coherent by an on-chain-logged keeper and settled by Pyth where a price decides.
          </p>
        </div>
        <div>
          <div className="kicker mb-4">App</div>
          <ul className="space-y-2 text-[13px] text-muted">
            <li><Link className="u-link hover:text-fg" href="/markets">Markets</Link></li>
            <li><Link className="u-link hover:text-fg" href="/portfolio">Portfolio</Link></li>
            <li><Link className="u-link hover:text-fg" href="/launch">Launch a pair</Link></li>
          </ul>
        </div>
        <div>
          <div className="kicker mb-4">Read</div>
          <ul className="space-y-2 text-[13px] text-muted">
            <li><Link className="u-link hover:text-fg" href="/docs">Docs</Link></li>
            <li><Link className="u-link hover:text-fg" href="/docs/how-it-works">How it works</Link></li>
            <li><Link className="u-link hover:text-fg" href="/docs/price-impact">Price-impact guard</Link></li>
            <li><Link className="u-link hover:text-fg" href="/docs/limits">Limits and FAQ</Link></li>
            <li><a className="u-link hover:text-fg" href="#mechanism">Mechanism</a></li>
            <li><a className="u-link hover:text-fg" href="#autopilot">Autopilot</a></li>
            <li><a className="u-link hover:text-fg" href="#escrow">Escrow invariant</a></li>
            <li><a className="u-link hover:text-fg" href="#honest">Risks</a></li>
          </ul>
        </div>
        <div>
          <div className="kicker mb-4">On-chain</div>
          <ul className="space-y-2 font-mono text-[12px] text-muted">
            <li><a className="u-link hover:text-fg" href={explorerAddress(SEQUITUR_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">Sequitur {shortAddr(SEQUITUR_PROGRAM_ID.toBase58())}</a></li>
            <li><a className="u-link hover:text-fg" href={explorerAddress(PREDICT_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">PREDICT {shortAddr(PREDICT_PROGRAM_ID.toBase58())}</a></li>
            {BOT_ENV.keeper && <li><a className="u-link hover:text-fg" href={explorerAddress(BOT_ENV.keeper.toBase58())} target="_blank" rel="noreferrer">Keeper {shortAddr(BOT_ENV.keeper.toBase58())}</a></li>}
            {BOT_ENV.resolver && <li><a className="u-link hover:text-fg" href={explorerAddress(BOT_ENV.resolver.toBase58())} target="_blank" rel="noreferrer">Resolver {shortAddr(BOT_ENV.resolver.toBase58())}</a></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className={cx(wrap, "flex flex-wrap items-center justify-between gap-3 py-5 font-mono text-[10.5px] tracking-[0.08em] text-faint")}>
          <span>SEQUITUR · IF A, THEN B</span>
          <span>
            {CLUSTER === "mainnet" ? "SOLANA MAINNET" : `SOLANA ${CLUSTER.toUpperCase()} · TEST TOKENS`} · PREDICTION MARKETS CARRY RISK OF LOSS
          </span>
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ page */

export function Landing() {
  const live = useLivePairs();
  const rounds = useRounds();
  const marks: ForkMark[] = useMemo(
    () =>
      live.open.slice(0, 6).flatMap((v) => [
        { a: `B|A ${v.prices.pBGivenA!.toFixed(2)}`, n: `B|¬A ${v.prices.pBGivenNotA!.toFixed(2)}`, stake: `pair #${v.pair.pairId}` },
        { a: `lift ${pp(v.causality!.lift, 0).replace(" ", "")}`, n: "refund 1:1", stake: "100 USDC" },
      ]),
    [live.open]
  );
  // The labs start on the hero pair's live prices until the reader changes them.
  const [chosen, setWorlds] = useState<Worlds | null>(null);
  const worlds = chosen ?? (live.hero ? worldsOf(live.hero) : EXAMPLE_WORLDS);

  return (
    <div className="min-h-screen overflow-x-clip">
      <SiteBackdrop marks={marks} minX={0.52} dimAfter={640} />
      <Nav />
      <div className="relative z-[1]">
      <Hero live={live} rounds={rounds} />
      <LedgerStrip live={live} />
      <BuiltOn />
      <AgentsSection />
      <Gap />
      <Mechanism />
      <WorldsSection worlds={worlds} setWorlds={setWorlds} presets={live.open} />
      <Payoffs worlds={worlds} />
      <LivePairs live={live} />
      <AutopilotSection />
      <Escrow />
      <Uses />
      <Honest />
      <Faq />
      <Closing />
      <Footer />
      </div>
    </div>
  );
}
