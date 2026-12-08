"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CLUSTER, TRUSTED_CREATORS } from "../lib/config";
import { Art } from "./Art";
import { duration, pct, pp, usd } from "../lib/format";
import { secondsToClose, type PairStatus, type PairView } from "../lib/pairs";
import { useMarketData } from "./Providers";
import { oracleCondition } from "../lib/bots";
import { useBotLog } from "../hooks/useBotLog";
import { useRounds } from "../hooks/useRounds";
import { ROUND_CATEGORY } from "../lib/rounds";
import { LiveRoundBanner } from "./LiveRound";
import { useWallet } from "@solana/wallet-adapter-react";
import { ButtonLink, Empty, Segmented, Tag, cx, inputClass } from "./ui";

export const STATUS_LABEL: Record<PairStatus, string> = {
  setup: "Setting up",
  open: "Open",
  awaiting_a: "Awaiting result",
  a_yes: "A resolved YES",
  a_no: "A resolved NO",
};

export function StatusTag({ status }: { status: PairStatus }) {
  const tone = status === "open" ? "accent" : status === "a_yes" ? "yes" : status === "a_no" ? "no" : "neutral";
  return <Tag tone={tone}>{STATUS_LABEL[status]}</Tag>;
}

type Filter = "open" | "resolving" | "settled" | "all";

function matches(v: PairView, f: Filter) {
  if (f === "all") return true;
  if (f === "open") return v.status === "open";
  if (f === "resolving") return v.status === "awaiting_a" || v.status === "setup";
  return v.status === "a_yes" || v.status === "a_no";
}

export function LiftCell({ lift }: { lift: number | null | undefined }) {
  if (lift === null || lift === undefined) return <span className="text-faint">—</span>;
  return <span className={cx(lift > 0.005 ? "text-yes" : lift < -0.005 ? "text-no" : "text-muted")}>{pp(lift)}</span>;
}

