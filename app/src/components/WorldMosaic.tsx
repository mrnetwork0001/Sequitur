import { pct, pp } from "../lib/format";

/**
 * The two worlds as areas. The sheet is split by P(A): the left column is the
 * world where A happens (ember), the right the world where it doesn't (tide,
 * dashed). Each column is filled to its B price, so the shaded area is the
 * implied P(B) and the step between the two fills is the lift.
 */
export function WorldMosaic({
  pA,
  pBA,
  pBNA,
  pB = null,
  height = 220,
  compact = false,
  className,
}: {
  pA: number;
  pBA: number;
  pBNA: number;
  pB?: number | null;
  height?: number;
  compact?: boolean;
  className?: string;
}) {
  const W = 600;
  const H = height;
  const padT = compact ? 18 : 26;
  const padB = compact ? 20 : 26;
  const padL = 34;
  const padR = compact ? 8 : 70;
  const iw = W - padL - padR;
  const ih = H - padT - padB;
  const clamp = (v: number) => Math.max(0.02, Math.min(0.98, v));
  const a = clamp(pA);
  const wa = iw * a;
  const yOf = (p: number) => padT + ih * (1 - p);
  const implied = pA * pBA + (1 - pA) * pBNA;
  const lift = pBA - pBNA;
  const xA = padL;
  const xN = padL + wa;
  const midA = xA + wa / 2;
  const midN = xN + (iw - wa) / 2;
  const liftX = xN;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className ?? "h-auto w-full"} role="img" aria-label={`P(A) ${pct(pA)}, B if A ${pct(pBA)}, B if not A ${pct(pBNA)}, implied P(B) ${pct(implied)}`}>
      <defs>
        <pattern id="hatch-n" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-world-n)" strokeOpacity="0.45" strokeWidth="1" />
        </pattern>
      </defs>

      {/* y axis ticks */}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={padL} x2={padL + iw} y1={yOf(t)} y2={yOf(t)} stroke="var(--color-line)" strokeWidth="1" />
          <text x={padL - 8} y={yOf(t)} textAnchor="end" dominantBaseline="middle" fontSize="10" fill="var(--color-faint)" fontFamily="var(--font-mono)">
            {Math.round(t * 100)}
          </text>
        </g>
      ))}

      {/* world A column */}
      <rect x={xA} y={padT} width={wa} height={ih} fill="none" stroke="var(--color-world-a)" strokeOpacity="0.5" />
      <rect x={xA} y={yOf(pBA)} width={wa} height={ih * pBA} fill="var(--color-world-a)" fillOpacity="0.2" />
      <line x1={xA} x2={xA + wa} y1={yOf(pBA)} y2={yOf(pBA)} stroke="var(--color-world-a)" strokeWidth="1.5" />

      {/* world ¬A column */}
      <rect x={xN} y={padT} width={iw - wa} height={ih} fill="none" stroke="var(--color-world-n)" strokeOpacity="0.55" strokeDasharray="4 4" />
      <rect x={xN} y={yOf(pBNA)} width={iw - wa} height={ih * pBNA} fill="url(#hatch-n)" />
      <line x1={xN} x2={padL + iw} y1={yOf(pBNA)} y2={yOf(pBNA)} stroke="var(--color-world-n)" strokeWidth="1.5" strokeDasharray="5 4" />

      {/* implied P(B) */}
      <line x1={padL} x2={padL + iw} y1={yOf(implied)} y2={yOf(implied)} stroke="var(--color-fg)" strokeOpacity="0.7" strokeDasharray="1 3" />
      {!compact && (
        <text x={padL + iw + 8} y={yOf(implied)} dominantBaseline="middle" fontSize="10.5" fill="var(--color-fg)" fontFamily="var(--font-mono)">
          P(B) {pct(implied, 0)}
        </text>
      )}
      {!compact && pB !== null && (
        <g>
          <line x1={padL + iw} x2={padL + iw + 6} y1={yOf(pB)} y2={yOf(pB)} stroke="var(--color-muted)" />
          <text x={padL + iw + 8} y={yOf(pB) + (Math.abs(pB - implied) < 0.06 ? 13 : 0)} dominantBaseline="middle" fontSize="10.5" fill="var(--color-muted)" fontFamily="var(--font-mono)">
            direct {pct(pB, 0)}
          </text>
        </g>
      )}

      {/* lift bracket on the boundary */}
      {Math.abs(lift) > 0.01 && (
        <g>
          <line x1={liftX} x2={liftX} y1={yOf(Math.max(pBA, pBNA))} y2={yOf(Math.min(pBA, pBNA))} stroke="var(--color-fg)" strokeWidth="2" />
          <line x1={liftX - 4} x2={liftX + 4} y1={yOf(pBA)} y2={yOf(pBA)} stroke="var(--color-fg)" />
          <line x1={liftX - 4} x2={liftX + 4} y1={yOf(pBNA)} y2={yOf(pBNA)} stroke="var(--color-fg)" />
          <rect x={liftX + 6} y={(yOf(pBA) + yOf(pBNA)) / 2 - 9} width={compact ? 54 : 62} height={18} fill="var(--color-bg)" />
          <text x={liftX + 10} y={(yOf(pBA) + yOf(pBNA)) / 2} dominantBaseline="middle" fontSize={compact ? 10 : 11} fill="var(--color-fg)" fontFamily="var(--font-mono)">
            {pp(lift, 0)}
          </text>
        </g>
      )}

      {/* column labels */}
      <text x={midA} y={padT - 9} textAnchor="middle" fontSize="10" fill="var(--color-world-a)" fontFamily="var(--font-mono)" letterSpacing="0.08em">
        {wa > 110 ? `A HAPPENS · ${pct(pA, 0)}` : pct(pA, 0)}
      </text>
      <text x={midN} y={padT - 9} textAnchor="middle" fontSize="10" fill="var(--color-world-n)" fontFamily="var(--font-mono)" letterSpacing="0.08em">
        {iw - wa > 110 ? `A DOESN’T · ${pct(1 - pA, 0)}` : pct(1 - pA, 0)}
      </text>
      <text x={midA} y={H - padB + 15} textAnchor="middle" fontSize="10.5" fill="var(--color-world-a)" fontFamily="var(--font-mono)">
        B|A {pct(pBA, 0)}
      </text>
      <text x={midN} y={H - padB + 15} textAnchor="middle" fontSize="10.5" fill="var(--color-world-n)" fontFamily="var(--font-mono)">
        B|¬A {pct(pBNA, 0)}
      </text>
    </svg>
  );
}
