import type { CSSProperties, ReactNode } from "react";
import { Reveal } from "../Reveal";

const STEPS: { no: string; title: string; who: string; body: ReactNode; glyph: ReactNode }[] = [
  {
    no: "01",
    title: "Split",
    who: "sequitur::split",
    body: (
      <>
        Your N USDC goes into the pair’s vault. The escrow mints N <b className="font-medium text-world-a">cA_YES</b> and N{" "}
        <b className="font-medium text-world-n">cA_NO</b>: one token for each world. Together they are always worth exactly N USDC.
      </>
    ),
    glyph: (
      <svg viewBox="0 0 160 70" className="h-[70px] w-full" aria-hidden>
        <rect x="6" y="24" width="36" height="22" fill="none" stroke="var(--color-fg)" strokeOpacity="0.6" />
        <text x="24" y="38.5" textAnchor="middle" fontSize="8.5" fill="var(--color-fg)" fontFamily="var(--font-mono)">USDC</text>
        <path d="M42 35 H70" stroke="var(--color-fg)" strokeOpacity="0.6" />
        <rect x="66" y="31" width="8" height="8" transform="rotate(45 70 35)" fill="var(--color-fg)" />
        <path d="M70 35 L88 17 H150" stroke="var(--color-world-a)" fill="none" />
        <path d="M70 35 L88 53 H150" stroke="var(--color-world-n)" fill="none" strokeDasharray="4 3" />
        <text x="96" y="12" fontSize="8.5" fill="var(--color-world-a)" fontFamily="var(--font-mono)">cA_YES</text>
        <text x="96" y="66" fontSize="8.5" fill="var(--color-world-n)" fontFamily="var(--font-mono)">cA_NO</text>
      </svg>
    ),
  },
  {
    no: "02",
    title: "Swap",
    who: "pm_amm::swap",
    body: (
      <>
        Your world’s token buys B on the <b className="font-medium text-fg">official PREDICT pm-AMM</b>, in the branch market that
        uses that token as collateral. PREDICT prices it and charges its 2% fee on this leg only.
      </>
    ),
    glyph: (
      <svg viewBox="0 0 160 70" className="h-[70px] w-full" aria-hidden>
        <path d="M4 35 H52" stroke="var(--color-world-a)" />
        <text x="6" y="28" fontSize="8.5" fill="var(--color-world-a)" fontFamily="var(--font-mono)">cA_YES</text>
        <rect x="52" y="16" width="56" height="38" fill="var(--color-world-a)" fillOpacity="0.07" stroke="var(--color-world-a)" strokeOpacity="0.7" />
        <text x="80" y="32" textAnchor="middle" fontSize="8" fill="var(--color-world-a)" fontFamily="var(--font-mono)" letterSpacing="0.08em">B | A</text>
        <text x="80" y="45" textAnchor="middle" fontSize="8" fill="var(--color-muted)" fontFamily="var(--font-mono)">pm-AMM</text>
        <path d="M108 35 H156" stroke="var(--color-fg)" strokeOpacity="0.7" />
        <text x="112" y="28" fontSize="8.5" fill="var(--color-fg)" fontFamily="var(--font-mono)">B shares</text>
      </svg>
    ),
  },
  {
    no: "03",
    title: "Hold",
    who: "your wallet",
    body: (
      <>
        The other world’s token is never traded. It sits in your wallet as the <b className="font-medium text-fg">refund leg</b>. No
        fee, no price risk: it redeems 1:1 for USDC if your world doesn’t happen.
      </>
    ),
    glyph: (
      <svg viewBox="0 0 160 70" className="h-[70px] w-full" aria-hidden>
        <path d="M4 35 H104" stroke="var(--color-world-n)" strokeDasharray="4 3" />
        <text x="6" y="28" fontSize="8.5" fill="var(--color-world-n)" fontFamily="var(--font-mono)">cA_NO</text>
        <path d="M112 14 H104 V56 H112" fill="none" stroke="var(--color-fg)" strokeOpacity="0.6" />
        <path d="M148 14 H156 V56 H148" fill="none" stroke="var(--color-fg)" strokeOpacity="0.6" />
        <text x="130" y="38" textAnchor="middle" fontSize="8" fill="var(--color-muted)" fontFamily="var(--font-mono)">held</text>
      </svg>
    ),
  },
  {
    no: "04",
    title: "Settle",
    who: "sequitur::redeem",
    body: (
      <>
        Market A resolves and decides which token is worth $1. If your world happened, your B shares pay out when B resolves. If not,
        your held token redeems: <b className="font-medium text-fg">100% of the stake back</b>.
      </>
    ),
    glyph: (
      <svg viewBox="0 0 160 70" className="h-[70px] w-full" aria-hidden>
        <path d="M6 35 H50" stroke="var(--color-fg)" strokeOpacity="0.6" />
        <rect x="46" y="31" width="8" height="8" transform="rotate(45 50 35)" fill="var(--color-fg)" />
        <path d="M50 35 L68 17 H150" stroke="var(--color-world-a)" strokeWidth="1.6" fill="none" />
        <path d="M50 35 L68 53 H150" stroke="var(--color-world-n)" strokeOpacity="0.35" fill="none" strokeDasharray="4 3" />
        <text x="76" y="12" fontSize="8.5" fill="var(--color-world-a)" fontFamily="var(--font-mono)">A → YES · pays</text>
        <text x="76" y="66" fontSize="8.5" fill="var(--color-faint)" fontFamily="var(--font-mono)" textDecoration="line-through">cA_NO void</text>
      </svg>
    ),
  },
];

