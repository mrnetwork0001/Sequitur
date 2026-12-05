"use client";

import { useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { buildTrade, quoteTrade, branchMarket } from "../lib/flows";
import { pct, price, qty, usd, parseUsdc } from "../lib/format";
import type { PairView } from "../lib/pairs";
import type { Side } from "../lib/predict";
import { useWalletTx } from "../hooks/useWalletTx";
import { useMarketData } from "./Providers";
import { Button, Row, Segmented, cx, inputClass } from "./ui";

const SLIPPAGE = [50, 100, 200];

export function TradeTicket({ view }: { view: PairView }) {
  const { connected } = useWallet();
  const { setVisible } = useWalletModal();
  const { usdc } = useMarketData();
  const { run, busy, publicKey, connection } = useWalletTx();
  const [branch, setBranch] = useState<Side>("yes");
  const [side, setSide] = useState<Side>("yes");
  const [amountText, setAmountText] = useState("100");
  const [slippageBps, setSlippageBps] = useState(100);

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

  const submit = async () => {
    if (!publicKey) return setVisible(true);
    await run(async () => [(await buildTrade(connection, view, publicKey, { branch, side, amount, slippageBps })).step], {
      title: `Buy B ${sideWord} if A ${branch === "yes" ? "YES" : "NO"} · ${usd(amount)}`,
    });
  };

  let cta = `Buy B ${sideWord} · if A ${branch === "yes" ? "YES" : "NO"}`;
  if (!connected) cta = "Connect wallet";
  else if (!open) cta = "Trading closed";
  else if (amount === 0) cta = "Enter an amount";
  else if (insufficient) cta = "Insufficient USDC";

  if (!open) {
    const reason =
      view.status === "setup"
        ? "This pair is still being set up by its creator."
        : view.status === "awaiting_a"
          ? "Trading has closed. Waiting for the markets to be resolved."
          : `A resolved ${view.status === "a_yes" ? "YES" : "NO"}. Claims are under Your position.`;
    return (
      <section className=" border border-line bg-panel">
        <header className="flex h-9 items-center border-b border-line px-4">
          <h2 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">Trade</h2>
        </header>
        <p className="p-3 text-muted">{reason}</p>
      </section>
    );
  }

  return (
    <section className=" border border-line bg-panel">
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
            value={quote ? <>{usd(quote.payoutIfRight)} <span className="text-yes">{usd(quote.payoutIfRight - amount, { sign: true })}</span></> : "—"}
          />
          <Row label={`If A ${branch === "yes" ? "doesn’t happen" : "happens"}`} value={quote ? `${usd(amount)} refunded` : "—"} />
          <div className="my-1.5 border-t border-line" />
          <Row label="PREDICT fee (2%)" value={quote ? usd(quote.fee) : "—"} tone="muted" />
          <Row label="Price impact" value={quote ? `${pct(quote.priceBefore)} → ${pct(quote.priceAfter)}` : "—"} tone="muted" />
          <div className="flex items-baseline justify-between gap-3 py-[3px]">
            <span className="text-muted">Max slippage</span>
            <span className="flex gap-1">
              {SLIPPAGE.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSlippageBps(s)}
                  className={cx(" px-1.5 text-[11.5px] tabular-nums", s === slippageBps ? "bg-raised text-fg ring-1 ring-line-strong" : "text-faint hover:text-fg")}
                >
                  {(s / 100).toFixed(1)}%
                </button>
              ))}
            </span>
          </div>
        </div>

        <Button
          variant={connected && open ? (side === "yes" ? "yes" : "no") : "primary"}
          size="lg"
          className="w-full"
          disabled={busy || (connected && (!open || amount === 0 || insufficient || !quote?.sharesOut))}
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
