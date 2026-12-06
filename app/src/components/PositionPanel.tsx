"use client";

import { useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { buildClaims, buildClosePosition, quoteClose, type ClaimAction } from "../lib/flows";
import { qty, usd } from "../lib/format";
import { hasPosition, markToMarket, type Holdings, type PairView } from "../lib/pairs";
import { useWalletTx } from "../hooks/useWalletTx";
import { Button, Panel, Row, Tag, cx } from "./ui";

export interface Leg {
  label: string;
  detail: string;
  amount: bigint;
  status: "live" | "won" | "lost" | "refund";
}

/** Plain-language breakdown of what a wallet holds in a pair. */
export function describeLegs(v: PairView, h: Holdings): Leg[] {
  const aWin = v.a.resolved ? (v.a.winningSide === 1 ? "yes" : "no") : null;
  const legs: Leg[] = [];
  const branchStatus = (branch: "yes" | "no", side: "yes" | "no"): Leg["status"] => {
    const m = branch === "yes" ? v.bGivenA : v.bGivenNotA;
    if (aWin && aWin !== branch) return "lost";
    if (m?.resolved) return (m.winningSide === 1) === (side === "yes") ? "won" : "lost";
    return "live";
  };
  const push = (amount: bigint, branch: "yes" | "no", side: "yes" | "no") => {
    if (amount === 0n) return;
    legs.push({
      label: `B ${side.toUpperCase()} if A ${branch.toUpperCase()}`,
      detail: `${qty(amount)} shares · pays $1 each if A ${branch === "yes" ? "happens" : "doesn’t"} and B is ${side.toUpperCase()}`,
      amount,
      status: branchStatus(branch, side),
    });
  };
  push(h.bAYes, "yes", "yes");
  push(h.bANo, "yes", "no");
  push(h.bNAYes, "no", "yes");
  push(h.bNANo, "no", "no");
  const cLeg = (amount: bigint, branch: "yes" | "no") => {
    if (amount === 0n) return;
    legs.push({
      label: `cA_${branch.toUpperCase()}`,
      detail: `${qty(amount)} · redeems $1 each if A ${branch === "yes" ? "happens" : "doesn’t"}`,
      amount,
      status: aWin ? (aWin === branch ? "won" : "lost") : "refund",
    });
  };
  cLeg(h.cYes, "yes");
  cLeg(h.cNo, "no");
  return legs;
}

const STATUS_TAG = {
  live: <Tag>Live</Tag>,
  refund: <Tag>Escrow</Tag>,
  won: <Tag tone="yes">Redeemable</Tag>,
  lost: <Tag tone="no">Expired</Tag>,
};

export function PositionPanel({ view, holdings }: { view: PairView; holdings: Holdings | null }) {
  const { connection } = useConnection();
  const { run, busy, publicKey } = useWalletTx();
  const [claims, setClaims] = useState<{ key: string; actions: ClaimAction[] } | null>(null);
  /** Holdings snapshot the user confirmed a large-impact close for. */
  const [closeAck, setCloseAck] = useState<string | null>(null);
  const holdingsKey = holdings ? Object.values(holdings).join(",") : "";
  const claimsKey = `${view.pair.pairId}:${view.status}:${holdingsKey}`;

  useEffect(() => {
    if (!publicKey || !holdings) return;
    let cancelled = false;
    buildClaims(connection, view, publicKey, holdings)
      .then((actions) => !cancelled && setClaims({ key: claimsKey, actions }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [connection, view, publicKey, holdings, claimsKey]);

  if (!publicKey) {
    return (
      <Panel title="Your position">
        <p className="text-muted">Connect a wallet to see positions and claims for this pair.</p>
      </Panel>
    );
  }
  if (!holdings) {
    return (
      <Panel title="Your position">
        <div className="h-10 animate-pulse rounded bg-raised" />
      </Panel>
    );
  }
  if (!hasPosition(holdings)) {
    return (
      <Panel title="Your position">
        <p className="text-muted">No position in this pair.</p>
      </Panel>
    );
  }

  const legs = describeLegs(view, holdings);
  const actions = claims?.key === claimsKey ? claims.actions : [];
  const canClose = view.status === "open" && (holdings.bAYes + holdings.bANo + holdings.bNAYes + holdings.bNANo > 0n);
  const closeQuote = canClose ? quoteClose(view, holdings) : null;
  const marked = markToMarket(view, holdings);
  const needsCloseAck = closeQuote?.level === "confirm" && closeAck !== holdingsKey;

  const close = () =>
    run(
      async () => {
        const plan = await buildClosePosition(connection, view, publicKey, holdings, 100);
        if (!plan) throw new Error("Nothing to close");
        return [plan.step];
      },
      { title: "Close position", card: view.pair.pairId }
    );

  return (
    <Panel title="Your position" actions={<span className="text-[12px] text-muted tabular-nums">Value {usd(markToMarket(view, holdings))}</span>}>
      <div className="divide-y divide-line">
        {legs.map((l) => (
          <div key={l.label} className="flex items-center justify-between gap-3 py-2 first:pt-0">
            <div className="min-w-0">
              <div className="text-fg">{l.label}</div>
              <div className="truncate text-[12px] text-muted">{l.detail}</div>
            </div>
            {STATUS_TAG[l.status]}
          </div>
        ))}
      </div>
      {(actions.length > 0 || canClose) && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          {actions.map((a) => (
            <div key={a.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <Row label={a.title} value={usd(a.payout)} strong />
                <div className="text-[12px] text-faint">{a.detail}</div>
              </div>
              <Button variant={a.key === "merge" ? "secondary" : "primary"} size="sm" disabled={busy} onClick={() => run([a.step], { title: `${a.title} · ${usd(a.payout)}`, card: view.pair.pairId })}>
                {a.key === "merge" ? "Unlock" : "Claim"}
              </Button>
            </div>
          ))}
          {canClose && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[12px] text-muted">
                  Sell all shares back to the pools and return escrow to USDC (2% fee, 1% max slippage).
                  {closeQuote && (
                    <>
                      {" "}About <span className="text-fg">{usd(closeQuote.payout)}</span> back now
                      {closeQuote.leftoverValue > 0.5e6 && <> plus {usd(closeQuote.leftoverValue)} of escrow tokens</>}, against {usd(marked)} marked.
                    </>
                  )}
                </div>
                <Button size="sm" disabled={busy || needsCloseAck} onClick={close}>
                  {closeQuote?.level === "confirm" && !needsCloseAck ? "Close anyway" : "Close position"}
                </Button>
              </div>
              {closeQuote && closeQuote.level !== "ok" && (
                <div className={cx("border px-3 py-2.5 text-[12px] leading-relaxed", closeQuote.level === "confirm" ? "border-no/45 bg-no/[0.06]" : "border-warn/45 bg-warn/[0.06]")}>
                  <div className={cx("font-mono text-[10px] uppercase tracking-[0.14em]", closeQuote.level === "confirm" ? "text-no" : "text-warn")}>
                    {closeQuote.level === "confirm" ? "Selling moves this market" : "Large sale for this pool"}
                  </div>
                  <p className="mt-1.5 text-muted">
                    Selling pushes the price down by up to {closeQuote.impactPp.toFixed(1)} pp, so you get back less than the {usd(marked)} the position is marked at.
                    Holding to settlement pays the full $1 per winning share.
                  </p>
                  {closeQuote.level === "confirm" && (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={!needsCloseAck}
                      onClick={() => setCloseAck(needsCloseAck ? holdingsKey : null)}
                      className="mt-2.5 flex w-full items-start gap-2.5 border-t border-line pt-2.5 text-left text-fg"
                    >
                      <span className={cx("mt-[2px] grid h-3.5 w-3.5 shrink-0 place-items-center border", needsCloseAck ? "border-line-strong" : "border-no bg-no")}>
                        {!needsCloseAck && <span className="h-1.5 w-1.5 bg-panel" />}
                      </span>
                      <span>I understand I get back about {usd(closeQuote.payout)} now.</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
