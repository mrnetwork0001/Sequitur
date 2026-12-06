// Official marks for the "Built on" strip. Solana and Anchor are drawn inline so they
// follow the theme; the rest are the projects' published icons in /public/logos.
import type { ReactNode } from "react";

export function SolanaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id="sol-grad" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="0.5" stopColor="#5497D5" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <path fill="url(#sol-grad)" d="m23.8764 18.0313-3.962 4.1393a.9201.9201 0 0 1-.306.2106.9407.9407 0 0 1-.367.0742H.4599a.4689.4689 0 0 1-.2522-.0733.4513.4513 0 0 1-.1696-.1962.4375.4375 0 0 1-.0314-.2545.4438.4438 0 0 1 .117-.2298l3.9649-4.1393a.92.92 0 0 1 .3052-.2102.9407.9407 0 0 1 .3658-.0746H23.54a.4692.4692 0 0 1 .2523.0734.4531.4531 0 0 1 .1697.196.438.438 0 0 1 .0313.2547.4442.4442 0 0 1-.1169.2297zm-3.962-8.3355a.9202.9202 0 0 0-.306-.2106.941.941 0 0 0-.367-.0742H.4599a.4687.4687 0 0 0-.2522.0734.4513.4513 0 0 0-.1696.1961.4376.4376 0 0 0-.0314.2546.444.444 0 0 0 .117.2297l3.9649 4.1394a.9204.9204 0 0 0 .3052.2102c.1154.049.24.0744.3658.0746H23.54a.469.469 0 0 0 .2523-.0734.453.453 0 0 0 .1697-.1961.4382.4382 0 0 0 .0313-.2546.4444.4444 0 0 0-.1169-.2297zM.46 6.7225h18.7815a.9411.9411 0 0 0 .367-.0742.9202.9202 0 0 0 .306-.2106l3.962-4.1394a.4442.4442 0 0 0 .117-.2297.4378.4378 0 0 0-.0314-.2546.453.453 0 0 0-.1697-.196.469.469 0 0 0-.2523-.0734H4.7596a.941.941 0 0 0-.3658.0745.9203.9203 0 0 0-.3052.2102L.1246 5.9687a.4438.4438 0 0 0-.1169.2295.4375.4375 0 0 0 .0312.2544.4512.4512 0 0 0 .1692.196.4689.4689 0 0 0 .2518.0739z" />
    </svg>
  );
}

export function AnchorMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 108 108" className={className} aria-hidden>
      <path fill="currentColor" d="M64 22C64 16.4772 59.5228 12 54 12C48.4772 12 44 16.4772 44 22C44 27.5228 48.4772 32 54 32C59.5228 32 64 27.5228 64 22ZM76 22C76 32.0701 69.2339 40.5591 60 43.1709V95.5703C80.3535 92.6587 96 75.1586 96 54H108C108 83.8234 83.8234 108 54 108C24.1766 108 0 83.8234 0 54H12C12 75.1586 27.6465 92.6587 48 95.5703V43.1709C38.7661 40.5591 32 32.0701 32 22C32 9.84974 41.8497 0 54 0C66.1503 0 76 9.84974 76 22Z" />
    </svg>
  );
}

function Img({ src, className }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" aria-hidden className={className} />;
}

export const BUILT_ON: { name: string; href: string; mark: (cls: string) => ReactNode }[] = [
  { name: "Solana", href: "https://solana.com", mark: (c) => <SolanaMark className={c} /> },
  { name: "PREDICT pm-AMM", href: "https://predict-pm-amm.dev", mark: (c) => <Img src="/logos/predict.png" className={`${c} rounded-[3px]`} /> },
  { name: "Pyth", href: "https://www.pyth.network", mark: (c) => <Img src="/logos/pyth.png" className={`${c} rounded-[4px]`} /> },
  { name: "USDC", href: "https://www.circle.com/usdc", mark: (c) => <Img src="/logos/usdc.png" className={c} /> },
  { name: "Anchor 0.31", href: "https://www.anchor-lang.com", mark: (c) => <AnchorMark className={c} /> },
  { name: "Phantom", href: "https://phantom.com", mark: (c) => <Img src="/logos/phantom.svg" className={`${c} rounded-[4px]`} /> },
  { name: "Solflare", href: "https://solflare.com", mark: (c) => <Img src="/logos/solflare.svg" className={`${c} rounded-[4px]`} /> },
];