export function MechanismFigure() {
  return (
    <Reveal className="border border-line bg-sheet/80">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <span className="kicker">Fig. 1 · One trade, one transaction</span>
        <span className="kicker text-muted">$N on “B yes, if A happens”</span>
      </div>
      <ol className="grid sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <li
            key={s.no}
            className="step-lit border-line px-5 pb-6 pt-5 max-lg:border-b sm:[&:nth-child(odd)]:border-r lg:border-r lg:last:border-r-0"
            style={{ "--d": i } as CSSProperties}
          >
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[11px] text-world-a">{s.no}</span>
              <span className="font-mono text-[10.5px] text-faint">{s.who}</span>
            </div>
            <div className="mt-4">{s.glyph}</div>
            <h3 className="mt-4 text-[20px] font-light tracking-[-0.02em]">{s.title}</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="grid border-t border-line lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <pre className="overflow-x-auto px-5 py-4 font-mono text-[11.5px] leading-[1.75] text-muted lg:border-r lg:border-line">
          <span className="text-faint">{"// one transaction, signed once"}</span>
          {"\n"}
          <span className="text-fg">tx</span> {"{"}
          {"\n  "}
          <span className="text-faint">ata::create_idempotent</span> cA_YES, cA_NO, B_YES
          {"\n  "}
          <span className="text-fg">sequitur::split</span>(<span className="text-world-a">100_000000</span>)
          <span className="text-faint">{"   // +100 cA_YES  +100 cA_NO"}</span>
          {"\n  "}
          <span className="text-fg">pm_amm::swap</span>(UsdcToYes, <span className="text-world-a">100_000000</span>, min_out)
          <span className="text-faint">{"  // on B|A"}</span>
          {"\n"}
          {"}"}
          <span className="text-faint">{"  // 100 cA_NO stay in your wallet"}</span>
        </pre>
        <div className="space-y-2.5 px-5 py-4 text-[13px] leading-relaxed text-muted">
          <p>
            <span className="text-fg">Atomic.</span> Split and swap succeed together or not at all. A price that moved past your
            slippage limit reverts the whole transaction, and your USDC never leaves the wallet.
          </p>
          <p>
            <span className="text-fg">Unwind while trading is open.</span> Matching cA_YES + cA_NO merge back into USDC at any time before A
            resolves; closing a position sells your shares and merges what’s left back into USDC.
          </p>
        </div>
      </div>
    </Reveal>
  );
}
