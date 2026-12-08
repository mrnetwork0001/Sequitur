"use client";

// The guided tour of the app. It dims the page, frames one section at a time and
// explains it, and moves between tabs by itself. It starts once for a first-time
// visitor who opens the app (Markets, Today, or the landing page's live round link) and can be
// replayed from the header button or the More tab.

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PHONE_QUERY } from "./mobile/MobileKit";
import { Button, cx } from "./ui";

const SEEN_KEY = "sequitur:tour:seen";
const START_EVENT = "sequitur:tour:start";

/** Start (or restart) the tour from anywhere in the app shell. */
export function startTour() {
  window.dispatchEvent(new Event(START_EVENT));
}

type Step = {
  id: string;
  /** Route the step lives on; "market" is one open pair's page. Omitted: stay where we are. */
  path?: string;
  /** CSS selector of the section to frame. Omitted: a centred card. */
  target?: string;
  /** Skipped when its section is not on the page (no live round right now, wallet not connected, ...). */
  optional?: boolean;
  title: string;
  body: ReactNode;
};

const WELCOME: Step = {
  id: "welcome",
  title: "Welcome to Sequitur",
  body: "A short tour of the app, about a minute. Everything here runs on Solana devnet with test funds, so nothing you do costs real money.",
};
const PAIRS: Step = {
  id: "pairs",
  path: "/markets",
  target: '[data-tour="pairs"]',
  title: "Every pair prices B twice",
  body: "Each row is a pair of events: if A, then B. You see the chance of B in the world where A happens and in the world where it doesn’t. Lift is the gap between the two.",
};
const STATS: Step = {
  id: "stats",
  path: "market",
  target: '[data-tour="stats"]',
  title: "One pair, up close",
  body: "P(A) is the chance the condition happens. B if A and B if not A are the two conditional prices. Lift is how much A moves B, according to the market.",
};
const TICKET: Step = {
  id: "ticket",
  path: "market",
  target: "#trade",
  title: "Place a trade",
  body: "Choose the world you want to trade in, then Yes or No on B, then your stake. If your world doesn’t happen, the stake comes back in full. The ticket shows the price, fee and payout before you sign.",
};
const PORTFOLIO: Step = {
  id: "portfolio",
  path: "/portfolio",
  target: '[data-tour="portfolio"]',
  title: "Your positions",
  body: "Every position at current prices, with profit and loss rebuilt from your wallet’s own transactions. Claim winnings and refunds here, unlock matched escrow early, or share a result as a card.",
};
const LAUNCH: Step = {
  id: "launch",
  path: "/launch",
  target: '[data-tour="launch-a"]',
  optional: true,
  title: "Launch your own pair",
  body: "Pair any two events. Condition A can be a new market, an existing PREDICT market, or a Pyth price that the resolver bot settles for you.",
};
const AGENTS_LINE = "AI agents such as Claude, Codex and Cursor can read markets and prepare trades through the MCP server, and there is a Telegram bot, @OnSequiturBot.";

const DESK_STEPS: Step[] = [
  WELCOME,
  {
    id: "wallet",
    path: "/markets",
    target: '[data-tour="wallet"]',
    title: "Wallet and test funds",
    body: "Connect Phantom or Solflare, or pick the free test wallet that lives in this browser. Get test USDC fills it with test dollars and a little SOL for fees.",
  },
  {
    id: "live",
    path: "/markets",
    target: '[data-tour="live-round"]',
    optional: true,
    title: "The live round",
    body: "A new pair on SOL, BTC and ETH prices opens about every 30 minutes and settles from Pyth by itself. It is the quickest way to see a trade through from start to finish.",
  },
  {
    id: "filters",
    path: "/markets",
    target: '[data-tour="filters"]',
    title: "Find a pair",
    body: "Switch between open, resolving and settled pairs, or search by event or category.",
  },
  PAIRS,
  STATS,
  {
    id: "worlds",
    path: "market",
    target: '[data-tour="worlds"]',
    title: "The two worlds, drawn",
    body: "The bars compare B in each world. The outcome matrix gives the probability of each of the four ways the pair can end.",
  },
  TICKET,
  PORTFOLIO,
  LAUNCH,
  {
    id: "launch-summary",
    path: "/launch",
    target: '[data-tour="launch-summary"]',
    optional: true,
    title: "Cost before you sign",
    body: "The summary adds up the liquidity you seed and the wallet approvals to expect. The button stays off until the form is valid.",
  },
  {
    id: "docs",
    target: '[data-tour="nav-docs"]',
    title: "Docs and AI agents",
    body: `The docs cover every route, fee and limit. ${AGENTS_LINE}`,
  },
  {
    id: "replay",
    target: '[data-tour="tour-button"]',
    title: "Come back any time",
    body: "This button replays the tour whenever you want a refresher.",
  },
];

