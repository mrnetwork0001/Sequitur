"use client";

import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { buildResolveA, buildResolveB, buildWithdrawLiquidity, resolvable } from "../lib/flows";
import { dateTime } from "../lib/format";
import type { PairView } from "../lib/pairs";
import { nowTs } from "../lib/predict";
import { ixSetFeatured } from "../lib/sequitur";
import { useWalletTx } from "../hooks/useWalletTx";
import { useMarketData } from "./Providers";
import { Button, Panel } from "./ui";

/** Resolution and liquidity tools for the wallet that controls a pair's markets. */
export function CreatorPanel({ view }: { view: PairView }) {
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const { registry, revision } = useMarketData();
  const { run, busy } = useWalletTx();
  const [now, setNow] = useState(nowTs);
  const [lpSteps, setLpSteps] = useState<{ key: string; count: number } | null>(null);
  const allResolvedKey = [view.a, view.bGivenA, view.bGivenNotA, view.b].every((m) => !m || m.resolved);
  const lpKey = `${view.pair.pairId}:${publicKey?.toBase58()}:${allResolvedKey}:${revision}`;

  useEffect(() => {
    if (!publicKey || !allResolvedKey) return;
    let cancelled = false;
    buildWithdrawLiquidity(connection, view, publicKey)
      .then((steps) => !cancelled && setLpSteps({ key: lpKey, count: steps.length }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [connection, view, publicKey, allResolvedKey, lpKey]);

  useEffect(() => {
    const t = setInterval(() => setNow(nowTs()), 5_000);
    return () => clearInterval(t);
  }, []);

  if (!publicKey) return null;
  const markets = [view.a, view.bGivenA, view.bGivenNotA, view.b].filter((m) => m !== null);
  const controls = markets.some((m) => m.authority.equals(publicKey));
  const isAdmin = !!registry && registry.admin.equals(publicKey);
  if (!controls && !isAdmin) return null;

  const r = resolvable(view, publicKey, now);
  const controlsA = view.a.authority.equals(publicKey);
  const bMarkets = [view.bGivenA, view.bGivenNotA, view.b].filter((m) => m !== null && m.authority.equals(publicKey));
  const bOpen = bMarkets.filter((m) => !m!.resolved);
  const allResolved = markets.every((m) => m.resolved);

  return (
    <Panel title="Creator tools">
      <div className="space-y-3">
        {controlsA && !view.a.resolved && (
          <div className="flex items-center justify-between gap-3">
            <div>
              <div>Resolve A</div>
              <div className="text-[12px] text-muted">
                {r.a ? "Market A has expired and can be resolved." : `Available after ${dateTime(view.a.endTs)}`}
              </div>
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" variant="yes" disabled={!r.a || busy} onClick={() => run(async () => [await buildResolveA(connection, view, publicKey, "yes")], { title: "Resolve A: YES" })}>
                YES
              </Button>
              <Button size="sm" variant="no" disabled={!r.a || busy} onClick={() => run(async () => [await buildResolveA(connection, view, publicKey, "no")], { title: "Resolve A: NO" })}>
                NO
              </Button>
            </div>
          </div>
        )}
        {bOpen.length > 0 && (
          <div className="flex items-center justify-between gap-3">
            <div>
              <div>Resolve B</div>
              <div className="text-[12px] text-muted">
                {r.b.length > 0
                  ? `Resolves ${r.b.length} B market${r.b.length > 1 ? "s" : ""} in one transaction.`
                  : `Available after ${dateTime(Math.max(...bOpen.map((m) => m!.endTs)))}`}
              </div>
            </div>
            <div className="flex gap-1.5">
              {(["yes", "no"] as const).map((side) => (
                <Button
                  key={side}
                  size="sm"
                  variant={side}
                  disabled={r.b.length === 0 || busy}
                  onClick={() => run(async () => [await buildResolveB(connection, r.b, publicKey, side)], { title: `Resolve B: ${side.toUpperCase()}` })}
                >
                  {side.toUpperCase()}
                </Button>
              ))}
            </div>
          </div>
        )}
        {controls && (!allResolved || (lpSteps?.key === lpKey && lpSteps.count > 0)) && (
          <div className="flex items-center justify-between gap-3">
            <div>
              <div>Withdraw liquidity</div>
              <div className="text-[12px] text-muted">
                {allResolved ? "Pull your LP positions and claim their winnings. Then claim any escrow under Your position." : "Available once every market in the pair has resolved."}
              </div>
            </div>
            <Button size="sm" disabled={!allResolved || busy} onClick={() => run(() => buildWithdrawLiquidity(connection, view, publicKey), { title: "Withdraw liquidity" })}>
              Withdraw
            </Button>
          </div>
        )}
        {isAdmin && (
          <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
            <div>
              <div>Featured listing</div>
              <div className="text-[12px] text-muted">Registry admin: featured pairs are listed as verified.</div>
            </div>
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => [{ label: "Set featured", instructions: [await ixSetFeatured(connection, { admin: publicKey, pair: view.pair.address, featured: !view.pair.featured })] }], {
                  title: view.pair.featured ? "Unfeature pair" : "Feature pair",
                })
              }
            >
              {view.pair.featured ? "Unfeature" : "Feature"}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
