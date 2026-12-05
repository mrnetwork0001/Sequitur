"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { CLUSTER, TRUSTED_CREATORS } from "../lib/config";
import { duration, pct, pp, usd } from "../lib/format";
import { secondsToClose, type PairStatus, type PairView } from "../lib/pairs";
import { useMarketData } from "./Providers";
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
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("open");
  const [query, setQuery] = useState("");
  const [showUnverified, setShowUnverified] = useState(false);

  const counts = useMemo(() => {
    const c = { open: 0, resolving: 0, settled: 0, all: 0 };
    for (const v of views ?? []) {
      c.all++;
      if (matches(v, "open")) c.open++;
      else if (matches(v, "resolving")) c.resolving++;
      else c.settled++;
    }
    return c;
  }, [views]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (views ?? [])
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
  }, [views, filter, query, showUnverified]);

  const hidden = (views ?? []).filter((v) => !v.trusted).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">Conditional pairs · {CLUSTER}</div>
          <h1 className="display mt-3 text-[40px]">
            Markets, <span className="serif-i text-world-a">in two worlds.</span>
          </h1>
          <p className="mt-3 text-[14px] text-muted">
            Each row prices B twice: in the world where A happens, and in the world where it doesn’t.
          </p>
        </div>
        <ButtonLink href="/launch">Launch a pair</ButtonLink>
      </div>

      <div className="flex flex-wrap items-center gap-3">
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
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-faint" />
          <input className={cx(inputClass, "pl-8")} placeholder="Search events or category" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {TRUSTED_CREATORS.length > 0 && hidden > 0 && (
          <label className="flex items-center gap-2 text-[12px] text-muted">
            <input type="checkbox" checked={showUnverified} onChange={(e) => setShowUnverified(e.target.checked)} className="accent-[var(--color-accent)]" />
            Show {hidden} unverified
          </label>
        )}
      </div>

      <div className="overflow-x-auto border border-line bg-panel">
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
          <Empty title={views.length === 0 ? `No pairs on ${CLUSTER} yet` : "Nothing matches this filter"}>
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
