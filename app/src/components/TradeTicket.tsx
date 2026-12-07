"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { buildTrade, quoteTrade, branchMarket, impactLevel, maxCalmStake, priceImpactPp, roomUsed } from "../lib/flows";
import { duration, pct, price, qty, usd, parseUsdc } from "../lib/format";
import { secondsToClose, type PairView } from "../lib/pairs";
import type { Side } from "../lib/predict";
import { useWalletTx } from "../hooks/useWalletTx";
import { CLUSTER } from "../lib/config";
import { useMarketData } from "./Providers";
import { Button, Row, Segmented, cx, inputClass } from "./ui";

const SLIPPAGE = [50, 100, 200];

/**
 * A trade link (?world=yes&side=no&amount=10, e.g. from an AI agent's prepare_trade)
 * opens the ticket filled in. The person still reviews it and signs.
 * The ticket renders only in the browser, after the pair loads.
 */
function tradeLink(): { world?: Side; side?: Side; amount?: string } | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const pick = (k: string) => (q.get(k) === "yes" || q.get(k) === "no" ? (q.get(k) as Side) : undefined);
  const amt = q.get("amount");
  const out = { world: pick("world"), side: pick("side"), amount: amt && parseUsdc(amt) > 0 ? amt : undefined };
  return out.world || out.side || out.amount ? out : null;
}

