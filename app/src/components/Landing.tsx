"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { CLUSTER, PREDICT_PROGRAM_ID, SEQUITUR_PROGRAM_ID, USDC_MINT, explorerAddress } from "../lib/config";
import { duration, pct, pp, shortAddr, usd } from "../lib/format";
import { secondsToClose, type PairView } from "../lib/pairs";
import { ForkField, type ForkMark } from "./ForkField";
import { ForkGlyph, Logo } from "./Logo";
import { Kicker, Reveal, Words } from "./Reveal";
import { WorldMosaic } from "./WorldMosaic";
import { HeroPlate } from "./landing/HeroPlate";
import { EXAMPLE_WORLDS, PayoffLab, WorldsLab, worldsOf, type Worlds } from "./landing/Labs";
import { MechanismFigure } from "./landing/MechanismFigure";
import { useLivePairs } from "./landing/useLivePairs";
import { ThemeToggle } from "./ThemeToggle";
import { cx } from "./ui";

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

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header
      className={cx(
        "fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300",
        scrolled ? "border-line bg-bg/85 backdrop-blur-md" : "border-transparent"
      )}
    >
      <div className="wrap-head flex h-16 items-center gap-7">
        <Logo />
        <nav className="ml-auto hidden items-center gap-7 text-[13px] text-muted lg:flex">
          {[
            ["#mechanism", "Mechanism"],
            ["#worlds", "Two worlds"],
            ["#payoffs", "Payoffs"],
            ["#markets", "Live pairs"],
            ["#escrow", "Escrow"],
            ["#faq", "FAQ"],
          ].map(([h, l]) => (
            <a key={h} href={h} className="u-link hover:text-fg">
              {l}
            </a>
          ))}
          <Link href="/markets" className="u-link text-fg">
            Markets
          </Link>
        </nav>
        <ThemeToggle className="max-lg:ml-auto" />
      </div>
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

