// Display formatting. Amounts are raw 6-decimal units unless noted.
const DECIMALS = 1_000_000;

export function usd(raw: number | bigint, opts: { sign?: boolean; compact?: boolean } = {}) {
  const v = Number(raw) / DECIMALS;
  const abs = Math.abs(v);
  let body: string;
  if (opts.compact && abs >= 10_000) {
    body = abs >= 1_000_000 ? `${(abs / 1_000_000).toFixed(2)}M` : `${(abs / 1_000).toFixed(1)}k`;
  } else {
    body = abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const sign = v < 0 ? "−" : opts.sign && v > 0 ? "+" : "";
  return `${sign}$${body}`;
}

/** Token quantity (shares, cA tokens). */
export function qty(raw: number | bigint, digits = 2) {
  return (Number(raw) / DECIMALS).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function pct(p: number | null | undefined, digits = 1) {
  if (p === null || p === undefined || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(digits)}%`;
}

/** Percentage-point difference, signed. */
export function pp(d: number | null | undefined, digits = 1) {
  if (d === null || d === undefined || !Number.isFinite(d)) return "—";
  const v = d * 100;
  const sign = v > 0.05 ? "+" : v < -0.05 ? "−" : "";
  return `${sign}${Math.abs(v).toFixed(digits)} pp`;
}

/** Price of a $1 share. */
export function price(p: number) {
  return `$${p.toFixed(3)}`;
}

export function duration(seconds: number) {
  if (seconds <= 0) return "Closed";
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${seconds % 60}s`;
  return `${seconds}s`;
}

export function dateTime(ts: number) {
  return new Date(ts * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function shortAddr(a: string, n = 4) {
  return a.length <= n * 2 + 1 ? a : `${a.slice(0, n)}…${a.slice(-n)}`;
}

/** Parse a user-typed USDC amount to raw units (0 when invalid). */
export function parseUsdc(input: string) {
  const v = Number(input.replace(/,/g, ""));
  return Number.isFinite(v) && v > 0 ? Math.floor(v * DECIMALS) : 0;
}

/** "12s ago", "4m ago", "3h ago", "2d ago". */
export function timeAgo(ts: number, now = Math.floor(Date.now() / 1000)) {
  const s = Math.max(0, now - ts);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

export function clock(ts: number) {
  return new Date(ts * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