const PHONE_STEPS: Step[] = [
  WELCOME,
  {
    id: "today",
    path: "/today",
    target: '[data-tour="today-card"]',
    optional: true,
    title: "Today",
    body: "Your next step at a glance: connect a wallet, trade the live round, or claim what has settled.",
  },
  PAIRS,
  STATS,
  TICKET,
  PORTFOLIO,
  LAUNCH,
  {
    id: "more",
    path: "/more",
    target: '[data-tour="more-do"]',
    title: "Test funds and settings",
    body: `Get test USDC and SOL here, and switch between dark and light. ${AGENTS_LINE}`,
  },
  {
    id: "replay",
    path: "/more",
    target: '[data-tour="tour-row"]',
    title: "Come back any time",
    body: "This row replays the tour whenever you want a refresher.",
  },
];

type Box = { top: number; left: number; width: number; height: number };

const visible = (selector: string): HTMLElement | null => {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
};

/** A pair to explain: the live round while it has a few minutes left, else the first pair listed. */
async function pickMarket(): Promise<string> {
  try {
    const j = await (await fetch("/api/rounds")).json();
    if (j?.live && j.live.endA - j.now > 240) return `/markets/${j.live.pairId}`;
  } catch {
    // fall through to the list
  }
  const link = [...document.querySelectorAll<HTMLAnchorElement>('[data-tour="pairs"] a[href^="/markets/"]')].find((a) => /^\/markets\/\d+$/.test(a.getAttribute("href") ?? ""));
  return link?.getAttribute("href") ?? "/markets/1";
}

const CARD_W = 348;
const GAP = 14;
const EDGE = 12;
const PAD = 6;

/** Where the card goes on a wide screen: under the section, else over it, else beside it. */
function place(b: Box, cw: number, ch: number, vw: number, vh: number): { left: number; top: number } {
  const x = (v: number) => Math.max(EDGE, Math.min(vw - cw - EDGE, v));
  const y = (v: number) => Math.max(EDGE, Math.min(vh - ch - EDGE, v));
  const bottom = b.top + b.height;
  const right = b.left + b.width;
  if (bottom + GAP + ch <= vh - EDGE) return { left: x(b.left), top: bottom + GAP };
  if (b.top - GAP - ch >= EDGE) return { left: x(b.left), top: b.top - GAP - ch };
  if (b.left - GAP - cw >= EDGE) return { left: b.left - GAP - cw, top: y(b.top) };
  if (right + GAP + cw <= vw - EDGE) return { left: right + GAP, top: y(b.top) };
  return { left: vw - cw - 24, top: vh - ch - 24 };
}