export function MarketsView() {
  const { views } = useMarketData();
  const { addresses } = useBotLog();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [showUnverified, setShowUnverified] = useState(false);
  const rounds = useRounds();
  const { connected } = useWallet();

  // Live rounds launch every few minutes: list the open ones and the last three closed, not the whole history.
  const listed = useMemo(() => {
    const all = views ?? [];
    const closedRounds = all
      .filter((v) => v.pair.category === ROUND_CATEGORY && !matches(v, "open"))
      .sort((a, b) => b.pair.pairId - a.pair.pairId)
      .slice(3)
      .map((v) => v.pair.pairId);
    const drop = new Set(closedRounds);
    return all.filter((v) => !drop.has(v.pair.pairId));
  }, [views]);

  const counts = useMemo(() => {
    const c = { open: 0, resolving: 0, settled: 0, all: 0 };
    for (const v of listed) {
      c.all++;
      if (matches(v, "open")) c.open++;
      else if (matches(v, "resolving")) c.resolving++;
      else c.settled++;
    }
    return c;
  }, [listed]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listed
      .filter((v) => matches(v, filter))
      .filter((v) => showUnverified || v.trusted)
      .filter(
        (v) =>
          !q ||
          v.pair.eventATitle.toLowerCase().includes(q) ||
          v.pair.eventBTitle.toLowerCase().includes(q) ||
          v.pair.category.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(b.pair.featured) - Number(a.pair.featured) || b.depth - a.depth);
  }, [listed, filter, query, showUnverified]);

  const hidden = listed.filter((v) => !v.trusted).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">Conditional pairs · {CLUSTER}</div>
          <h1 className="display mt-3 text-[40px]">
            Markets, <span className="serif-i text-world-a">in two worlds.</span>
          </h1>
          <p className="mt-3 text-[14px] text-muted">
            Each row prices B twice: in the world where A happens, and in the world where it doesn’t. Where a pair also lists B on its own, a keeper holds it to the implied blend; pairs tagged Pyth settle from an oracle.
          </p>
        </div>
        <ButtonLink href="/launch">Launch a pair</ButtonLink>
      </div>

      <LiveRoundBanner data={rounds.data} now={rounds.now} connected={connected} />

      <div data-tour="filters" className="flex flex-wrap items-center gap-3">
        <Segmented
          className="w-[420px] max-w-full"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "open", label: `Open ${counts.open}` },
            { value: "resolving", label: `Resolving ${counts.resolving}` },
            { value: "settled", label: `Settled ${counts.settled}` },
            { value: "all", label: `All ${counts.all}` },
          ]}
        />
        <div className="relative w-64 max-w-full">
          <input className={inputClass} aria-label="Search pairs" placeholder="Search events or category" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {TRUSTED_CREATORS.length > 0 && hidden > 0 && (
          <label className="flex items-center gap-2 text-[12px] text-muted">
            <input type="checkbox" checked={showUnverified} onChange={(e) => setShowUnverified(e.target.checked)} className="accent-[var(--color-accent)]" />
            Show {hidden} unverified
          </label>
        )}
      </div>

      {/* Phones: one card per pair with the numbers under the titles, no sideways scrolling. */}
      <div data-tour="pairs" className="divide-y divide-line border border-line bg-panel desk:hidden">
        {views === null && Array.from({ length: 3 }).map((_, i) => <div key={i} className="m-3 h-24 animate-pulse bg-raised" />)}
        {rows.map((v) => (
          <Link key={v.pair.pairId} href={`/markets/${v.pair.pairId}`} className="press block px-3.5 py-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[14.5px] leading-snug text-fg">
                  <span className="mr-1.5 font-mono text-[10px] tracking-[0.12em] text-world-a">IF</span>
                  {v.pair.eventATitle}
                </div>
                <div className="mt-0.5 text-[13px] leading-snug text-muted">
                  <span className="mr-1.5 font-mono text-[10px] tracking-[0.12em] text-faint">THEN</span>
                  {v.pair.eventBTitle}
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-faint">#{v.pair.pairId}</span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-[12.5px] tabular-nums">
              {[
                ["P(A)", pct(v.prices.pA), ""],
                ["B | A", pct(v.prices.pBGivenA), "text-world-a"],
                ["B | ¬A", pct(v.prices.pBGivenNotA), "text-world-n"],
              ].map(([k, val, tone]) => (
                <div key={k}>
                  <div className={cx("font-mono text-[9.5px] uppercase tracking-[0.12em]", tone || "text-faint")}>{k}</div>
                  <div className="mt-0.5 text-fg">{val}</div>
                </div>
              ))}
              <div>
                <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-faint">Lift</div>
                <div className="serif-i mt-0.5 text-[15px] leading-none"><LiftCell lift={v.causality?.lift} /></div>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <StatusTag status={v.status} />
              {v.pair.category && <Tag>{v.pair.category}</Tag>}
              {oracleCondition(v.a, addresses.resolver) && <Tag tone="accent">Pyth</Tag>}
              {!v.trusted && <Tag tone="warn">Unverified creator</Tag>}
              <span className="ml-auto text-[12px] text-muted tabular-nums">
                {usd(v.depth, { compact: true })}
                {v.status === "open" && <> · {duration(secondsToClose(v))}</>}
              </span>
            </div>
          </Link>
        ))}
        {views !== null && rows.length === 0 && (
          <p className="px-4 py-10 text-center text-[13px] text-muted">
            {views.length === 0 ? `No pairs on ${CLUSTER} yet. Launch the first one.` : "Nothing matches this filter."}
          </p>
        )}
      </div>

      <div data-tour="pairs" className="overflow-x-auto border border-line bg-panel phone:hidden">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              <th className="w-10 px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">If A … then B</th>
              <th className="px-3 py-2 text-right font-medium">P(A)</th>
              <th className="px-3 py-2 text-right font-medium text-world-a">B | A</th>
              <th className="px-3 py-2 text-right font-medium text-world-n">B | ¬A</th>
              <th className="px-3 py-2 text-right font-medium">Lift</th>
              <th className="px-3 py-2 text-right font-medium">Liquidity</th>
              <th className="px-3 py-2 text-right font-medium">Closes</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {views === null &&
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i} className="border-b border-line last:border-0">
                  <td colSpan={9} className="px-3 py-3">
                    <div className="h-4 w-full animate-pulse rounded bg-raised" />
                  </td>
                </tr>
              ))}
            {rows.map((v) => (
              <tr
                key={v.pair.pairId}
                onClick={() => router.push(`/markets/${v.pair.pairId}`)}
                className="cursor-pointer border-b border-line last:border-0 hover:bg-raised/60"
              >
                <td className="px-3 py-2.5 align-top text-faint tabular-nums">{v.pair.pairId}</td>
                <td className="max-w-[440px] px-3 py-2.5">
                  <Link href={`/markets/${v.pair.pairId}`} className="block" onClick={(e) => e.stopPropagation()}>
                    <div className="truncate text-[14px] text-fg">
                      <span className="mr-1.5 font-mono text-[10px] tracking-[0.12em] text-world-a">IF</span>
                      {v.pair.eventATitle}
                    </div>
                    <div className="truncate text-muted">
                      <span className="mr-1.5 font-mono text-[10px] tracking-[0.12em] text-faint">THEN</span>
                      {v.pair.eventBTitle}
                    </div>
                  </Link>
                  <div className="mt-1 flex gap-1.5">
                    {v.pair.category && <Tag>{v.pair.category}</Tag>}
                    {v.pair.featured && <Tag tone="accent">Featured</Tag>}
                    {!v.trusted && <Tag tone="warn">Unverified creator</Tag>}
                    {oracleCondition(v.a, addresses.resolver) && <Tag tone="accent">Pyth</Tag>}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{pct(v.prices.pA)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{pct(v.prices.pBGivenA)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{pct(v.prices.pBGivenNotA)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  <span className="serif-i text-[16px]"><LiftCell lift={v.causality?.lift} /></span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-muted">{usd(v.depth, { compact: true })}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-muted">
                  {v.status === "open" ? duration(secondsToClose(v)) : "—"}
                </td>
                <td className="px-3 py-2.5">
                  <StatusTag status={v.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {views !== null && rows.length === 0 && (
          <Empty title={views.length === 0 ? `No pairs on ${CLUSTER} yet` : "Nothing matches this filter"} art={views.length === 0 ? <Art name="empty-markets" className="seq-art-soft mx-auto mb-4 h-40 w-40 object-contain" /> : undefined}>
            {views.length === 0 ? "Launch the first conditional pair: it takes about seven wallet approvals." : "Try another filter or clear the search."}
          </Empty>
        )}
      </div>

      <p className="text-[12px] text-faint">
        Lift = P(B if A) − P(B if not A): how much the market thinks A moves B. Liquidity is the mark-to-market value of both branch pools.
      </p>
    </div>
  );
}
