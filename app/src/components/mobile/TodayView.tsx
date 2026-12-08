"use client";

// Phone home. Answers "what do I do now?" with one action card chosen by a
// priority ladder, then lists the user's positions and the markets closing soonest.
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { buildClaims } from "../../lib/flows";
import { duration, pp, shortAddr, usd } from "../../lib/format";
import { hasPosition, markToMarket, secondsToClose, type PairView } from "../../lib/pairs";
import { useFaucet } from "../../hooks/useFaucet";
import { useHoldings } from "../../hooks/useHoldings";
import { usePortfolioPnl } from "../../hooks/usePortfolioPnl";
import { ForkGlyph } from "../Logo";
import { useMarketData } from "../Providers";
import { cx } from "../ui";
import { ActionCard, ListRow, RowGroup, usePhoneOnly } from "./MobileKit";
import { useRounds } from "../../hooks/useRounds";
import { CLUSTER, DEMO_FEATURES } from "../../lib/config";
import { countdown, shortCondition } from "../../lib/rounds";
import { LiveRoundBanner, tryHref } from "../LiveRound";

const noop = () => () => {};
const signed = (raw: number) => `${raw >= 0 ? "+" : "−"}${usd(Math.abs(raw))}`;

/** Local hour and date, read after hydration (null on the server, so markup matches). */
function useClock() {
  const hour = useSyncExternalStore(noop, () => new Date().getHours(), () => null);
  const day = useSyncExternalStore(
    noop,
    () => new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
    () => null
  );
  return { hour, day };
}

function PairBadge({ id }: { id: number }) {
  return <span className="font-mono text-[11px] text-fg">#{id}</span>;
}