export function Tour() {
  const router = useRouter();
  const pathname = usePathname();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [index, setIndex] = useState(0);
  const [phone, setPhone] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  // "seeking": travelling to the step's page or waiting for its section. "shown": the card is up.
  const [phase, setPhase] = useState<"seeking" | "shown">("seeking");
  const [cardSize, setCardSize] = useState({ w: CARD_W, h: 220 });
  const market = useRef<string | null>(null);
  const dir = useRef<1 | -1>(1);
  const origin = useRef<string | null>(null);
  const asked = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const active = steps !== null;
  const step = steps?.[index] ?? null;

  // Done or skipped: back to the page the visitor was on when the tour began.
  const end = useCallback(() => {
    setSteps(null);
    setBox(null);
    const home = origin.current;
    origin.current = null;
    if (home && home !== window.location.pathname) router.push(home);
  }, [router]);

  const begin = useCallback(() => {
    const isPhone = window.matchMedia(PHONE_QUERY).matches;
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // private mode: the tour still runs, it just may offer itself again
    }
    origin.current = window.location.pathname;
    // Started on a pair's page: explain that pair.
    market.current = /^\/markets\/\d+$/.test(origin.current) ? origin.current : null;
    dir.current = 1;
    setPhone(isPhone);
    setIndex(0);
    setBox(null);
    setPhase("seeking");
    setSteps(isPhone ? PHONE_STEPS : DESK_STEPS);
  }, []);

  const go = useCallback(
    (delta: 1 | -1) => {
      if (!steps) return;
      const to = index + delta;
      if (to < 0) return;
      if (to >= steps.length) return end();
      dir.current = delta;
      setPhase("seeking");
      setBox(null);
      setIndex(to);
    },
    [steps, index, end]
  );

  // Replay button, More row.
  useEffect(() => {
    window.addEventListener(START_EVENT, begin);
    return () => window.removeEventListener(START_EVENT, begin);
  }, [begin]);

  // First visit: offer the tour when the app is opened at its front door, not on a deep link.
  useEffect(() => {
    // The landing page's "Try a live round" link asks for the tour with ?tour=1.
    const url = new URL(window.location.href);
    if (url.searchParams.get("tour") === "1") asked.current = true; // a ref: the effect may run twice on mount
    if (asked.current) {
      url.searchParams.delete("tour");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } else if ((pathname !== "/markets" && pathname !== "/today") || window.location.search) return;
    try {
      if (localStorage.getItem(SEEN_KEY)) return;
    } catch {
      return;
    }
    const t = window.setTimeout(begin, 900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  // Travel to the step's page, wait for its section, bring it into view.
  useEffect(() => {
    if (!step) return;
    let cancelled = false;
    let timer = 0;

    const run = async () => {
      let path = step.path;
      if (path === "market") path = market.current ??= await pickMarket();
      if (cancelled) return;
      if (path && pathname !== path) {
        router.push(path);
        return; // this effect runs again when the route changes
      }
      if (!step.target) {
        setPhase("shown");
        return;
      }
      const started = Date.now();
      const look = () => {
        if (cancelled) return;
        const el = visible(step.target!);
        if (el) {
          const r = el.getBoundingClientRect();
          const vh = window.innerHeight;
          const fixed = !!el.closest("header, nav[aria-label='App']");
          if (!fixed) {
            // Phones keep the card at the bottom, so the section sits under the header; wide screens centre it.
            const want = window.matchMedia(PHONE_QUERY).matches ? 72 : r.height < vh - 260 ? (vh - r.height) / 2 - 60 : 76;
            if (Math.abs(r.top - want) > 4) window.scrollBy({ top: r.top - want, behavior: "smooth" });
          }
          setPhase("shown");
          return;
        }
        if (Date.now() - started > (step.optional ? 2500 : 6000)) {
          if (step.optional) go(dir.current);
          else setPhase("shown"); // explain it anyway, without a frame
          return;
        }
        timer = window.setTimeout(look, 120);
      };
      look();
    };
    void run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- per step and route
  }, [step, pathname]);

  // Follow the section while the page scrolls, loads or resizes.
  useEffect(() => {
    if (!step?.target || phase !== "shown") return;
    let raf = 0;
    const tick = () => {
      const el = visible(step.target!);
      if (el) {
        const r = el.getBoundingClientRect();
        setBox((b) =>
          b && Math.abs(b.top - r.top) < 0.5 && Math.abs(b.left - r.left) < 0.5 && Math.abs(b.width - r.width) < 0.5 && Math.abs(b.height - r.height) < 0.5
            ? b
            : { top: r.top, left: r.left, width: r.width, height: r.height }
        );
      } else setBox(null);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, phase]);

  useLayoutEffect(() => {
    if (phase !== "shown" || !cardRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    setCardSize((s) => (Math.abs(s.w - r.width) < 1 && Math.abs(s.h - r.height) < 1 ? s : { w: r.width, h: r.height }));
    cardRef.current.querySelector<HTMLButtonElement>("button[data-next]")?.focus({ preventScroll: true });
  }, [phase, index, phone]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") end();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, end, go]);

  if (!steps || !step) return null;

  const vw = typeof window === "undefined" ? 1280 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const last = index === steps.length - 1;
  const framed = phase === "shown" && box !== null;

  // The frame, kept inside the window; on a phone it also stops above the card.
  let frame: Box | null = null;
  let cardStyle: React.CSSProperties = {};
  if (framed && box) {
    const phoneCardTop = vh - cardSize.h - 88;
    const inBar = box.top >= phoneCardTop; // the bottom bar itself
    const floor = phone && !inBar ? phoneCardTop - 10 : vh - 4;
    const top = Math.max(4, box.top - PAD);
    const left = Math.max(4, box.left - PAD);
    let bottom = Math.min(floor, box.top + box.height + PAD);
    const right = Math.min(vw - 4, box.left + box.width + PAD);
    // A section too large to leave room for the card anywhere is framed from its top, with the card under it.
    const room = vh - EDGE - cardSize.h - GAP;
    const noSide = left - GAP - cardSize.w < EDGE && right + GAP + cardSize.w > vw - EDGE;
    if (!phone && noSide && bottom > room && top - GAP - cardSize.h < EDGE && room - top > 140) bottom = room;
    if (bottom - top > 8 && right - left > 8) frame = { top, left, width: right - left, height: bottom - top };
  }
  if (phone) cardStyle = { left: 12, right: 12, bottom: "calc(76px + env(safe-area-inset-bottom))" };
  else if (frame) cardStyle = { width: CARD_W, ...place(frame, cardSize.w, cardSize.h, vw, vh) };
  else cardStyle = { width: CARD_W, left: (vw - CARD_W) / 2, top: Math.max(EDGE, (vh - cardSize.h) / 2) };

  return (
    <div role="dialog" aria-modal="true" aria-label="App tour" className="fixed inset-0 z-[120]">
      {/* Nothing under the tour is clickable while it runs. */}
      <div className={cx("absolute inset-0 transition-colors duration-300", frame ? "bg-transparent" : "bg-black/60")} />
      {frame && (
        <div
          className="pointer-events-none absolute border border-world-a transition-[top,left,width,height] duration-200 ease-out"
          style={{ ...frame, boxShadow: "0 0 0 200vmax rgb(0 0 0 / 0.62)" }}
        >
          <span className="absolute -left-[3px] -top-[3px] h-2.5 w-2.5 border-l-2 border-t-2 border-world-a" />
          <span className="absolute -bottom-[3px] -right-[3px] h-2.5 w-2.5 border-b-2 border-r-2 border-world-a" />
        </div>
      )}
      {phase === "shown" && (
        <div
          key={step.id}
          ref={cardRef}
          className="modal-in absolute border border-line-strong bg-panel shadow-[0_24px_60px_-18px_rgb(0_0_0/0.7)]"
          style={cardStyle}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-world-a">
              Tour · {index + 1} of {steps.length}
            </span>
            <button type="button" onClick={end} className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint hover:text-fg">
              Skip
            </button>
          </div>
          <div className="px-4 pb-4 pt-3.5">
            <h2 className="display text-[23px] leading-[1.15]">{step.title}</h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{step.body}</p>
            <div className="mt-4 flex items-center gap-2">
              <div className="mr-auto flex h-px flex-1 bg-line">
                <span className="h-px bg-world-a transition-[width] duration-300" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
              </div>
              {index > 0 && (
                <Button size={phone ? "lg" : "md"} onClick={() => go(-1)}>
                  Back
                </Button>
              )}
              <Button data-next size={phone ? "lg" : "md"} variant="primary" onClick={() => go(1)}>
                {last ? "Done" : index === 0 ? "Start" : "Next"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** A question mark in a ring: the replay button's mark. */
function TourGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M6.1 6.4a1.95 1.95 0 1 1 2.9 1.7c-.6.35-1 .75-1 1.4" strokeLinecap="square" />
      <path d="M8 11.3v.9" strokeLinecap="square" />
    </svg>
  );
}

export function TourButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={startTour}
      data-tour="tour-button"
      aria-label="Take the tour"
      title="Take the tour"
      className={cx("inline-flex h-8 w-8 items-center justify-center border border-line-strong text-muted transition-colors hover:border-muted hover:text-fg", className)}
    >
      <TourGlyph />
    </button>
  );
}

export { TourGlyph };