export function TradeTicket({ view }: { view: PairView }) {
  const { connected } = useWallet();
  const { setVisible } = useWalletModal();
  const { usdc } = useMarketData();
  const { run, busy, publicKey, connection } = useWalletTx();
  const [link] = useState(tradeLink);
  const [branch, setBranch] = useState<Side>(link?.world ?? "yes");
  const [side, setSide] = useState<Side>(link?.side ?? "yes");
  // Devnet demo pools are seeded from a rate-limited faucet, so start with a stake that fits them.
  const [amountText, setAmountText] = useState(link?.amount ?? (CLUSTER === "devnet" ? "10" : "100"));
  const [slippageBps, setSlippageBps] = useState(100);
  /** Which order (world, side, size) the user confirmed a large price impact for. */
  const [ack, setAck] = useState<string | null>(null);
  const ticketRef = useRef<HTMLElement>(null);

  // Opened from a trade link: bring the filled-in ticket into view.
  useEffect(() => {
    if (link) ticketRef.current?.scrollIntoView({ block: "center" });
  }, [link]);

  const amount = parseUsdc(amountText);
  const market = branchMarket(view, branch);
  const quote = useMemo(
    () => quoteTrade(view, { branch, side, amount, slippageBps }),
    [view, branch, side, amount, slippageBps]
  );
  const open = view.status === "open";
  const pYes = market ? (branch === "yes" ? view.prices.pBGivenA : view.prices.pBGivenNotA) ?? 0.5 : 0.5;
  const insufficient = usdc !== null && BigInt(amount) > usdc;
  const branchWord = branch === "yes" ? "happens" : "doesn’t happen";
  const sideWord = side.toUpperCase();
  const otherWord = side === "yes" ? "NO" : "YES";

  // Price impact: warn, ask for an explicit confirm, or refuse an order that can't profit (see lib/flows).
  const impact = quote && quote.sharesOut > 0 ? priceImpactPp(quote) : 0;
  const level = quote && quote.sharesOut > 0 ? impactLevel(quote) : "ok";
  const room = quote && quote.sharesOut > 0 ? roomUsed(quote) : 0;
  const upside = quote ? quote.payoutIfRight - amount : 0;
  const closesIn = secondsToClose(view);
  const suggested = useMemo(() => {
    if (!quote || quote.sharesOut === 0 || impactLevel(quote) === "ok") return 0;
    return maxCalmStake(view, { branch, side, slippageBps }, amount);
  }, [quote, view, branch, side, slippageBps, amount]);
  const ackKey = `${branch}:${side}:${amount}`;
  const needsAck = level === "confirm" && ack !== ackKey;

  const submit = async () => {
    if (!publicKey) return setVisible(true);
    await run(async () => [(await buildTrade(connection, view, publicKey, { branch, side, amount, slippageBps })).step], {
      title: `Buy B ${sideWord} if A ${branch === "yes" ? "YES" : "NO"} · ${usd(amount)}`,
      card: view.pair.pairId,
    });
  };

  let cta = `Buy B ${sideWord} · if A ${branch === "yes" ? "YES" : "NO"}`;
  if (!connected) cta = "Connect wallet";
  else if (!open) cta = "Trading closed";
  else if (amount === 0) cta = "Enter an amount";
  else if (insufficient) cta = "Insufficient USDC";
  else if (level === "blocked") cta = "This order can’t profit";
  else if (level === "confirm") cta = needsAck ? "Confirm the risk above" : `Buy anyway · ${usd(amount)}`;

  if (!open) {
    const reason =
      view.status === "setup"
        ? "This pair is still being set up by its creator."
        : view.status === "awaiting_a"
          ? "Trading has closed. Waiting for the markets to be resolved."
          : `A resolved ${view.status === "a_yes" ? "YES" : "NO"}. Claims are under Your position.`;
    return (
      <section id="trade" ref={ticketRef} className=" scroll-mt-20 border border-line bg-panel">
        <header className="flex h-9 items-center border-b border-line px-4">
          <h2 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Trade</h2>
        </header>
        <p className="p-3 text-muted">{reason}</p>
      </section>
    );
  }

  return (
    <section id="trade" ref={ticketRef} className=" scroll-mt-20 border border-line bg-panel">
      <header className="flex h-9 items-center border-b border-line px-4">
        <h2 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Trade</h2>
      </header>
      <div className="space-y-3 p-3">
        <div>
          <div className="kicker mb-1.5">Your world</div>
          <Segmented
            value={branch}
            onChange={setBranch}
            options={[
              { value: "yes", label: <span className={branch === "yes" ? "" : "text-world-a"}>If A happens</span> },
              { value: "no", label: <span className={branch === "no" ? "" : "text-world-n"}>If A doesn’t</span> },
            ]}
          />
        </div>
        <div>
          <div className="kicker mb-1.5">Your view on B</div>
          <Segmented
            value={side}
            onChange={setSide}
            options={[
              { value: "yes", label: <span className="tabular-nums">B Yes {pct(pYes)}</span>, tone: "yes" },
              { value: "no", label: <span className="tabular-nums">B No {pct(1 - pYes)}</span>, tone: "no" },
            ]}
          />
        </div>
        <div>
          <div className="mb-1 flex items-baseline justify-between text-[12px]">
            <span className="kicker">Stake</span>
            {usdc !== null && (
              <button type="button" className="text-faint tabular-nums hover:text-fg" onClick={() => setAmountText((Number(usdc) / 1e6).toFixed(2))}>
                Balance {usd(usdc)}
              </button>
            )}
          </div>
          <div className="relative">
            <input
              inputMode="decimal"
              aria-label="Stake in USDC"
              className={cx(inputClass, "h-10 pr-14 text-[15px]")}
              value={amountText}
              onChange={(e) => setAmountText(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="0.00"
            />
            <span className="pointer-events-none absolute right-3 top-2.5 text-[12px] text-faint">USDC</span>
          </div>
        </div>

        <div className=" border border-line bg-bg px-2.5 py-2 text-[12.5px]">
          <Row label="Avg price / share" value={quote && quote.sharesOut > 0 ? price(quote.avgPrice) : "—"} />
          <Row label="Shares" value={quote ? qty(quote.sharesOut) : "—"} />
          <Row
            label={`Pays if A ${branchWord}, B ${sideWord}`}
            strong
            value={quote ? <>{usd(quote.payoutIfRight)} <span className={quote.payoutIfRight > amount ? "text-yes" : "text-no"}>{usd(quote.payoutIfRight - amount, { sign: true })}</span></> : "—"}
          />
          <Row label={`If A ${branchWord}, B ${otherWord}`} value={quote ? `−${usd(amount)}` : "—"} tone={quote ? "no" : undefined} />
          <Row label={`If A ${branch === "yes" ? "doesn’t happen" : "happens"}`} value={quote ? `${usd(amount)} refunded` : "—"} />
          <div className="my-1.5 border-t border-line" />
          <Row label="PREDICT fee (2%)" value={quote ? usd(quote.fee) : "—"} tone="muted" />
          <div className="flex items-baseline justify-between gap-3 py-[3px]">
            <span className="text-muted">Price impact</span>
            <span className={cx("text-right tabular-nums", level === "ok" ? "text-muted" : level === "caution" ? "text-warn" : "text-no")}>
              {quote ? (
                <>
                  {pct(quote.priceBefore)} → {pct(quote.priceAfter)}
                  {quote.sharesOut > 0 && <span className="ml-1.5 text-[11px]">+{impact.toFixed(1)} pp</span>}
                </>
              ) : (
                "—"
              )}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-[3px]">
            <span className="text-muted">Max slippage</span>
            <span className="flex gap-1">
              {SLIPPAGE.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSlippageBps(s)}
                  aria-pressed={s === slippageBps}
                  className={cx(" px-1.5 text-[11.5px] tabular-nums", s === slippageBps ? "bg-raised text-fg ring-1 ring-line-strong" : "text-faint hover:text-fg")}
                >
                  {(s / 100).toFixed(1)}%
                </button>
              ))}
            </span>
          </div>
        </div>

        {connected && quote && level !== "ok" && (
          <div className={cx("border px-3 py-2.5 text-[12.5px] leading-relaxed", level === "caution" ? "border-warn/45 bg-warn/[0.06]" : "border-no/45 bg-no/[0.06]")}>
            <div className={cx("font-mono text-[10px] uppercase tracking-[0.14em]", level === "caution" ? "text-warn" : "text-no")}>
              {level === "blocked" ? "Even a win loses money" : level === "confirm" ? "Your order moves this market" : "Large order for this pool"}
            </div>
            <p className="mt-1.5 text-muted">
              It moves B {sideWord} from {pct(quote.priceBefore)} to {pct(quote.priceAfter)} (+{impact.toFixed(1)} pp
              {room >= 0.2 && <>, {(room * 100).toFixed(0)}% of the way to 100%</>}). This pool is small next to your order, so you pay{" "}
              {price(quote.avgPrice)} a share on average
              {level === "blocked" ? <>, and a share pays at most $1. If B is {sideWord} you get back {usd(quote.payoutIfRight)} for {usd(amount)}.</> : "."}
              {level === "confirm" && (
                <>
                  {" "}That is <span className="text-fg">{usd(upside, { sign: true })}</span> ({((upside / amount) * 100).toFixed(1)}%) if B is {sideWord}, against{" "}
                  <span className="text-no">−{usd(amount)}</span> (−100%) if B is {otherWord}.
                </>
              )}
              {closesIn > 0 && closesIn < 3600 && <> Trading closes in {duration(closesIn)}.</>}
            </p>
            {suggested > 0 && suggested < amount && (
              <button type="button" onClick={() => setAmountText((suggested / 1e6).toFixed(2))} className="u-link mt-2 text-[12px] text-fg">
                Use {usd(suggested)} instead · a size this pool can take
              </button>
            )}
            {level === "confirm" && (
              <button
                type="button"
                role="checkbox"
                aria-checked={!needsAck}
                onClick={() => setAck(needsAck ? ackKey : null)}
                className="mt-2.5 flex w-full items-start gap-2.5 border-t border-line pt-2.5 text-left text-[12px] text-fg"
              >
                <span className={cx("mt-[2px] grid h-3.5 w-3.5 shrink-0 place-items-center border", needsAck ? "border-line-strong" : "border-no bg-no")}>
                  {!needsAck && <span className="h-1.5 w-1.5 bg-panel" />}
                </span>
                <span>
                  I understand this order moves the price {impact.toFixed(1)} pp and I lose {usd(amount)} if B is {otherWord}.
                </span>
              </button>
            )}
          </div>
        )}

        <Button
          variant={connected && open ? (side === "yes" ? "yes" : "no") : "primary"}
          size="lg"
          className="w-full"
          disabled={busy || (connected && (!open || amount === 0 || insufficient || !quote?.sharesOut || needsAck || level === "blocked"))}
          onClick={submit}
        >
          {busy ? "Waiting for wallet…" : cta}
        </Button>

        <p className="text-[11.5px] leading-relaxed text-faint">
          Your USDC is escrowed as cA_YES + cA_NO. The cA_{branch === "yes" ? "YES" : "NO"} side buys B on the PREDICT pm-AMM; the
          cA_{branch === "yes" ? "NO" : "YES"} side is held for you and redeems 1:1 if A {branch === "yes" ? "doesn’t happen" : "happens"}.
        </p>
      </div>
    </section>
  );
}