export function TodayView() {
  usePhoneOnly();
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const { setVisible } = useWalletModal();
  const { views, usdc } = useMarketData();
  const { holdings, loading } = useHoldings(views);
  const { pnl } = usePortfolioPnl(views, holdings);
  const faucet = useFaucet();
  const { hour, day } = useClock();
  const rounds = useRounds();
  const live = rounds.data?.live ?? null;
  const [claimable, setClaimable] = useState<{ key: string; total: number } | null>(null);

  const positions = useMemo(() => {
    if (!views || !holdings) return [];
    return views
      .map((v) => ({ v, h: holdings.get(v.pair.pairId) }))
      .filter((x): x is { v: PairView; h: NonNullable<typeof x.h> } => !!x.h && hasPosition(x.h))
      .map((x) => ({ ...x, value: markToMarket(x.v, x.h), close: secondsToClose(x.v) }))
      .sort((a, b) => b.value - a.value);
  }, [views, holdings]);

  // Settled pairs with something to collect.
  const settled = positions.filter((p) => p.v.status === "a_yes" || p.v.status === "a_no");
  const claimKey = settled.map((p) => `${p.v.pair.pairId}:${p.v.status}`).join(",");
  useEffect(() => {
    if (!publicKey || settled.length === 0) return;
    let cancelled = false;
    Promise.all(settled.map((p) => buildClaims(connection, p.v, publicKey, p.h)))
      .then((all) => {
        const total = all.flat().filter((c) => c.key !== "merge").reduce((s, c) => s + c.payout, 0);
        if (!cancelled) setClaimable({ key: claimKey, total });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // claimKey captures which settled pairs are held; `settled` itself is a fresh array each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection, publicKey, claimKey]);
  const toCollect = claimable?.key === claimKey ? claimable.total : 0;

  const open = useMemo(
    () =>
      (views ?? [])
        .filter((v) => v.status === "open")
        .map((v) => ({ v, close: secondsToClose(v) }))
        .filter((x) => x.close > 0)
        .sort((a, b) => a.close - b.close),
    [views]
  );
  const closingHeld = positions.find((p) => p.v.status === "open" && p.close > 0 && p.close < 3600);
  // A first trade: the deepest open pair that isn't about to close.
  const featured = [...open].filter((x) => x.close > 900).sort((a, b) => b.v.depth - a.v.depth)[0] ?? open[0];

  const greeting = hour === null ? "Hello" : hour < 5 ? "Late night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const status = !publicKey
    ? "Connect a wallet to trade."
    : toCollect > 0
      ? `${usd(toCollect)} ready to collect.`
      : positions.length > 0
        ? `${positions.length} position${positions.length === 1 ? "" : "s"}${pnl ? `, ${signed(pnl.total.pnl)} so far` : ""}.`
        : "No positions yet.";

  const ready = views !== null && (!publicKey || !loading);
  let card;
  if (!ready) card = <div className="h-[188px] animate-pulse border border-line bg-panel" />;
  else if (!publicKey && DEMO_FEATURES && live && rounds.now !== null)
    card = (
      <ActionCard
        kicker={`Live round #${live.pairId} · ${countdown(live.endA - rounds.now)} to trade`}
        title={<>Try it in one <span className="serif-i text-world-a">tap.</span></>}
        primary={{ label: "Try with a test wallet", href: tryHref(live.pairId) }}
        secondary={{ label: "Use my wallet", onClick: () => setVisible(true) }}
      >
        <span className="text-faint">If </span>{shortCondition(live.a)}<span className="text-faint">, then </span>{shortCondition(live.b)}. Result in about {Math.max(1, Math.round((live.endB - rounds.now) / 60))} min, settled from Pyth. Free test USDC, nothing real at stake.
      </ActionCard>
    );
  else if (!publicKey)
    card = (
      <ActionCard kicker="Start here" title={<>Start with a <span className="serif-i text-world-a">wallet.</span></>} primary={{ label: "Connect wallet", onClick: () => setVisible(true) }}>
        Trade B in the world where A happens. If A doesn’t happen, your stake comes back in full.
      </ActionCard>
    );
  else if (toCollect > 0)
    card = (
      <ActionCard kicker="Settled" title={<>You have {usd(toCollect)} to <span className="serif-i text-world-a">collect.</span></>} primary={{ label: "Collect it", href: "/portfolio" }}>
        A market you traded has settled. Claim the payout from your portfolio.
      </ActionCard>
    );
  else if (faucet.available && usdc === 0n && positions.length === 0)
    card = (
      <ActionCard kicker={CLUSTER === "devnet" ? "Devnet" : "Test funds"} title={<>Get free test <span className="serif-i text-world-a">funds.</span></>} primary={{ label: faucet.busy ? "Requesting…" : "Get test USDC", onClick: faucet.claim, disabled: faucet.busy }}>
        Test USDC and a little SOL for fees. They have no value and exist only on {CLUSTER}.
      </ActionCard>
    );
  else if (closingHeld)
    card = (
      <ActionCard
        kicker={`Closes in ${duration(closingHeld.close)}`}
        title={<>Pair #{closingHeld.v.pair.pairId} is about to <span className="serif-i text-world-a">close.</span></>}
        primary={{ label: "Open the pair", href: `/markets/${closingHeld.v.pair.pairId}` }}
      >
        You hold {usd(closingHeld.value)} in it. Sell before trading ends, or hold through settlement.
      </ActionCard>
    );
  else if (positions.length === 0 && live && rounds.now !== null)
    card = (
      <ActionCard
        kicker={`Live round #${live.pairId} · ${countdown(live.endA - rounds.now)} to trade`}
        title={<>Make your first <span className="serif-i text-world-a">trade.</span></>}
        primary={{ label: "Open the round", href: `/markets/${live.pairId}` }}
        secondary={{ label: "All markets", href: "/markets" }}
      >
        <span className="text-faint">If </span>{shortCondition(live.a)}<span className="text-faint">, then </span>{shortCondition(live.b)}. Result in about {Math.max(1, Math.round((live.endB - rounds.now) / 60))} min.
      </ActionCard>
    );
  else if (positions.length === 0 && featured)
    card = (
      <ActionCard
        kicker={`Pair #${featured.v.pair.pairId} · closes in ${duration(featured.close)}`}
        title={<>Make your first <span className="serif-i text-world-a">trade.</span></>}
        primary={{ label: "Open the pair", href: `/markets/${featured.v.pair.pairId}` }}
        secondary={{ label: "All markets", href: "/markets" }}
      >
        <span className="text-faint">If </span>{featured.v.pair.eventATitle}
        <span className="text-faint">, then </span>{featured.v.pair.eventBTitle}
      </ActionCard>
    );
  else
    card = (
      <ActionCard tone="done" kicker="All set" title={<>You’re up to <span className="serif-i text-yes">date.</span></>} secondary={{ label: "Browse markets", href: "/markets" }}>
        {positions.length > 0 ? "Nothing needs you right now. Your positions are below." : "No open markets right now. New ones appear on the Markets page."}
      </ActionCard>
    );

  return (
    <div className="space-y-6 desk:hidden">
      <header className="flex items-start justify-between gap-4 pt-1">
        <div className="min-w-0">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{day ?? " "}</div>
          <h1 className="display mt-2 text-[34px] leading-none">
            {greeting}
            <span className="serif-i text-world-a">.</span>
          </h1>
          {publicKey && <div className="mt-2 font-mono text-[12px] text-muted">{shortAddr(publicKey.toBase58())}</div>}
          <p className="mt-2 text-[14px] text-muted">{status}</p>
        </div>
        <span className="grid h-11 w-11 shrink-0 place-items-center border border-line-strong text-fg">
          <ForkGlyph size={20} />
        </span>
      </header>

      <div data-tour="today-card">{card}</div>

      {publicKey && positions.length > 0 && <LiveRoundBanner data={rounds.data} now={rounds.now} connected />}

      {positions.length > 0 && (
        <RowGroup title="Your positions" action={<Link href="/portfolio" className="u-link text-[12.5px] text-muted">See all</Link>}>
          {positions.slice(0, 4).map(({ v, value }) => {
            const p = pnl?.pairs.find((x) => x.pairId === v.pair.pairId);
            return (
              <ListRow
                key={v.pair.pairId}
                href={`/markets/${v.pair.pairId}`}
                icon={<PairBadge id={v.pair.pairId} />}
                title={<><span className="text-faint">If </span>{v.pair.eventATitle}</>}
                line={<><span className="text-faint">then </span>{v.pair.eventBTitle}</>}
                aside={
                  <>
                    <span className="block text-fg">{usd(value)}</span>
                    {p && <span className={cx("block text-[11.5px]", p.pnl >= 0 ? "text-yes" : "text-no")}>{signed(p.pnl)}</span>}
                  </>
                }
              />
            );
          })}
        </RowGroup>
      )}

      {open.length > 0 && (
        <RowGroup title="Closing soonest" action={<Link href="/markets" className="u-link text-[12.5px] text-muted">All markets</Link>}>
          {open.slice(0, 3).map(({ v, close }) => {
            const lift = v.prices.pBGivenA !== null && v.prices.pBGivenNotA !== null ? v.prices.pBGivenA - v.prices.pBGivenNotA : null;
            return (
              <ListRow
                key={v.pair.pairId}
                href={`/markets/${v.pair.pairId}`}
                icon={<PairBadge id={v.pair.pairId} />}
                title={<><span className="text-faint">If </span>{v.pair.eventATitle}</>}
                line={<>Closes in {duration(close)}{lift !== null && <> · lift {pp(lift)}</>}</>}
              />
            );
          })}
        </RowGroup>
      )}
    </div>
  );
}
