"use client";

// Phone "More": everything the desktop header, footer and wallet menu carry, as plain rows.
import { TourGlyph, startTour } from "../Tour";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { CLUSTER, explorerAddress, SEQUITUR_PROGRAM_ID } from "../../lib/config";
import { shortAddr, usd } from "../../lib/format";
import { hasPosition } from "../../lib/pairs";
import { useFaucet } from "../../hooks/useFaucet";
import { useHoldings } from "../../hooks/useHoldings";
import { usePortfolioPnl } from "../../hooks/usePortfolioPnl";
import { NavGlyph, StatusMark, ThemeGlyph } from "../glyphs";
import { ForkGlyph } from "../Logo";
import { useMarketData } from "../Providers";
import { setTheme, useTheme } from "../ThemeToggle";
import { cx } from "../ui";
import { ListRow, RowGroup, usePhoneOnly } from "./MobileKit";

const CLUSTER_LABEL = { localnet: "Localnet", devnet: "Devnet", mainnet: "Mainnet" } as const;

function Mark({ children }: { children: string }) {
  return <span className="font-mono text-[11px] uppercase text-fg">{children}</span>;
}

export function MoreView() {
  usePhoneOnly();
  const { publicKey, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const { views, usdc, sol } = useMarketData();
  const { holdings } = useHoldings(views);
  const { pnl } = usePortfolioPnl(views, holdings);
  const faucet = useFaucet();
  const theme = useTheme();
  const count = holdings ? [...holdings.values()].filter(hasPosition).length : 0;
  const program = SEQUITUR_PROGRAM_ID.toBase58();

  return (
    <div className="space-y-6 desk:hidden">
      <div>
        <div className="kicker">Account &amp; help</div>
        <h1 className="display mt-3 text-[34px] leading-none">
          More<span className="serif-i text-world-a">.</span>
        </h1>
      </div>

      <RowGroup>
        {publicKey ? (
          <ListRow
            href="/portfolio"
            icon={<ForkGlyph size={18} />}
            title={<span className="font-mono text-[14px]">{shortAddr(publicKey.toBase58(), 5)}</span>}
            line={
              <>
                {usdc !== null ? `${usd(usdc)} USDC` : "…"}
                {sol !== null && ` · ${sol.toFixed(3)} SOL`}
                {` · ${count} position${count === 1 ? "" : "s"}`}
                {pnl && ` · ${pnl.total.pnl >= 0 ? "+" : "−"}${usd(Math.abs(pnl.total.pnl))}`}
              </>
            }
          />
        ) : (
          <ListRow onClick={() => setVisible(true)} icon={<ForkGlyph size={18} />} title="Connect a wallet" line="Phantom, Solflare or a free test wallet" />
        )}
      </RowGroup>

      <div data-tour="more-do">
      <RowGroup title="Do">
        <ListRow href="/launch" icon={<NavGlyph name="launch" />} title="Launch a pair" line="Pair two events, or condition on a Pyth price" />
        {faucet.available && (
          <ListRow
            onClick={faucet.claim}
            disabled={faucet.busy}
            icon={faucet.busy ? <StatusMark state="pending" /> : <Mark>$</Mark>}
            title={faucet.busy ? "Requesting test funds…" : "Get test USDC"}
            line={CLUSTER === "devnet" ? "Test USDC and SOL for fees, up to once an hour" : "Test USDC and SOL for fees"}
          />
        )}
        <ListRow
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          icon={<ThemeGlyph theme={theme} />}
          title="Appearance"
          line={theme === "dark" ? "Dark. Tap for light." : "Light. Tap for dark."}
        />
      </RowGroup>
      </div>

      <RowGroup title="Learn">
        <div data-tour="tour-row">
          <ListRow onClick={startTour} icon={<TourGlyph />} title="Take the tour" line="A one minute walk through the app" />
        </div>
        <ListRow href="/" icon={<NavGlyph name="today" />} title="How Sequitur works" line="Two worlds, one stake, a full refund if A misses" />
        <ListRow href="/docs" icon={<Mark>Doc</Mark>} title="Docs" line="Every route, fee, limit and how to self-host" />
        <ListRow href="/#autopilot" icon={<NavGlyph name="markets" />} title="Autopilot" line="The keeper and the Pyth resolver, live" />
        <ListRow href="/#faq" icon={<Mark>?</Mark>} title="Questions" line="Who resolves, who sets prices, what can go wrong" />
      </RowGroup>

      {publicKey && (
        <RowGroup title="Wallet">
          <ListRow onClick={() => setVisible(true)} icon={<NavGlyph name="more" />} title="Change wallet" line="Pick another wallet" />
          <ListRow onClick={() => void disconnect()} icon={<Mark>×</Mark>} title="Disconnect" line="Disconnect this wallet from the app" />
        </RowGroup>
      )}

      <footer className="space-y-2 pb-2 pt-2 text-center text-[12px] text-faint">
        <div className={cx("font-mono text-[10.5px] uppercase tracking-[0.12em]", CLUSTER === "mainnet" ? "text-no" : "text-warn")}>
          {CLUSTER_LABEL[CLUSTER]} · {CLUSTER === "mainnet" ? "real funds" : "test funds, no value"}
        </div>
        <div>
          <a href={explorerAddress(program)} target="_blank" rel="noreferrer" className="u-link font-mono">
            Program {shortAddr(program)}
          </a>
          <span className="mx-2">·</span>
          <Link href="/" className="u-link">
            Sequitur home
          </Link>
        </div>
      </footer>
    </div>
  );
}