function Hero({ live }: { live: ReturnType<typeof useLivePairs> }) {
  const marks: ForkMark[] = useMemo(
    () =>
      live.open.slice(0, 6).flatMap((v) => [
        { a: `B|A ${v.prices.pBGivenA!.toFixed(2)}`, n: `B|¬A ${v.prices.pBGivenNotA!.toFixed(2)}`, stake: `pair #${v.pair.pairId}` },
        { a: `lift ${pp(v.causality!.lift, 0).replace(" ", "")}`, n: "refund 1:1", stake: "100 USDC" },
      ]),
    [live.open]
  );
  return (
    <section className="relative isolate overflow-hidden pt-16">
      <ForkField
        marks={marks}
        minX={0.52}
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full [mask-image:linear-gradient(to_bottom,#000_70%,transparent)]"
      />
      <div className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-[62%] bg-gradient-to-r from-bg via-bg/80 to-transparent max-lg:w-full max-lg:via-bg/70" />
      <div className={cx(wrap, "grid gap-14 pb-20 pt-16 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center lg:pb-28 lg:pt-24")}>
        <Reveal className="in">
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
            If your world never arrives, your stake comes back in full, from an on-chain escrow.
          </p>
          <div className="rv mt-10 flex flex-wrap gap-3" style={{ "--d": 6 } as CSSProperties}>
            <PaperLink href="/markets">Browse markets</PaperLink>
            <LineLink href="#mechanism">How a trade splits</LineLink>
          </div>
          <div className="rv mt-14 grid max-w-[36rem] grid-cols-3 border-t border-line pt-6" style={{ "--d": 8 } as CSSProperties}>
            {[
              ["100%", "refund if your condition fails"],
              ["1 tx", "split + swap, signed once"],
              ["2%", "PREDICT fee, traded leg only"],
            ].map(([n, l]) => (
              <div key={n}>
                <div className="text-[28px] font-light tracking-[-0.03em]">{n}</div>
                <div className="mt-1 max-w-[10rem] text-[12px] leading-snug text-faint">{l}</div>
              </div>
            ))}
          </div>
        </Reveal>
        <div className="relative">
          <HeroPlate view={live.hero} loading={live.views === null && !live.error} />
        </div>
      </div>
    </section>
  );
}

function LedgerStrip({ live }: { live: ReturnType<typeof useLivePairs> }) {
  const cells: [string, string, string?][] = [
    ["Pairs open", live.views ? String(live.open.length) : "…", `of ${live.views?.length ?? "…"} on ${CLUSTER}`],
    ["USDC escrowed", live.views ? usd(live.escrowed, { compact: true }) : "…", "split through Sequitur"],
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
            <span className="flex items-center gap-2">
              <span className="blink h-1.5 w-1.5 bg-world-a" /> READ FROM CHAIN · 30S
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

function BuiltOn() {
  const items = ["Solana", "PREDICT pm-AMM", "USDC", "Anchor 0.31", "Phantom", "Solflare"];
  return (
    <div className={cx(wrap, "flex flex-wrap items-center gap-x-8 gap-y-3 py-7")}>
      <span className="kicker">Built on</span>
      {items.map((i) => (
        <span key={i} className="text-[14px] text-muted">
          {i}
        </span>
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
                <span className="font-mono text-[10.5px] tracking-[0.12em] text-no">✕</span>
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
            ["Arbitrage check", "A pair can link a standalone B market. When its price drifts from the implied P(B), the gap is shown, and traders can close it."],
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

function EscrowFigure({ escrowed }: { escrowed: number | null }) {
  const amount = escrowed !== null ? usd(escrowed, { compact: true }) : "N";
  return (
    <Reveal className="plate border border-line-strong bg-sheet/80">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <span className="kicker">Fig. 3 · The vault</span>
        <span className="kicker text-muted">{escrowed !== null ? `all pairs, ${CLUSTER}` : "per pair"}</span>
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

function Escrow({ live }: { live: ReturnType<typeof useLivePairs> }) {
  return (
    <section id="escrow" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead
          id="escrow"
          no="06"
          kicker="The escrow invariant"
          title="Every token is backed by a dollar in"
          accent="the vault."
          lead="The escrow does one job and checks it on every instruction. Before A resolves, the vault holds exactly as much USDC as there are cA_YES, and as there are cA_NO. After A resolves, it holds exactly the winning supply."
        />
        <div className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-6">
            <EscrowFigure escrowed={live.views ? live.escrowed : null} />
            <Reveal className="rv border border-line p-5 font-mono text-[12.5px] leading-[1.9]">
              <div className="text-faint">{"// invariant, checked by the program"}</div>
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
      who: "Traders",
      line: "Take a view on a consequence without paying for the condition.",
      body: "Think B follows from A but have no edge on A itself? Trade B in A’s world. If A fails, the stake returns and you’ve lost only time.",
      href: "/markets",
      cta: "Browse markets",
    },
    {
      who: "Hedgers",
      line: "Cover the scenario you’re actually exposed to.",
      body: "Hedge “B, if A” exactly, instead of buying B outright and over-paying for the worlds you don’t care about.",
      href: "/markets",
      cta: "Find a pair",
    },
    {
      who: "Analysts",
      line: "Read the market’s view of cause and effect.",
      body: "Lift and implied P(B) are live, on-chain numbers. Compare worlds, watch them move on news, and check them against the direct market.",
      href: "#worlds",
      cta: "Explore two worlds",
    },
    {
      who: "Creators",
      line: "List a question that depends on another one.",
      body: "Launch a pair on any USDC market on PREDICT, or create Market A too. The app creates and seeds every market from your wallet, and resumes if you stop halfway.",
      href: "/launch",
      cta: "Launch a pair",
    },
  ];
  return (
    <section id="uses" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <SectionHead id="uses" no="07" kicker="Who it’s for" title="Built for anyone whose question starts with" accent="“if”." />
        <Reveal className="mt-16 grid gap-px border border-line bg-line md:grid-cols-2">
          {items.map((it, i) => (
            <div key={it.who} className="rv group flex flex-col bg-bg p-7 transition-colors hover:bg-sheet" style={{ "--d": i } as CSSProperties}>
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
    ["Resolvers are people.", "Each PREDICT market is resolved by its creator. Every market page lists its resolvers, and featured pairs come from creators the registry admin has vetted. Check who resolves before you trade."],
    ["Branch liquidity is in cA tokens.", "LPs in the branch markets hold cA_YES or cA_NO, so the value of that liquidity depends on A’s outcome as well as B’s."],
    ["Withdrawals change after resolution.", "PREDICT blocks normal liquidity withdrawals once a market resolves. LPs recover through claim_lp_residuals and claim_winnings, which the app runs for you."],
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
      <Kicker no="08">Risks and trust</Kicker>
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
  ["Who sets the prices?", "PREDICT’s official pm-AMM. Sequitur only escrows USDC and mints the conditional tokens that the branch markets use as collateral. It has no pricing logic of its own."],
  ["Who decides the outcomes?", "Each PREDICT market’s creator resolves it. Market A decides which conditional token redeems; the branch markets decide B. The market page names every resolver."],
  ["What does a trade cost?", "PREDICT’s 2% fee on the traded leg, price impact from the pool, and Solana network fees. The ticket shows each before you sign, and your slippage limit caps the price."],
  ["Can I exit before anything resolves?", "Yes. Close a position from the market page: it sells your B shares back to the pool and merges matched cA_YES + cA_NO into USDC."],
  ["What is lift, exactly?", "P(B|A) − P(B|¬A), from the two branch markets. It is the market’s price for how much A moves B. It is a price, not a proof of cause."],
  ["Can Market A be any PREDICT market?", "Any unresolved USDC market on PREDICT. A creator can build a pair on an existing market or create Market A as part of the launch."],
  ["Does the app hold my keys or funds?", "No. Every transaction is built in your browser and signed by your wallet. Funds sit in PREDICT markets, in the Sequitur vault, or in your wallet."],
];

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-line py-28">
      <div className={wrap}>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Reveal>
            <Kicker no="09">Questions</Kicker>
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
      <ForkField
        maxThreads={3}
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-70 [mask-image:radial-gradient(ellipse_70%_80%_at_70%_50%,#000_20%,transparent_80%)]"
      />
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
            Conditional markets on the PREDICT pm-AMM. One escrow program, two worlds, every price on-chain.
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
            <li><a className="u-link hover:text-fg" href="#mechanism">Mechanism</a></li>
            <li><a className="u-link hover:text-fg" href="#escrow">Escrow invariant</a></li>
            <li><a className="u-link hover:text-fg" href="#honest">Risks</a></li>
          </ul>
        </div>
        <div>
          <div className="kicker mb-4">On-chain</div>
          <ul className="space-y-2 font-mono text-[12px] text-muted">
            <li><a className="u-link hover:text-fg" href={explorerAddress(SEQUITUR_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">Sequitur {shortAddr(SEQUITUR_PROGRAM_ID.toBase58())}</a></li>
            <li><a className="u-link hover:text-fg" href={explorerAddress(PREDICT_PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">PREDICT {shortAddr(PREDICT_PROGRAM_ID.toBase58())}</a></li>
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
  // The labs start on the hero pair's live prices until the reader changes them.
  const [chosen, setWorlds] = useState<Worlds | null>(null);
  const worlds = chosen ?? (live.hero ? worldsOf(live.hero) : EXAMPLE_WORLDS);

  return (
    <div className="min-h-screen overflow-x-clip">
      <Nav />
      <Hero live={live} />
      <LedgerStrip live={live} />
      <BuiltOn />
      <Gap />
      <Mechanism />
      <WorldsSection worlds={worlds} setWorlds={setWorlds} presets={live.open} />
      <Payoffs worlds={worlds} />
      <LivePairs live={live} />
      <Escrow live={live} />
      <Uses />
      <Honest />
      <Faq />
      <Closing />
      <Footer />
    </div>
  );
}
